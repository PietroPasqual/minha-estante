-- ============================================================
--  SECURITY DEFINER com privilégio mínimo: cada função com o papel que
--  a chama, e nenhum outro
--
--  PARA REVISAR E RODAR no editor SQL do painel, DEPOIS de
--  `catalogo-com-fronteira.sql`, `catalogo-verificado.sql` e
--  `metricas-com-limite.sql` (que recriam ou criam funções daqui).
--  Idempotente, inclusive depois do `catalogo-corte.sql` (a classe
--  `ate_o_corte` lê o marco dele). Não muda dado nenhum.
--
--  ---------- por que NÃO é um revoke em massa ----------
--  O Security Advisor aponta toda função `security definer` executável
--  por `authenticated` — são dezenas, e quase todas são a API do app:
--  a estante do perfil, o chat não lido, a denúncia, o bloqueio. Revogar
--  em massa derrubaria o app. O `fechar-anon.sql` fechou o `anon` por
--  laço, e com razão; este arquivo faz a outra metade, que um laço não
--  faz: DIZ, função por função, quem pode chamar. A matriz inteira, com
--  o motivo de cada linha, está em docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md.
--
--  ---------- o que muda de comportamento ----------
--  1. `atividade_visivel_para(atividade, quem)` só responde por QUEM
--     PERGUNTA. Ela aceitava qualquer `quem`: uma conta perguntava "a
--     atividade X é visível para Fulano?" e ficava sabendo se Fulano é
--     amigo ou seguidor do dono de X. A política de `atividades` sempre
--     a chama com `auth.uid()`, então nada do app muda.
--  2. `buscar_por_nick` não devolve mais o começo do e-mail. Quando a
--     pessoa não tem nome de exibição, o nome que sai é o @nick — que é
--     justamente o que quem buscou digitou.
--  3. `estante_publica` e `resumo_publico` deixam de fora a obra
--     ARQUIVADA. A `colecao_publica`, as listas do perfil e o próprio
--     `EstantePublica.jsx` ("Obra apagada, arquivada ou desfavoritada
--     não está na lista") já diziam que a obra que a pessoa tirou da
--     própria vista não sai no link. Só esta função não cumpria.
--  4. `search_path` vazio nas funções que ainda usavam `'public'`. Não
--     era furo (todo nome já era qualificado, conferido um a um), é o
--     que a documentação do Supabase recomenda para `security definer`.
--  5. Três funções INVOKER só do app logado (`contagens_do_feed`,
--     `resumo_dos_amigos`, `ultima_obra_de_cada`) perdem o EXECUTE do
--     `anon`. Com RLS elas não entregavam nada ao visitante; agora ele
--     nem as chama.
-- ============================================================


-- ------------------------------------------------------------
-- 1) atividade_visivel_para — só sobre quem pergunta
-- ------------------------------------------------------------
-- Continua `security definer`: ela é chamada DENTRO da política de
-- `atividades` e lê `atividades`, `amizades` e `seguidores`. Como
-- invoker, a política chamaria a si mesma (foi a recursão que o
-- `repost-fix-recursao.sql` consertou).
create or replace function public.atividade_visivel_para(atividade_id uuid, quem uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select quem is not null
     and quem = auth.uid()
     and exists (
       select 1 from public.atividades a
        where a.id = atividade_id
          and not public.ha_bloqueio(quem, a.user_id)
          and (
            a.user_id = quem
            or exists (
              select 1 from public.amizades am
               where am.status = 'aceita'
                 and ((am.de = quem and am.para = a.user_id)
                   or (am.para = quem and am.de = a.user_id)))
            or exists (
              select 1 from public.seguidores s
                join public.perfis p on p.user_id = s.seguido
               where s.seguido = a.user_id
                 and s.seguidor = quem
                 and p.visibilidade in ('amigos', 'publico'))
          )
     );
$function$;


-- ------------------------------------------------------------
-- 2) buscar_por_nick — sem o e-mail
-- ------------------------------------------------------------
-- O `join auth.users` existia só para o e-mail; sai junto com ele.
create or replace function public.buscar_por_nick(nick text)
returns table (user_id uuid, display_name text, username text)
language sql
stable
security definer
set search_path = ''
as $function$
  select p.user_id,
         coalesce(nullif(pg_catalog.btrim(p.display_name), ''), p.username),
         p.username
    from public.perfis p
   where lower(p.username) = lower(pg_catalog.btrim(nick))
     and not public.ha_bloqueio(auth.uid(), p.user_id)
   limit 1;
$function$;


-- ------------------------------------------------------------
-- 3) O link público sem a obra arquivada
-- ------------------------------------------------------------
-- Mesma assinatura e mesmas colunas: `create or replace` basta, e o app
-- publicado não percebe a troca.
create or replace function public.estante_publica(share uuid)
returns table (
  id uuid, name text, link text, chapter numeric, status text, favorite boolean,
  rating numeric, cover_url text, tags text[], last_chapter numeric,
  first_chapter numeric, serie text, updated_at timestamptz, dono text, tipo text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    o.id, o.name, o.link, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.tags, o.last_chapter, o.first_chapter,
    o.serie, o.updated_at,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    o.tipo
  from public.perfis_share s
  join public.obras o on o.user_id = s.user_id
  join auth.users u on u.id = s.user_id
  where s.share_id = share
    and s.share_enabled = true
    -- NULL equivale a nenhuma tag, não a obra arquivada: sem o
    -- coalesce, `not (NULL @> ...)` é NULL e a obra sumiria do link.
    and not coalesce(o.tags @> array['_arquivada']::text[], false)
$function$;

-- A prévia do link ("12 obras, 3 lendo") conta o que o link mostra.
create or replace function public.resumo_publico(share uuid)
returns table (dono text, obras bigint, lendo bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    count(o.id)                                                 as obras,
    count(o.id) filter (where o.status = 'lendo')               as lendo
  from public.perfis_share s
  join auth.users u on u.id = s.user_id
  left join public.obras o
         on o.user_id = s.user_id
        and not coalesce(o.tags @> array['_arquivada']::text[], false)
  where s.share_id = share
    and s.share_enabled = true
  group by u.raw_user_meta_data ->> 'display_name'
$function$;


-- ------------------------------------------------------------
-- 4) search_path vazio nas que não mudam de corpo
-- ------------------------------------------------------------
-- Conferido identificador por identificador antes de trocar:
--   aparencia_publica  public.perfis_share, public.perfis, now(),
--                      jsonb_build_object — todos qualificados ou do
--                      pg_catalog
--   colecao_publica    public.colecoes, public.obras, auth.users
--   eh_membro          public.grupo_membros, auth.uid()
--   nick_disponivel    public.perfis, lower(), trim(), auth.uid()
--   carimbar_updated_at  só now()
-- Operadores (`=`, `@>`, `->>`) e tipos (`uuid`, `text[]`) moram no
-- pg_catalog, que o Postgres consulta sempre, mesmo com search_path
-- vazio.
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.aparencia_publica(uuid)',
    'public.colecao_publica(uuid)',
    'public.eh_membro(uuid)',
    'public.nick_disponivel(text)',
    'public.carimbar_updated_at()'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('alter function %s set search_path = %L', f, '');
    else
      raise notice 'não existe neste banco (ignorada): %', f;
    end if;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 5) A matriz: quem chama cada função
-- ------------------------------------------------------------
--   visitante  anon + authenticated: o link público e o cadastro
--   logado     só authenticated
--   servidor   só service_role: a Edge Function `catalogo-verificado`,
--              com a chave que mora no servidor. O navegador não chama.
--   ate_o_corte  logado ATÉ o `catalogo-corte.sql`; depois dele, ninguém
--              pela API. Lê o marco `catalogo_so_servidor` de
--              `interno.marcos`: rodar este arquivo de novo depois do
--              corte não reabre as duas funções antigas do catálogo.
--   ninguem    gatilho e agendamento: roda como dono, ninguém chama
--              pela API. Gatilho não precisa de EXECUTE de quem
--              dispara (o Postgres só confere na criação do gatilho).
--
-- O padrão pedido: tira de PUBLIC, de anon e de authenticated, e só
-- então devolve ao papel certo. `service_role` nunca perde nada; ganha
-- o EXECUTE explícito nas da classe `servidor`.
--
-- Função que não existe neste banco é pulada com aviso: um `revoke` em
-- função inexistente aborta o arquivo inteiro.
-- Temporária SEM `on commit drop`: rodando pelo `psql -f` cada comando
-- é a própria transação, e a tabela sumiria antes do `insert`. Ela some
-- ao fim da sessão.
create temporary table if not exists matriz_definer (
  assinatura text primary key,
  quem       text not null
);
truncate matriz_definer;
-- A lista de classes muda com o arquivo; a tabela temporária pode ter
-- sobrado de uma execução anterior na mesma sessão com a lista velha.
alter table matriz_definer drop constraint if exists matriz_definer_quem_check;
alter table matriz_definer add constraint matriz_definer_quem_check
  check (quem in ('visitante', 'logado', 'servidor', 'ate_o_corte', 'ninguem'));

insert into matriz_definer (assinatura, quem) values
  -- D. públicas por link, de propósito (o uuid é a credencial)
  ('public.estante_publica(uuid)',                         'visitante'),
  ('public.colecao_publica(uuid)',                         'visitante'),
  ('public.resumo_publico(uuid)',                          'visitante'),
  ('public.aparencia_publica(uuid)',                       'visitante'),
  ('public.registrar_visita_share(uuid)',                  'visitante'),
  -- o aviso de @nick ocupado roda no cadastro, antes de existir sessão
  ('public.nick_disponivel(text)',                         'visitante'),
  -- o perfil pelo endereço, estanty.com.br/<nick> (perfil-sem-login.sql):
  -- só o perfil em "Qualquer pessoa", e a estante só se ela também
  ('public.perfil_por_nick(text)',                         'visitante'),
  ('public.estante_por_nick(text)',                        'visitante'),

  -- A. definer necessário, chamadas pelo app logado
  ('public.atividade_visivel_para(uuid, uuid)',            'logado'),
  ('public.eh_membro(uuid)',                               'logado'),
  ('public.ha_bloqueio(uuid, uuid)',                       'logado'),
  ('public.pode_ver_estante(uuid)',                        'logado'),
  ('public.bloquear(uuid)',                                'logado'),
  ('public.cancelar_denuncia(uuid)',                       'logado'),
  ('public.denunciar(text, uuid, text, text)',             'logado'),
  ('public.criar_grupo(text, text, uuid[])',               'logado'),
  ('public.marcar_lida(text, uuid)',                       'logado'),
  ('public.nao_lidas()',                                   'logado'),
  ('public.estante_do_perfil(uuid)',                       'logado'),
  ('public.lista_do_perfil(uuid, text)',                   'logado'),
  ('public.listas_do_perfil(uuid)',                        'logado'),
  ('public.estatisticas_publicas(uuid, text)',             'logado'),
  ('public.em_alta_agora()',                               'logado'),
  ('public.populares_de_sempre(integer)',                  'logado'),
  -- O placar da semana (ranking-semanal.sql): definer porque a `leituras`
  -- é só do dono; entrega a soma, e só de quem a estante o chamador já vê.
  ('public.ranking_semanal_dos_amigos(text)',              'logado'),
  ('public.sugestoes_de_perfil(integer)',                  'logado'),
  ('public.notas_da_comunidade(uuid[])',                   'logado'),
  ('public.buscar_por_nick(text)',                         'logado'),
  ('public.busca_em_cache(text, text, integer)',           'logado'),
  ('public.registrar_busca(text, text, uuid[])',           'logado'),
  ('public.marcar_busca(uuid)',                            'logado'),
  ('public.registrar_visita(uuid)',                        'logado'),

  -- F. o catálogo verificado: só a Edge Function grava em `midias`
  ('public.preparar_consulta_catalogo(uuid, text, text, text)',
                                                           'servidor'),
  ('public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)',
                                                           'servidor'),
  -- as duas portas antigas, até o corte (ver catalogo-corte.sql)
  ('public.registrar_total(uuid, integer, text)',          'ate_o_corte'),
  ('public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)',
                                                           'ate_o_corte'),

  -- G. os depoimentos (depoimentos.sql — que roda ANTES deste arquivo
  -- na instalação limpa, ver ordem.txt). Lidas pelo pre-voo-revisao.sql
  -- em 24/09/2026, quando ainda só existiam em produção. A classe é a
  -- que elas JÁ têm lá (conferido: nenhuma executável pelo anon; só a
  -- pode_ver_perfil pelo logado, usada na política de `depoimentos`).
  -- Classificar não muda nada nelas; sem isso, cada execução da matriz
  -- as listaria como `nao_classificada`. Num banco sem elas, são
  -- puladas com aviso.
  ('public.pode_ver_perfil(uuid)',                         'logado'),
  ('public.depoimentos_ocultar_entre(uuid, uuid)',         'ninguem'),
  ('public.depoimentos_antes_de_inserir()',                'ninguem'),
  ('public.depoimentos_antes_de_atualizar()',              'ninguem'),
  ('public.depoimentos_ao_bloquear()',                     'ninguem'),
  ('public.depoimentos_ao_desfazer_amizade()',             'ninguem'),

  -- E. internas
  ('public.perfis_escolhas_sao_suas()',                    'ninguem'),
  ('public.recalcular_em_alta()',                          'ninguem'),
  ('public.carimbar_updated_at()',                         'ninguem');

do $$
declare
  r record;
  v_cortado boolean;
begin
  -- `interno.marcos` nasce no limites-de-uso.sql, que vem antes deste
  -- arquivo; o `to_regclass` é para um banco onde ele não rodou.
  v_cortado := false;
  if to_regclass('interno.marcos') is not null then
    execute 'select exists (select 1 from interno.marcos where nome = $1)'
      into v_cortado using 'catalogo_so_servidor';
  end if;

  for r in select assinatura, quem from matriz_definer order by assinatura loop
    if to_regprocedure(r.assinatura) is null then
      raise notice 'não existe neste banco (ignorada): %', r.assinatura;
      continue;
    end if;

    execute format('revoke all on function %s from public', r.assinatura);
    execute format('revoke all on function %s from anon', r.assinatura);
    execute format('revoke all on function %s from authenticated', r.assinatura);

    if r.quem = 'visitante' then
      execute format('grant execute on function %s to anon, authenticated', r.assinatura);
    elsif r.quem = 'logado' or (r.quem = 'ate_o_corte' and not v_cortado) then
      execute format('grant execute on function %s to authenticated', r.assinatura);
    elsif r.quem = 'servidor' and exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function %s to service_role', r.assinatura);
    end if;
  end loop;
end $$;

-- As INVOKER do app logado (ver o item 5 do cabeçalho). Continuam
-- com o `authenticated`; perdem o `anon`.
--
-- Eram três. A `ranking_mangas_dos_amigos` (status-dropado.sql) entrou
-- depois, e é da mesma família: soma estante de amigo com a RLS de quem
-- chama. O `to_regprocedure` abaixo a pula num banco onde ela ainda não
-- existe — e o próprio status-dropado.sql faz o mesmo revoke, para não
-- depender da ordem.
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.contagens_do_feed(uuid[])',
    'public.resumo_dos_amigos(uuid[])',
    'public.ultima_obra_de_cada(uuid[])',
    'public.ranking_mangas_dos_amigos(uuid[])'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke all on function %s from public', f);
      execute format('revoke all on function %s from anon', f);
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
end $$;


-- ------------------------------------------------------------
-- 6) Conferência — a matriz como ficou
-- ------------------------------------------------------------
-- Toda `security definer` de `public`, com a classe da matriz, quem
-- executa e o search_path. O que interessa ver:
--   - `nao_classificada`: função definer que ninguém decidiu. Não é
--     erro por si só (pode ter nascido no painel), mas é pergunta
--     aberta — classifique-a na matriz acima;
--   - `anon_executa = true` fora das oito 'visitante';
--   - `search_path` diferente de `search_path=""`.
select
  p.oid::regprocedure::text                                   as funcao,
  coalesce(m.quem, 'nao_classificada')                        as classe,
  has_function_privilege('anon', p.oid, 'EXECUTE')            as anon_executa,
  has_function_privilege('authenticated', p.oid, 'EXECUTE')   as logado_executa,
  coalesce(array_to_string(p.proconfig, ','), '(mutável)')    as search_path
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join matriz_definer m on to_regprocedure(m.assinatura) = p.oid
where n.nspname = 'public' and p.prosecdef
order by 2, 1;

-- ---------- para desfazer ----------
-- Os grants voltam com `grant execute on function <f> to anon` nas que
-- se quiser reabrir (não recomendado). Os corpos antigos das quatro
-- funções recriadas: `atividade_visivel_para` e `buscar_por_nick` no
-- `bloqueio.sql` ANTERIOR a esta revisão (o atual já traz as versões
-- novas) — `git show d93c11e:supabase/bloqueio.sql`, seções 5.3 e 5.4;
-- `estante_publica` e `resumo_publico` no `esquema-atual.sql`. O
-- search_path antigo:
--   alter function public.<f> set search_path = 'public';
