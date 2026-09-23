-- ============================================================
--  As provas da revisão de segurança de 23/09/2026
--
--  Rode DEPOIS do `instalar.sh` (o prelúdio já traz os privilégios
--  padrão do Supabase — sem eles, "o anon não lê" passaria por não ter
--  grant nenhum, e não pela regra). Cada bloco levanta exceção quando o
--  que afirma não é verdade; `psql -v ON_ERROR_STOP=1` transforma o
--  arquivo num passa/não passa.
--
--  Tudo dentro de uma transação que termina em ROLLBACK: nenhuma linha
--  fica. As contas são três — A, B e C —, e A e C são amigos: é o que
--  permite provar que "amigo lê" e "estranho não lê" com a MESMA obra.
--
--  O que se prova, na ordem do pedido:
--    1. ANON      não lê tabela privada, não escreve catálogo nem
--                 cache, não chama RPC de quem tem conta; o link
--                 público responde com share válido, e só com ele
--    2. A e B     cada um lê e edita o próprio; não lê o do outro, não
--                 edita, não entra em grupo alheio, não lê conversa
--                 privada de terceiros
--    3. CACHE     SELECT direto em `buscas` é negado; `busca_em_cache`
--                 funciona e é compartilhada; termo fora da forma do
--                 app é descartado; uma escrita não apaga a anterior
--    4. CATÁLOGO  uma conta não move o total nem o `pub`; id de classe
--                 diferente não se mistura; capa de host estranho não
--                 entra; limite por conta; telemetria fora da API
--    5. MÉTRICAS  visita conta uma vez por dia, não conta a si mesmo,
--                 nem perfil inexistente; link público tem teto
--    6. STORAGE   ninguém escreve nem lista a pasta de outro; anon não
--                 envia
--    7. DEFINER   a matriz de quem executa o quê, o search_path, e os
--                 dois oráculos fechados (atividade e e-mail)
--    8. BLOQUEIO  a contagem de não lidas não conta quem foi bloqueado
-- ============================================================

begin;

-- ---------- as três contas, e o mundo delas ----------
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'ana@exemplo.test',   '{"display_name":"Ana"}'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'beto@exemplo.test',  '{"display_name":"Beto"}'),
  ('cccccccc-0000-0000-0000-00000000000c', 'caio.segredo@exemplo.test', '{}')
on conflict (id) do nothing;

insert into public.perfis (user_id, display_name, username) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'Ana',  'ana'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'Beto', 'beto'),
  -- sem nome de exibição: é o caso em que o e-mail vazava
  ('cccccccc-0000-0000-0000-00000000000c', null,   'caio')
on conflict (user_id) do nothing;

insert into public.amizades (de, para, status) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000c', 'aceita');

insert into public.obras (id, user_id, name, chapter) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'Obra de A', 3),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'Obra de B', 5);
insert into public.obras (id, user_id, name, chapter, tags) values
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-00000000000a',
   'Arquivada de A', 1, array['_arquivada']);

insert into public.obras_notas (obra_id, user_id, texto) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'segredo-da-nota-de-A'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-00000000000b', 'segredo-da-nota-de-B');

insert into public.mensagens (de, para, texto) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'cccccccc-0000-0000-0000-00000000000c', 'conversa-privada-A-C');

insert into public.grupos (id, nome, dono) values
  ('90000000-0000-0000-0000-000000000001', 'Grupo de A', 'aaaaaaaa-0000-0000-0000-00000000000a');
insert into public.grupo_membros (grupo_id, user_id, papel) values
  ('90000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a', 'dono'),
  ('90000000-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-00000000000c', 'membro');

insert into public.atividades (id, user_id, tipo, obra_id) values
  ('ac000000-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-00000000000a',
   'iniciou', 'a0000000-0000-0000-0000-000000000001');

-- Os links: o de A ligado, o de B desligado.
insert into public.perfis_share (user_id, share_id, share_enabled) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', '5a000000-0000-0000-0000-00000000000a', true),
  ('bbbbbbbb-0000-0000-0000-00000000000b', '5b000000-0000-0000-0000-00000000000b', false)
on conflict (user_id) do update
  set share_id = excluded.share_id, share_enabled = excluded.share_enabled;

-- No Supabase o Storage já vem com estes grants.
grant usage on schema storage to anon, authenticated;
grant all on all tables in schema storage to anon, authenticated;


-- ============================================================
--  1) ANON
-- ============================================================
do $$
declare
  t   text;
  n   bigint;
  f   text;
  sai text;
begin
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);

  -- ---------- não lê tabela nenhuma ----------
  -- "Negado" e "zero linhas" contam igual: os dois são "não lê". O que
  -- não pode é voltar linha.
  foreach t in array array[
    'obras', 'obras_notas', 'perfis', 'perfis_share', 'amizades', 'grupos',
    'grupo_membros', 'mensagens', 'grupo_mensagens', 'curtidas',
    'curtidas_atividade', 'leituras', 'visitas', 'push_inscricoes', 'erros',
    'atividades', 'comentarios', 'colecoes', 'metas', 'seguidores',
    'conversas_lidas', 'denuncias', 'bloqueios', 'midias', 'buscas', 'em_alta'
  ] loop
    begin
      execute format('select count(*) from public.%I', t) into n;
    exception when insufficient_privilege then
      n := 0;
    end;
    if n <> 0 then
      raise exception '1: anon leu % linha(s) de %', n, t;
    end if;
  end loop;

  -- ---------- não escreve catálogo nem cache ----------
  begin
    insert into public.midias (titulo, ids_externos) values ('forjada pelo anon', '{"anilist":"777"}');
    raise exception '1: anon gravou direto em midias';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.buscas (termo, tipo, midias)
      values ('forjado', 'manga', array['00000000-0000-0000-0000-000000000000'::uuid]);
    raise exception '1: anon gravou direto em buscas';
  exception when insufficient_privilege then null;
  end;

  -- ---------- não chama RPC de quem tem conta ----------
  foreach f in array array[
    'select public.registrar_total(''00000000-0000-0000-0000-000000000000'', 5, null)',
    'select public.registrar_busca(''berserk'', ''manga'', array[]::uuid[])',
    'select public.marcar_busca(''00000000-0000-0000-0000-000000000000'')',
    'select public.registrar_visita(''aaaaaaaa-0000-0000-0000-00000000000a'')',
    'select public.vincular_midia(''{"anilist":"1"}''::jsonb, ''manga'', ''x'')',
    'select * from public.busca_em_cache(''berserk'', ''manga'')',
    'select * from public.buscar_por_nick(''ana'')',
    'select * from public.estante_do_perfil(''aaaaaaaa-0000-0000-0000-00000000000a'')',
    'select * from public.nao_lidas()'
  ] loop
    begin
      execute f;
      raise exception '1: anon executou: %', f;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- ---------- o link público: responde com share válido, e só com ele ----------
  select count(*) into n from public.estante_publica('5a000000-0000-0000-0000-00000000000a');
  if n <> 1 then
    raise exception '1: estante pública válida devolveu % obra(s), esperava 1 (a não arquivada)', n;
  end if;

  select string_agg(x::text, ' ') into sai
    from public.estante_publica('5a000000-0000-0000-0000-00000000000a') x;
  if sai like '%segredo-da-nota%' then
    raise exception '1: a estante pública carregou a anotação privada';
  end if;
  if sai like '%Arquivada de A%' then
    raise exception '1: a estante pública mostrou obra arquivada';
  end if;

  select count(*) into n from public.estante_publica('5b000000-0000-0000-0000-00000000000b');
  if n <> 0 then raise exception '1: link DESLIGADO devolveu % obra(s)', n; end if;

  select count(*) into n from public.estante_publica(gen_random_uuid());
  if n <> 0 then raise exception '1: uuid aleatório devolveu % obra(s)', n; end if;

  if (select obras from public.resumo_publico('5a000000-0000-0000-0000-00000000000a')) <> 1 then
    raise exception '1: a prévia do link contou a obra arquivada';
  end if;
  if exists (select 1 from public.resumo_publico('5b000000-0000-0000-0000-00000000000b')) then
    raise exception '1: a prévia respondeu para link desligado';
  end if;
  if public.aparencia_publica('5a000000-0000-0000-0000-00000000000a') is null then
    raise exception '1: aparencia_publica não respondeu ao link válido';
  end if;
  if public.aparencia_publica('5b000000-0000-0000-0000-00000000000b') is not null then
    raise exception '1: aparencia_publica respondeu ao link desligado';
  end if;

  -- o contador do link continua do visitante
  perform public.registrar_visita_share('5a000000-0000-0000-0000-00000000000a');
  -- e o aviso de @nick, que roda antes de existir sessão
  if public.nick_disponivel('ana') then
    raise exception '1: nick_disponivel disse livre um @nick ocupado';
  end if;

  reset role;

  if (select total from public.visitas where dono = 'aaaaaaaa-0000-0000-0000-00000000000a') <> 1 then
    raise exception '1: a visita pelo link público não contou';
  end if;
end $$;


-- ============================================================
--  2) A e B — cada um no seu
-- ============================================================
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  c uuid := 'cccccccc-0000-0000-0000-00000000000c';
  n bigint;
begin
  set local role authenticated;

  -- ---------- A: o próprio ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.obras where user_id = a;
  if n <> 2 then raise exception '2: A viu % das próprias 2 obras', n; end if;
  select count(*) into n from public.obras_notas where user_id = a;
  if n <> 1 then raise exception '2: A não leu a própria anotação'; end if;
  update public.obras set chapter = 4 where id = 'a0000000-0000-0000-0000-000000000001';
  if not found then raise exception '2: A não conseguiu editar a própria obra'; end if;

  -- A não lê o de B
  select count(*) into n from public.obras where user_id = b;
  if n <> 0 then raise exception '2: A leu % obra(s) de B', n; end if;
  select count(*) into n from public.obras_notas where user_id = b;
  if n <> 0 then raise exception '2: A leu a anotação de B'; end if;
  update public.perfis set bio = 'invadido por A' where user_id = b;
  if found then raise exception '2: A alterou o perfil de B'; end if;
  update public.obras set name = 'invadida por A' where user_id = b;
  if found then raise exception '2: A alterou obra de B'; end if;

  -- ---------- B: nada de A ----------
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.obras where user_id = b;
  if n <> 1 then raise exception '2: B não viu a própria obra'; end if;

  select count(*) into n from public.obras where user_id = a;
  if n <> 0 then raise exception '2: B leu % obra(s) de A', n; end if;
  select count(*) into n from public.obras_notas where user_id = a;
  if n <> 0 then raise exception '2: B leu a anotação de A'; end if;
  select count(*) into n from public.mensagens;
  if n <> 0 then raise exception '2: B leu % mensagem(ns) da conversa A-C', n; end if;
  select count(*) into n from public.perfis_share where user_id = a;
  if n <> 0 then raise exception '2: B leu o token do link de A'; end if;

  update public.perfis set bio = 'invadido por B' where user_id = a;
  if found then raise exception '2: B alterou o perfil de A'; end if;
  update public.obras set name = 'invadida por B' where user_id = a;
  if found then raise exception '2: B alterou obra de A'; end if;
  delete from public.obras where user_id = a;
  if found then raise exception '2: B apagou obra de A'; end if;

  begin
    insert into public.obras (user_id, name) values (a, 'plantada por B');
    raise exception '2: B criou obra no nome de A';
  exception when insufficient_privilege then null;
  end;

  -- ---------- grupo: ninguém entra sozinho ----------
  begin
    insert into public.grupo_membros (grupo_id, user_id)
      values ('90000000-0000-0000-0000-000000000001', b);
    raise exception '2: B entrou sozinho no grupo de A';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.grupo_mensagens
   where grupo_id = '90000000-0000-0000-0000-000000000001';
  if n <> 0 then raise exception '2: B leu o chat de um grupo em que não está'; end if;

  -- ---------- C, amigo de A: vê a estante, não vê a anotação ----------
  perform set_config('request.jwt.claim.sub', c::text, true);
  select count(*) into n from public.obras where user_id = a;
  if n = 0 then raise exception '2: o amigo C não viu a estante de A'; end if;
  select count(*) into n from public.obras_notas where user_id = a;
  if n <> 0 then raise exception '2: o amigo C leu a anotação privada de A'; end if;
  select count(*) into n from public.mensagens;
  if n <> 1 then raise exception '2: C não leu a própria conversa com A'; end if;

  reset role;
end $$;


-- ============================================================
--  3) CACHE — `buscas` só pela função
-- ============================================================
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  c uuid := 'cccccccc-0000-0000-0000-00000000000c';
  m uuid;
  m2 uuid;
  n bigint;
  ids uuid[];
  i int;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- o SELECT direto, que é o que se fechou
  begin
    perform count(*) from public.buscas;
    raise exception '3: authenticated leu buscas direto';
  exception when insufficient_privilege then null;
  end;

  -- A escolhe "Berserk" e o cache aprende
  m := public.vincular_midia('{"anilist":"30002"}'::jsonb, 'manga', 'Berserk');
  if m is null then raise exception '3: vincular_midia não devolveu id'; end if;
  perform public.registrar_busca('berserk', 'manga', array[m]);

  -- B lê o que A ensinou: o cache é GLOBAL
  perform set_config('request.jwt.claim.sub', b::text, true);
  select array_agg(id) into ids from public.busca_em_cache('berserk', 'manga');
  if ids is null or ids[1] <> m then
    raise exception '3: busca_em_cache não devolveu a escolha de A para B (%)', ids;
  end if;

  -- termo fora da forma que o app produz: descartado, sem erro
  perform public.registrar_busca('Berserk!!', 'manga', array[m]);
  perform public.registrar_busca('<script>', 'manga', array[m]);
  perform public.registrar_busca('berserk', 'tipo-inventado', array[m]);

  -- B aponta "berserk" para OUTRA obra: a de A continua lá, atrás
  m2 := public.vincular_midia('{"anilist":"30003"}'::jsonb, 'manga', 'Outra obra qualquer');
  perform public.registrar_busca('berserk', 'manga', array[m2]);
  select array_agg(id) into ids from public.busca_em_cache('berserk', 'manga');
  if ids is null or cardinality(ids) <> 2 or ids[1] <> m2 or ids[2] <> m then
    raise exception '3: a segunda escrita apagou a primeira do cache (%)', ids;
  end if;

  -- limite: 60 gravações por hora por conta
  perform set_config('request.jwt.claim.sub', c::text, true);
  for i in 1 .. 61 loop
    perform public.registrar_busca('termo numero ' || i, 'manga', array[m]);
  end loop;

  reset role;

  select count(*) into n from public.buscas where termo in ('berserk!!', 'Berserk!!', '<script>');
  if n <> 0 then raise exception '3: termo fora da forma do app foi gravado'; end if;
  select count(*) into n from public.buscas where termo like 'termo numero %';
  if n <> 60 then raise exception '3: o limite de registrar_busca deixou % passar (esperava 60)', n; end if;
  if not exists (select 1 from interno.limites
                  where user_id = c and acao = 'registrar_busca' and recusadas >= 1) then
    raise exception '3: o excesso não ficou registrado em interno.limites';
  end if;
end $$;


-- ============================================================
--  4) CATÁLOGO — uma conta não decide pelas outras
-- ============================================================
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  c uuid := 'cccccccc-0000-0000-0000-00000000000c';
  m uuid;
  x uuid;
  y uuid;
  v_total integer;
  v_pub   text;
  i int;
begin
  set local role authenticated;

  -- ---------- escrita direta: fechada ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  begin
    insert into public.midias (titulo, ids_externos) values ('direta', '{"anilist":"555"}');
    raise exception '4: authenticated gravou direto em midias';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.midias set total = 99999;
    raise exception '4: authenticated alterou midias direto';
  exception when insufficient_privilege then null;
  end;

  -- ---------- a telemetria saiu da API; o catálogo, não ----------
  begin
    perform vezes_buscada from public.midias limit 1;
    raise exception '4: authenticated leu vezes_buscada';
  exception when insufficient_privilege then null;
  end;
  perform id, titulo, capa_url, ids_externos, total, pub from public.midias limit 1;

  -- ---------- o total: o atacante sozinho não move ----------
  m := public.vincular_midia('{"anilist":"40001"}'::jsonb, 'manga', 'Obra do total');

  perform public.registrar_total(m, 99999, 'finalizada');  -- A, adulterado
  reset role;
  select total, pub into v_total, v_pub from public.midias where id = m;
  if v_total is not null or v_pub is not null then
    raise exception '4: UMA conta mudou o catálogo (total %, pub %)', v_total, v_pub;
  end if;

  -- B confirma um número honesto: o total vira o de B (+ folga de 2),
  -- e não o do atacante
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.registrar_total(m, 120, 'lancamento');
  reset role;
  select total into v_total from public.midias where id = m;
  if v_total <> 122 then
    raise exception '4: com 99999 e 120, o total ficou % (esperava 122)', v_total;
  end if;

  -- C confirma "finalizada": 2 dos 3 votos. A folga some, e o total é o
  -- segundo maior voto, sem acréscimo.
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c::text, true);
  perform public.registrar_total(m, 118, 'finalizada');
  reset role;
  select total, pub into v_total, v_pub from public.midias where id = m;
  if v_pub <> 'finalizada' then
    raise exception '4: dois votos "finalizada" não mudaram o pub (%)', v_pub;
  end if;
  if v_total <> 120 then
    raise exception '4: obra finalizada ficou com total % (esperava 120, sem folga)', v_total;
  end if;

  -- o atacante vota de novo, mil vezes: é o MESMO voto, trocado
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  for i in 1 .. 5 loop
    perform public.registrar_total(m, 99999, 'pausada');
  end loop;
  reset role;
  select total, pub into v_total, v_pub from public.midias where id = m;
  if v_total <> 120 or v_pub <> 'finalizada' then
    raise exception '4: votar repetido moveu o catálogo (total %, pub %)', v_total, v_pub;
  end if;
  if (select count(*) from interno.catalogo_votos where midia_id = m) <> 3 then
    raise exception '4: votos repetidos da mesma conta viraram votos novos';
  end if;

  -- ---------- MAL e TMDB: classe diferente é obra diferente ----------
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  x := public.vincular_midia('{"anilist":"1","mal":"1"}'::jsonb, 'anime', 'Cowboy Bebop');
  perform set_config('request.jwt.claim.sub', b::text, true);
  y := public.vincular_midia('{"anilist":"30001","mal":"1"}'::jsonb, 'manga', 'Monster');
  if x = y then
    raise exception '4: o mangá (MAL 1) foi ligado ao anime (MAL 1)';
  end if;

  x := public.vincular_midia('{"tmdb":"1399"}'::jsonb, 'serie', 'Game of Thrones');
  y := public.vincular_midia('{"tmdb":"1399"}'::jsonb, 'filme', 'Um filme 1399');
  if x = y then
    raise exception '4: o filme (TMDB 1399) foi ligado à série (TMDB 1399)';
  end if;
  -- mesma classe continua juntando: série e dorama são "tv" no TMDB
  y := public.vincular_midia('{"tmdb":"1399"}'::jsonb, 'dorama', 'Game of Thrones');
  if x <> y then
    raise exception '4: série e dorama com o mesmo TMDB viraram duas obras';
  end if;

  -- ---------- sequestro de id: id de outra classe não entra na linha ----------
  x := public.vincular_midia('{"anilist":"1","mal":"77"}'::jsonb, 'manga', 'Cowboy Bebop');
  reset role;
  if (select ids_externos ->> 'mal' from public.midias where id = x) <> '1' then
    raise exception '4: um id de mangá entrou na linha do anime';
  end if;
  if not exists (select 1 from interno.catalogo_log where acao = 'criou' and user_id = a) then
    raise exception '4: a criação no catálogo não ficou registrada';
  end if;

  -- ---------- capa e formato de id ----------
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  x := public.vincular_midia('{"anilist":"40002"}'::jsonb, 'manga', 'Capa estranha',
                             p_capa_url => 'https://rastreio.exemplo/pixel.png');
  y := public.vincular_midia('{"anilist":"40003"}'::jsonb, 'manga', 'Capa do AniList',
                             p_capa_url => 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/x.jpg');
  reset role;
  if (select capa_url from public.midias where id = x) is not null then
    raise exception '4: capa de host desconhecido entrou no catálogo';
  end if;
  if (select capa_url from public.midias where id = y) is null then
    raise exception '4: capa legítima do AniList foi descartada';
  end if;

  set local role authenticated;
  begin
    perform public.vincular_midia('{"anilist":"abc"}'::jsonb, 'manga', 'Id torto');
    raise exception '4: id do AniList fora do formato foi aceito';
  exception when others then
    if sqlerrm not like 'nenhum id externo conhecido%' then raise; end if;
  end;

  -- ---------- limite de criação: 60 linhas novas por hora ----------
  perform set_config('request.jwt.claim.sub', c::text, true);
  for i in 1 .. 60 loop
    if public.vincular_midia(jsonb_build_object('anilist', (500000 + i)::text), 'manga',
                             'Criada em lote ' || i) is null then
      raise exception '4: o limite cortou antes da hora (na %ª)', i;
    end if;
  end loop;
  if public.vincular_midia('{"anilist":"600000"}'::jsonb, 'manga', 'A 61ª') is not null then
    raise exception '4: a 61ª criação na mesma hora passou';
  end if;
  -- e reconhecer obra que JÁ existe continua funcionando
  if public.vincular_midia('{"anilist":"30002"}'::jsonb, 'manga', 'Berserk') is null then
    raise exception '4: com o limite de criação estourado, nem obra existente vinculava';
  end if;

  reset role;
end $$;


-- ============================================================
--  5) MÉTRICAS — visitas
-- ============================================================
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  antes bigint;
  depois bigint;
  i int;
begin
  select coalesce((select total from public.visitas where dono = a), 0) into antes;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.registrar_visita(a);
  perform public.registrar_visita(a);   -- mesmo dia: não conta de novo
  perform public.registrar_visita(a);
  -- perfil que não existe não ganha linha
  perform public.registrar_visita('dddddddd-0000-0000-0000-00000000000d');

  -- A olhando a própria estante: não conta
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.registrar_visita(a);
  perform public.registrar_visita_share('5a000000-0000-0000-0000-00000000000a');
  reset role;

  select total into depois from public.visitas where dono = a;
  if depois - antes <> 1 then
    raise exception '5: três visitas de B no mesmo dia (e as de A a si mesma) somaram %', depois - antes;
  end if;
  if exists (select 1 from public.visitas where dono = 'dddddddd-0000-0000-0000-00000000000d') then
    raise exception '5: visita a perfil inexistente criou linha';
  end if;

  -- o link público: o visitante em laço bate no teto de 30 por hora
  antes := depois;
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  for i in 1 .. 50 loop
    perform public.registrar_visita_share('5a000000-0000-0000-0000-00000000000a');
  end loop;
  reset role;
  select total into depois from public.visitas where dono = a;
  -- a seção 1 já gastou uma das 30 desta hora
  if depois - antes <> 29 then
    raise exception '5: 50 chamadas ao link somaram % (esperava o teto: 29 restantes)', depois - antes;
  end if;

  -- o hash do dia não guarda quem visitou quem
  if exists (select 1 from interno.visitas_vistas v
              where position(convert_to(b::text, 'UTF8') in v.chave) > 0) then
    raise exception '5: a chave de visita guarda o uuid em claro';
  end if;
end $$;


-- ============================================================
--  6) STORAGE
-- ============================================================
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  n bigint;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into storage.objects (bucket_id, name) values ('capas', a::text || '/capa-de-a.jpg');
  insert into storage.objects (bucket_id, name) values ('avatars', a::text || '/avatar-de-a.jpg');

  -- A lista a própria pasta (é o que o avatarService faz)
  select count(*) into n from storage.objects where name like a::text || '/%';
  if n <> 2 then raise exception '6: A não listou a própria pasta (%)', n; end if;

  perform set_config('request.jwt.claim.sub', b::text, true);
  -- B não lista a pasta de A
  select count(*) into n from storage.objects where name like a::text || '/%';
  if n <> 0 then raise exception '6: B listou % arquivo(s) da pasta de A', n; end if;
  -- não escreve nela
  begin
    insert into storage.objects (bucket_id, name) values ('capas', a::text || '/plantada.jpg');
    raise exception '6: B escreveu na pasta de A';
  exception when insufficient_privilege then null;
  end;
  -- não sobrescreve arquivo de A
  update storage.objects set name = a::text || '/trocada.jpg' where name = a::text || '/capa-de-a.jpg';
  if found then raise exception '6: B sobrescreveu arquivo de A'; end if;
  delete from storage.objects where name like a::text || '/%';
  if found then raise exception '6: B apagou arquivo de A'; end if;

  -- o visitante não envia e não lista
  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    insert into storage.objects (bucket_id, name) values ('capas', 'anon/upload.jpg');
    raise exception '6: anon enviou arquivo';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from storage.objects;
  if n <> 0 then raise exception '6: anon listou % arquivo(s)', n; end if;
  reset role;

  -- e os baldes continuam públicos por URL, que é o que mantém as imagens
  if exists (select 1 from storage.buckets where id in ('avatars', 'capas', 'posts') and not public) then
    raise exception '6: um balde deixou de ser público — as URLs de imagem quebrariam';
  end if;
end $$;


-- ============================================================
--  7) DEFINER — a matriz, o search_path e os oráculos
-- ============================================================
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  c uuid := 'cccccccc-0000-0000-0000-00000000000c';
  publicas text[] := array['estante_publica', 'colecao_publica', 'resumo_publico',
                           'aparencia_publica', 'registrar_visita_share', 'nick_disponivel'];
  internas text[] := array['perfis_escolhas_sao_suas', 'recalcular_em_alta'];
  fora text;
  nome text;
begin
  -- anon executa SÓ as seis do link público e do cadastro
  select string_agg(p.oid::regprocedure::text, ', ') into fora
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and has_function_privilege('anon', p.oid, 'EXECUTE')
     and not (p.proname = any (publicas));
  if fora is not null then
    raise exception '7: anon executa definer fora do link público: %', fora;
  end if;

  foreach nome in array publicas loop
    if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                    where n.nspname = 'public' and p.proname = nome
                      and has_function_privilege('anon', p.oid, 'EXECUTE')) then
      raise exception '7: a pública % ficou fechada ao visitante — o link quebraria', nome;
    end if;
  end loop;

  -- as internas: ninguém de fora
  select string_agg(p.oid::regprocedure::text, ', ') into fora
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = any (internas)
     and (has_function_privilege('anon', p.oid, 'EXECUTE')
       or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if fora is not null then
    raise exception '7: função interna chamável pela API: %', fora;
  end if;

  -- search_path: nenhuma definer sem, e nenhuma com `public`
  select string_agg(p.oid::regprocedure::text || ' [' || coalesce(array_to_string(p.proconfig, ','), 'mutável') || ']', ', ')
    into fora
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and coalesce(array_to_string(p.proconfig, ','), '') not in ('search_path=""', 'search_path=''''');
  if fora is not null then
    raise exception '7: definer com search_path diferente de vazio: %', fora;
  end if;

  -- o schema interno não existe para a API
  if has_schema_privilege('anon', 'interno', 'USAGE')
     or has_schema_privilege('authenticated', 'interno', 'USAGE') then
    raise exception '7: o schema interno ficou visível para a API';
  end if;

  -- ---------- o oráculo de amizade ----------
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);
  if public.atividade_visivel_para('ac000000-0000-0000-0000-000000000001', c) then
    raise exception '7: B descobriu, pela atividade_visivel_para, que C é amigo de A';
  end if;
  perform set_config('request.jwt.claim.sub', c::text, true);
  if not public.atividade_visivel_para('ac000000-0000-0000-0000-000000000001', c) then
    raise exception '7: C, amigo de A, deixou de ver a atividade de A';
  end if;

  -- ---------- o e-mail pela busca de @nick ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  if (select display_name from public.buscar_por_nick('caio')) is distinct from 'caio' then
    raise exception '7: buscar_por_nick não devolveu o @nick como nome (%)',
      (select display_name from public.buscar_por_nick('caio'));
  end if;
  if exists (select 1 from public.buscar_por_nick('caio') x where x::text like '%segredo%') then
    raise exception '7: buscar_por_nick devolveu parte do e-mail';
  end if;
  reset role;
end $$;

-- ============================================================
--  8) BLOQUEIO — a contagem de não lidas não conta quem foi bloqueado
-- ============================================================
-- Por último, de propósito: bloquear apaga a amizade A–C, que as
-- seções acima usam.
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  c uuid := 'cccccccc-0000-0000-0000-00000000000c';
  g uuid := '90000000-0000-0000-0000-000000000001';
  n bigint;
begin
  -- C escreve para A na conversa e no grupo dos dois (como dono do
  -- banco: é a isca, não o que se prova)
  insert into public.mensagens (de, para, texto) values (c, a, 'nao-lida-de-C');
  insert into public.grupo_mensagens (grupo_id, de, texto) values (g, c, 'nao-lida-no-grupo');

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);

  select count(*) into n from public.nao_lidas() where tipo = 'amigo' and alvo_id = c;
  if n <> 1 then raise exception '8: antes do bloqueio, a conversa com C não aparecia como não lida'; end if;
  select count(*) into n from public.nao_lidas() where tipo = 'grupo' and alvo_id = g;
  if n <> 1 then raise exception '8: antes do bloqueio, o grupo não aparecia como não lido'; end if;

  perform public.bloquear(c);

  select count(*) into n from public.nao_lidas() where tipo = 'amigo' and alvo_id = c;
  if n <> 0 then raise exception '8: a conversa com quem A bloqueou continuou acendendo o selo'; end if;
  select coalesce(sum(quantas), 0) into n from public.nao_lidas() where tipo = 'grupo' and alvo_id = g;
  if n <> 0 then raise exception '8: o grupo contou % mensagem(ns) de quem A bloqueou', n; end if;

  -- e o bloqueio não expulsou ninguém do grupo (decisão do bloqueio.sql)
  reset role;
  select count(*) into n from public.grupo_membros where grupo_id = g and user_id in (a, c);
  if n <> 2 then raise exception '8: o bloqueio tirou alguém do grupo'; end if;
end $$;

-- Em stdout, e não como NOTICE: é esta linha que o
-- `instalacao-limpa.test.js` procura.
select 'todas as provas de segurança passaram' as resultado;

rollback;
