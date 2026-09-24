-- ============================================================
--  O catálogo verificado: quem grava em `midias` é o servidor, e só o
--  que a FONTE respondeu
--
--  PARA REVISAR E RODAR no editor SQL do painel, DEPOIS do
--  `limites-de-uso.sql` e do `catalogo-com-fronteira.sql`, e ANTES do
--  `definer-privilegio-minimo.sql`. Idempotente. Não apaga linha de
--  `midias`, não muda assinatura de função existente, e não tira nada do
--  app publicado: as duas portas antigas (`vincular_midia` e
--  `registrar_total`) continuam abertas até o `catalogo-corte.sql`.
--
--  ---------- o que muda ----------
--  O `catalogo-com-fronteira.sql` pôs limite, votos e formato no que o
--  navegador manda. Ainda é o navegador quem diz o título, a capa e o
--  total de uma obra que todo mundo vai ler. Aqui a escrita passa para a
--  Edge Function `catalogo-verificado`:
--
--    1. o app manda SÓ a identidade escolhida ({ ids, tipo });
--    2. a função confere a sessão e chama `preparar_consulta_catalogo`,
--       que devolve a linha já catalogada (se houver) e se vale gastar
--       uma consulta na fonte;
--    3. a função consulta AniList, MangaDex ou TMDB com o id pedido, e
--       só aceita a resposta se o id e o tipo baterem;
--    4. a função grava com `registrar_catalogo_verificado` — que o
--       navegador não executa: só a `service_role`, que mora no
--       servidor (segredo da Edge Function, nunca em VITE_*).
--
--  ---------- as regras de identidade, e por que são estas ----------
--  Revisando o pacote que propôs este caminho, quatro casos legítimos
--  ficavam sem vínculo para sempre. Aqui eles vinculam:
--
--    - a linha existe, veio de OUTRA fonte, e a resposta da fonte cita um
--      id que ela tem (Berserk: linha do AniList; alguém escolhe pelo
--      MangaDex, que responde `links.al` = o mesmo id). Vincula, e o id
--      do MangaDex entra na linha — veio da fonte, não do navegador;
--    - o mesmo número do MAL em anime e em mangá, ou do TMDB em filme e
--      em série: são sequências separadas nas fontes, e a busca é por
--      classe (`interno.classe_do_id`, a mesma dos índices únicos);
--    - série e dorama, mangá e livro: tipos da mesma família. Uma linha
--      catalogada como "série" serve a quem escolheu a obra como
--      "dorama";
--    - uma chave secundária da linha que discorda da fonte (um id do MAL
--      antigo, por exemplo) não impede o vínculo quando a linha é
--      identificada pelo id que acabamos de consultar. A chave que a
--      linha já tem continua — a existente vence.
--
--  E dois continuam recusados, de propósito: duas linhas diferentes
--  candidatas sem que nenhuma tenha o id consultado (ambíguo: escolher
--  uma seria fundir obras por palpite), e a linha de outra família (um
--  id do AniList que o catálogo tem como anime e a fonte diz que é
--  mangá — é dado estragado, e vincular espalharia o estrago).
--
--  ---------- o total e os metadados passam a ser os da fonte ----------
--  Na linha identificada pelo id consultado, `total` e `pub` passam a
--  ser o que a fonte disse (quando disse). Não é "maior ganha": é assim
--  que um total envenenado ANTES desta revisão se conserta sozinho na
--  próxima escolha. O app nunca rebaixa o total da estante de alguém
--  (`aplicarConferida`), então isso só corrige o que a próxima pessoa lê.
--
--  Título, sinopse, capa, gêneros e a marca de adulto são refeitos pela
--  resposta da fonte só quando a linha NASCEU dessa fonte (`fonte`
--  igual): é o que limpa o título ou a sinopse que uma conta escreveu
--  pelo `vincular_midia` antigo, sem ficar trocando o nome da obra entre
--  o do AniList e o do MangaDex a cada escolha.
--
--  ---------- o custo, e o atalho ----------
--  Cada consulta à fonte sai do IP da Edge Function, que é de todo o
--  projeto — o limite do AniList é por IP. Por isso:
--    - a linha conferida nas últimas 24 h vincula SEM consultar e sem
--      gastar cota (`interno.catalogo_verificado`);
--    - a cota de consulta é por conta: 60/hora, 300/dia;
--    - estourou a cota, ou a fonte não respondeu, e a obra JÁ está no
--      catálogo: vincula à linha existente sem atualizar nada. A pessoa
--      não perde o vínculo porque a fonte está ocupada;
--    - linhas NOVAS dividem com o `vincular_midia` o mesmo teto
--      (`catalogo_criar`, 60/hora e 300/dia): durante a transição, os
--      dois caminhos somam no mesmo contador.
-- ============================================================


-- ------------------------------------------------------------
-- 0) O que precisa existir antes
-- ------------------------------------------------------------
do $$
begin
  if to_regprocedure('interno.consumir_limite(uuid, text, integer, interval)') is null
     or to_regprocedure('interno.classe_do_id(text, text)') is null
     or to_regprocedure('interno.id_externo_ok(text, text)') is null
     or to_regprocedure('interno.capa_confiavel(text)') is null
     or to_regclass('interno.catalogo_log') is null then
    raise exception 'rode antes o limites-de-uso.sql e o catalogo-com-fronteira.sql';
  end if;
end $$;


-- ------------------------------------------------------------
-- 1) Regras pequenas
-- ------------------------------------------------------------
-- A família separa o que nunca é a mesma obra (um mangá e um anime) do
-- que pode ser (série e dorama; mangá e livro, que o AniList numera na
-- mesma sequência). Filme e série têm família igual porque o que os
-- separa é a CLASSE do id do TMDB, que já é conferida à parte.
create or replace function interno.familia_do_tipo(p_tipo text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $function$
  select case when p_tipo in ('manga', 'livro') then 'leitura' else 'tela' end
$function$;

-- Espelho do `pedidoDoCliente` da Edge Function (fonte.ts): qual fonte
-- sabe responder por qual tipo. O AniList responde por todos os tipos
-- que o app busca nele (capitulosService: FONTES); MangaDex só mangá;
-- TMDB só filme, série e dorama.
create or replace function interno.fonte_aceita(p_fonte text, p_tipo text)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $function$
  select coalesce(case p_fonte
           when 'anilist'  then p_tipo in ('manga', 'livro', 'anime', 'serie', 'dorama', 'filme')
           when 'mangadex' then p_tipo = 'manga'
           when 'tmdb'     then p_tipo in ('serie', 'dorama', 'filme')
           else false
         end, false)
$function$;

-- A linha que já tem ESTE id desta fonte, na classe certa.
create or replace function interno.midia_pela_fonte(p_fonte text, p_id text, p_tipo text)
returns uuid
language sql
stable
set search_path = ''
as $function$
  select m.id
    from public.midias m
   where m.ids_externos @> pg_catalog.jsonb_build_object(p_fonte, p_id)
     and interno.classe_do_id(p_fonte, m.tipo) = interno.classe_do_id(p_fonte, p_tipo)
   order by m.criado_em, m.id
   limit 1
$function$;

revoke all on function interno.familia_do_tipo(text)                from public, anon, authenticated;
revoke all on function interno.fonte_aceita(text, text)             from public, anon, authenticated;
revoke all on function interno.midia_pela_fonte(text, text, text)   from public, anon, authenticated;


-- ------------------------------------------------------------
-- 2) Quando cada linha foi conferida na fonte
-- ------------------------------------------------------------
-- Uma linha por obra do catálogo (não cresce com o uso) e nenhuma
-- informação de pessoa: só "esta obra foi conferida nesta fonte a tal
-- hora". Sai junto com a obra.
create table if not exists interno.catalogo_verificado (
  midia_id uuid        primary key references public.midias(id) on delete cascade,
  fonte    text        not null,
  em       timestamptz not null default now(),
  constraint catalogo_verificado_fonte_check check (fonte in ('anilist', 'mangadex', 'tmdb'))
);
alter table interno.catalogo_verificado enable row level security;
revoke all on interno.catalogo_verificado from public, anon, authenticated;


-- ------------------------------------------------------------
-- 3) preparar_consulta_catalogo — antes de gastar a fonte
-- ------------------------------------------------------------
-- Devolve `{ "midia_id": uuid|null, "consultar": boolean }`:
--   consultar=false e midia_id    vincule a esta linha e pare aqui;
--   consultar=false e sem midia   cota estourada (a função responde 429);
--   consultar=true                consulte a fonte e grave. Se a fonte
--                                 falhar, `midia_id` (quando houver) é o
--                                 vínculo de reserva.
create or replace function public.preparar_consulta_catalogo(
  p_usuario uuid,
  p_fonte   text,
  p_tipo    text,
  p_id      text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id    text;
  v_midia uuid;
  v_tipo  text;
begin
  if p_usuario is null or p_id is null or not interno.fonte_aceita(p_fonte, p_tipo) then
    return pg_catalog.jsonb_build_object('midia_id', null, 'consultar', false);
  end if;

  v_id := case when p_fonte = 'mangadex' then lower(pg_catalog.btrim(p_id))
               else pg_catalog.btrim(p_id) end;
  if not interno.id_externo_ok(p_fonte, v_id)
     or not exists (select 1 from auth.users u where u.id = p_usuario) then
    return pg_catalog.jsonb_build_object('midia_id', null, 'consultar', false);
  end if;

  v_midia := interno.midia_pela_fonte(p_fonte, v_id, p_tipo);
  if v_midia is not null then
    select m.tipo into v_tipo from public.midias m where m.id = v_midia;
    -- Linha de outra família não serve nem de atalho nem de reserva.
    if interno.familia_do_tipo(v_tipo) <> interno.familia_do_tipo(p_tipo) then
      v_midia := null;
    end if;
  end if;

  if v_midia is not null and exists (
       select 1 from interno.catalogo_verificado c
        where c.midia_id = v_midia
          and c.em > pg_catalog.now() - interval '24 hours') then
    return pg_catalog.jsonb_build_object('midia_id', v_midia, 'consultar', false);
  end if;

  -- Um `if` por limite, e não um `or`: a ordem de avaliação de um `or`
  -- não é garantida, e a cota do dia não deve ser gasta por uma chamada
  -- que a da hora já recusou.
  if not interno.consumir_limite(p_usuario, 'catalogo_consulta', 60, interval '1 hour') then
    return pg_catalog.jsonb_build_object('midia_id', v_midia, 'consultar', false);
  end if;
  if not interno.consumir_limite(p_usuario, 'catalogo_consulta_dia', 300, interval '1 day') then
    return pg_catalog.jsonb_build_object('midia_id', v_midia, 'consultar', false);
  end if;

  return pg_catalog.jsonb_build_object('midia_id', v_midia, 'consultar', true);
end;
$function$;


-- ------------------------------------------------------------
-- 4) registrar_catalogo_verificado — a gravação
-- ------------------------------------------------------------
-- A assinatura é a que a Edge Function manda (atender.ts), que envia
-- todos os campos; os padrões são para quem a chama à mão. Tudo aqui
-- desconfia do que chega mesmo vindo do servidor: formato de id, tamanho
-- de texto, host da capa. Entrada fora do formato é cortada ou
-- descartada; nada lança exceção para a função (ela só precisa de "o id"
-- ou "nada").
create or replace function public.registrar_catalogo_verificado(
  p_usuario    uuid,
  p_fonte      text,
  p_tipo       text,
  p_ids        jsonb,
  p_titulo     text,
  p_titulo_alt text[]  default '{}',
  p_sinopse    text    default null,
  p_capa_url   text    default null,
  p_generos    text[]  default '{}',
  p_ano        integer default null,
  p_temporada  text    default null,
  p_adulto     boolean default null,
  p_total      integer default null,
  p_pub        text    default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_ids        jsonb;
  v_id_fonte   text;
  v_titulo     text;
  v_alt        text[];
  v_sinopse    text;
  v_capa       text;
  v_generos    text[];
  v_total      integer;
  v_pub        text;
  v_candidatos uuid[];
  v_midia      uuid;
  v_linha      record;
  v_novas      jsonb;
  v_da_fonte   boolean := false;
  v_refazer    boolean := false;
begin
  if p_usuario is null or not interno.fonte_aceita(p_fonte, p_tipo)
     or p_ids is null or pg_catalog.jsonb_typeof(p_ids) <> 'object'
     or not exists (select 1 from auth.users u where u.id = p_usuario) then
    return null;
  end if;

  -- ---------- os ids: as seis chaves, como texto, no formato da fonte ----------
  select coalesce(pg_catalog.jsonb_object_agg(x.chave, x.valor), '{}'::jsonb)
    into v_ids
    from (
      select k as chave,
             case when k = 'mangadex' then lower(pg_catalog.btrim(p_ids ->> k))
                  else pg_catalog.btrim(p_ids ->> k) end as valor
        from pg_catalog.unnest(array['anilist', 'mangadex', 'mal', 'mangaupdates', 'tmdb', 'imdb']) as k
       where p_ids ? k
         and pg_catalog.jsonb_typeof(p_ids -> k) = 'string'
    ) x
   where interno.id_externo_ok(x.chave, x.valor);

  -- Sem o id da própria fonte, não há o que verificar.
  v_id_fonte := v_ids ->> p_fonte;
  if v_id_fonte is null then
    return null;
  end if;

  -- ---------- os campos, cortados aos tetos da tabela ----------
  v_titulo := left(pg_catalog.btrim(coalesce(p_titulo, '')), 300);
  if v_titulo = '' then
    return null;
  end if;
  select coalesce(array_agg(t.x order by t.n), '{}')
    into v_alt
    from (
      select left(pg_catalog.btrim(a.x), 300) as x, min(a.n) as n
        from pg_catalog.unnest(coalesce(p_titulo_alt, '{}')) with ordinality as a(x, n)
       where a.x is not null and pg_catalog.btrim(a.x) <> ''
         and lower(pg_catalog.btrim(a.x)) <> lower(v_titulo)
       group by 1
       order by 2
       limit 10
    ) t;
  select coalesce(array_agg(g.x order by g.n), '{}')
    into v_generos
    from (
      select left(pg_catalog.btrim(a.x), 60) as x, min(a.n) as n
        from pg_catalog.unnest(coalesce(p_generos, '{}')) with ordinality as a(x, n)
       where a.x is not null and pg_catalog.btrim(a.x) <> ''
       group by 1
       order by 2
       limit 12
    ) g;
  v_sinopse := left(nullif(pg_catalog.btrim(coalesce(p_sinopse, '')), ''), 5000);
  v_capa    := interno.capa_confiavel(nullif(pg_catalog.btrim(coalesce(p_capa_url, '')), ''));
  v_total   := case when p_total between 1 and 99999 then p_total end;
  v_pub     := case when p_pub in ('lancamento', 'finalizada', 'pausada') then p_pub end;

  -- ---------- as linhas que algum destes ids já identifica ----------
  -- `mal` e `tmdb` só na mesma classe (sequências separadas na fonte);
  -- os outros quatro são únicos na fonte inteira.
  select coalesce(array_agg(distinct m.id), '{}')
    into v_candidatos
    from public.midias m
   where (v_ids ? 'anilist'
          and m.ids_externos @> pg_catalog.jsonb_build_object('anilist', v_ids ->> 'anilist'))
      or (v_ids ? 'mangadex'
          and m.ids_externos @> pg_catalog.jsonb_build_object('mangadex', v_ids ->> 'mangadex'))
      or (v_ids ? 'imdb'
          and m.ids_externos @> pg_catalog.jsonb_build_object('imdb', v_ids ->> 'imdb'))
      or (v_ids ? 'mangaupdates'
          and m.ids_externos @> pg_catalog.jsonb_build_object('mangaupdates', v_ids ->> 'mangaupdates'))
      or (v_ids ? 'tmdb'
          and m.ids_externos @> pg_catalog.jsonb_build_object('tmdb', v_ids ->> 'tmdb')
          and interno.classe_do_id('tmdb', m.tipo) = interno.classe_do_id('tmdb', p_tipo))
      or (v_ids ? 'mal'
          and m.ids_externos @> pg_catalog.jsonb_build_object('mal', v_ids ->> 'mal')
          and interno.classe_do_id('mal', m.tipo) = interno.classe_do_id('mal', p_tipo));

  if cardinality(v_candidatos) > 0 then
    -- A linha identificada pelo id que acabamos de consultar vence as
    -- outras candidatas: é a identidade que a pessoa escolheu.
    v_midia := interno.midia_pela_fonte(p_fonte, v_id_fonte, p_tipo);
    if v_midia is not null then
      v_da_fonte := true;
    elsif cardinality(v_candidatos) = 1 then
      v_midia := v_candidatos[1];
    else
      return null;  -- várias candidatas e nenhuma com o id da fonte: ambíguo
    end if;

    select m.id, m.tipo, m.fonte, m.ids_externos into v_linha
      from public.midias m where m.id = v_midia;

    if interno.familia_do_tipo(v_linha.tipo) <> interno.familia_do_tipo(p_tipo) then
      return null;  -- a mesma chave numa obra de outra família: dado estragado
    end if;

    -- ---------- ids que a linha ainda não tem ----------
    -- Da fonte, e não do navegador. Só chaves que a linha não tem (a
    -- existente vence), da mesma classe, e que nenhuma OUTRA linha usa
    -- (senão o índice único recusaria, e as duas obras continuam
    -- separadas).
    select coalesce(pg_catalog.jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into v_novas
      from pg_catalog.jsonb_each(v_ids) e
     where not (v_linha.ids_externos ? e.key)
       and interno.classe_do_id(e.key, v_linha.tipo) = interno.classe_do_id(e.key, p_tipo)
       and not exists (
             select 1 from public.midias o
              where o.id <> v_midia
                and o.ids_externos @> pg_catalog.jsonb_build_object(e.key, e.value #>> '{}')
                and interno.classe_do_id(e.key, o.tipo) = interno.classe_do_id(e.key, v_linha.tipo));

    if v_novas <> '{}'::jsonb then
      begin
        update public.midias
           set ids_externos  = ids_externos || v_novas,
               atualizado_em = pg_catalog.now()
         where id = v_midia;
        insert into interno.catalogo_log (midia_id, user_id, acao, detalhe)
        values (v_midia, p_usuario, 'acrescentou',
                pg_catalog.jsonb_build_object('via', 'servidor', 'fonte', p_fonte, 'ids', v_novas));
        -- Ganhou agora o id consultado: a fonte a identifica.
        if v_novas ? p_fonte then
          v_da_fonte := true;
        end if;
      exception when unique_violation then
        null;  -- outra conta gravou a mesma chave no mesmo instante
      end;
    end if;

    -- ---------- o que a fonte disse sobre ESTA linha ----------
    if v_da_fonte then
      v_refazer := v_linha.fonte is null or v_linha.fonte = p_fonte;
      update public.midias m
         set total                = coalesce(v_total, m.total),
             pub                  = coalesce(v_pub, m.pub),
             titulo               = case when v_refazer then v_titulo else m.titulo end,
             titulo_alt           = case when v_refazer then v_alt else m.titulo_alt end,
             sinopse              = case when v_refazer then coalesce(v_sinopse, m.sinopse)
                                         else m.sinopse end,
             -- sem capa na resposta, a antiga só fica se for de host confiável
             capa_url             = case when v_refazer
                                         then coalesce(v_capa, interno.capa_confiavel(m.capa_url))
                                         else m.capa_url end,
             generos              = case when v_refazer and cardinality(v_generos) > 0
                                         then v_generos else m.generos end,
             ano                  = case when v_refazer and p_ano between 1000 and 2200
                                         then p_ano else m.ano end,
             temporada_lancamento = case when v_refazer
                                          and p_temporada in ('WINTER', 'SPRING', 'SUMMER', 'FALL')
                                         then p_temporada else m.temporada_lancamento end,
             adulto               = case when v_refazer and p_adulto is not null
                                         then p_adulto else m.adulto end,
             fonte                = coalesce(m.fonte, p_fonte),
             atualizado_em        = pg_catalog.now()
       where m.id = v_midia;

      insert into interno.catalogo_verificado as c (midia_id, fonte, em)
      values (v_midia, p_fonte, pg_catalog.now())
      on conflict (midia_id) do update set fonte = excluded.fonte, em = excluded.em;
    end if;

    return v_midia;
  end if;

  -- ---------- linha nova ----------
  -- O mesmo contador do `vincular_midia`: durante a transição, os dois
  -- caminhos somam no mesmo teto.
  if not interno.consumir_limite(p_usuario, 'catalogo_criar', 60, interval '1 hour') then
    return null;
  end if;
  if not interno.consumir_limite(p_usuario, 'catalogo_criar_dia', 300, interval '1 day') then
    return null;
  end if;

  begin
    insert into public.midias (
      tipo, titulo, titulo_alt, sinopse, capa_url, generos,
      ano, temporada_lancamento, adulto, ids_externos, fonte, total, pub
    ) values (
      p_tipo, v_titulo, v_alt, v_sinopse, v_capa, v_generos,
      case when p_ano between 1000 and 2200 then p_ano end,
      case when p_temporada in ('WINTER', 'SPRING', 'SUMMER', 'FALL') then p_temporada end,
      coalesce(p_adulto, false), v_ids, p_fonte, v_total, v_pub
    )
    returning id into v_midia;
  exception when unique_violation then
    -- Duas pessoas catalogando a mesma obra no mesmo instante. A linha
    -- que venceu é devolvida se for identificada pelo id da fonte e da
    -- mesma família; senão, fica sem vínculo.
    v_midia := interno.midia_pela_fonte(p_fonte, v_id_fonte, p_tipo);
    if v_midia is null then
      return null;
    end if;
    select m.id, m.tipo into v_linha from public.midias m where m.id = v_midia;
    if interno.familia_do_tipo(v_linha.tipo) <> interno.familia_do_tipo(p_tipo) then
      return null;
    end if;
    return v_midia;
  end;

  insert into interno.catalogo_log (midia_id, user_id, acao, detalhe)
  values (v_midia, p_usuario, 'criou',
          pg_catalog.jsonb_build_object('via', 'servidor', 'fonte', p_fonte, 'ids', v_ids));
  insert into interno.catalogo_verificado (midia_id, fonte, em)
  values (v_midia, p_fonte, pg_catalog.now())
  on conflict (midia_id) do update set fonte = excluded.fonte, em = excluded.em;

  return v_midia;
end;
$function$;


-- ------------------------------------------------------------
-- 5) Quem pode chamar: só o servidor
-- ------------------------------------------------------------
-- O `revoke from anon`/`authenticated` é o que importa no Supabase: o
-- privilégio padrão dá EXECUTE direto a esses papéis, e tirar do PUBLIC
-- não os alcança. A `service_role` é a chave que a Edge Function usa.
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.preparar_consulta_catalogo(uuid, text, text, text)',
    'public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)'
  ] loop
    execute format('revoke all on function %s from public', f);
    execute format('revoke all on function %s from anon', f);
    execute format('revoke all on function %s from authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', f);
    end if;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 6) Conferência
-- ------------------------------------------------------------
-- Esperado: funcoes 2, anon_executa 0, logado_executa 0,
-- servidor_executa 2, rls_ligada true.
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('preparar_consulta_catalogo', 'registrar_catalogo_verificado'))
                                                                      as funcoes,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('preparar_consulta_catalogo', 'registrar_catalogo_verificado')
      and has_function_privilege('anon', p.oid, 'EXECUTE'))          as anon_executa,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('preparar_consulta_catalogo', 'registrar_catalogo_verificado')
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')) as logado_executa,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('preparar_consulta_catalogo', 'registrar_catalogo_verificado')
      and exists (select 1 from pg_roles where rolname = 'service_role')
      and has_function_privilege('service_role', p.oid, 'EXECUTE'))  as servidor_executa,
  (select relrowsecurity from pg_class where oid = 'interno.catalogo_verificado'::regclass)
                                                                      as rls_ligada;

-- ---------- o que veio pelo servidor, e o que ainda veio do navegador ----------
--   select detalhe ->> 'via' as via, acao, count(*)
--     from interno.catalogo_log
--    where em > now() - interval '7 days'
--    group by 1, 2 order by 1, 2;
-- (`via` nulo é o `vincular_midia`: depois do corte, não deve crescer.)
--
-- ---------- para desfazer ----------
-- Antes, o `catalogo-corte.sql` (se rodou) e o app de volta à versão que
-- chama `vincular_midia`. Depois:
--   drop function if exists public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text);
--   drop function if exists public.preparar_consulta_catalogo(uuid, text, text, text);
--   drop function if exists interno.midia_pela_fonte(text, text, text);
--   drop function if exists interno.fonte_aceita(text, text);
--   drop function if exists interno.familia_do_tipo(text);
--   drop table if exists interno.catalogo_verificado;  -- só carimbos, nada do catálogo
-- As linhas que o servidor criou ou completou em `midias` ficam: são
-- dados da fonte, e o app os lê como qualquer outra linha.
