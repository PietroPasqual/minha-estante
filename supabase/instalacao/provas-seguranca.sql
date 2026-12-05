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
--    4. CATÁLOGO  (a) o navegador não grava em `midias` por porta
--                 nenhuma — nem as duas antigas, depois do corte;
--                 (b) o servidor grava só o que a fonte respondeu: id
--                 de classe diferente não se mistura, outra fonte que
--                 cita o id da linha vincula, o ambíguo e o de outra
--                 família não, o total envenenado se corrige, capa de
--                 host estranho não entra, cota de consulta e de
--                 criação; (c) a transição: as portas antigas, enquanto
--                 não há corte, ainda não deixam uma conta mover o
--                 total, misturar classe ou pôr capa de rastreio
--    5. MÉTRICAS  visita conta uma vez por dia, não conta a si mesmo,
--                 nem perfil inexistente; link público tem teto
--    6. STORAGE   ninguém escreve nem lista a pasta de outro; anon não
--                 envia
--    7. DEFINER   a matriz de quem executa o quê, o search_path, e os
--                 dois oráculos fechados (atividade e e-mail)
--    8. BLOQUEIO  a contagem de não lidas não conta quem foi bloqueado
--    9. MOLDURAS  a cortesia do painel: cada um lê as suas; ninguém se
--                 dá moldura, nem mexe na cedida, pela API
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
    'select public.preparar_consulta_catalogo(''aaaaaaaa-0000-0000-0000-00000000000a'', ''anilist'', ''manga'', ''1'')',
    'select public.registrar_catalogo_verificado(''aaaaaaaa-0000-0000-0000-00000000000a'', ''anilist'', ''manga'', ''{"anilist":"1"}''::jsonb, ''forjada'')',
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

-- ---------- o perfil por estanty.com.br/<nick>, sem conta ----------
-- (perfil-sem-login.sql) A régua é a de Configurações → Privacidade:
-- perfil em "Qualquer pessoa" abre o cabeçalho; a estante, o nível e os
-- destaques só com a estante TAMBÉM em "Qualquer pessoa". Por padrão o
-- perfil nasce aberto e a estante em "Amigos" — é o caso da Ana.
do $$
declare
  n   bigint;
  sai text;
  j   jsonb;
begin
  -- Beto abre a estante para qualquer pessoa; Caio fecha o perfil.
  update public.perfis set estante_visivel = 'publico'
   where user_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
  update public.perfis set visibilidade = 'amigos'
   where user_id = 'cccccccc-0000-0000-0000-00000000000c';
  -- E a nota do Beto vira PÚBLICA: nem assim ela sai para quem não tem
  -- conta (o notas-no-perfil.sql a reservou a quem tem). `execute`
  -- porque a coluna nasce no notas-no-perfil.sql.
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'obras_notas'
                and column_name = 'publica') then
    execute 'update public.obras_notas set publica = true where obra_id = $1'
      using 'b0000000-0000-0000-0000-000000000001'::uuid;
  end if;

  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);

  -- Ana: o perfil abre, a estante não.
  j := public.perfil_por_nick('ana');
  if j is null then
    raise exception '1b: perfil em "Qualquer pessoa" não abriu para o visitante';
  end if;
  if (j ->> 'estante_aberta')::boolean then
    raise exception '1b: estante em "Amigos" marcada como aberta';
  end if;
  if jsonb_typeof(j -> 'totais') is distinct from 'null' then
    raise exception '1b: o nível de quem fechou a estante saiu no perfil público';
  end if;
  select count(*) into n from public.estante_por_nick('ana');
  if n <> 0 then
    raise exception '1b: estante em "Amigos" abriu % obra(s) para o visitante', n;
  end if;

  -- Beto: os dois abertos — a estante abre, sem a nota, nem a pública.
  select count(*) into n from public.estante_por_nick('beto');
  if n <> 1 then
    raise exception '1b: estante em "Qualquer pessoa" devolveu % obra(s), esperava 1', n;
  end if;
  select string_agg(x::text, ' ') into sai from public.estante_por_nick('beto') x;
  if sai like '%segredo-da-nota%' then
    raise exception '1b: a estante por @nick carregou a anotação';
  end if;
  j := public.perfil_por_nick('BETO ');
  if j is null or not (j ->> 'estante_aberta')::boolean
     or jsonb_typeof(j -> 'totais') is distinct from 'object' then
    raise exception '1b: o perfil do Beto não abriu com a estante (o @ ignora caixa e espaço)';
  end if;
  -- (o Beto daqui não tem foto; com foto, o endereço dela traz a pasta da
  -- conta — ver o cabeçalho do perfil-sem-login.sql)
  if (j - 'avatar_url')::text like '%bbbbbbbb%' or j::text like '%@exemplo.test%' then
    raise exception '1b: o perfil público entregou o id ou o e-mail da conta';
  end if;

  -- Caio: perfil em "Amigos" responde como quem não existe.
  if public.perfil_por_nick('caio') is not null then
    raise exception '1b: perfil em "Amigos" abriu para o visitante';
  end if;
  select count(*) into n from public.estante_por_nick('caio');
  if n <> 0 then raise exception '1b: a estante do perfil fechado abriu'; end if;
  if public.perfil_por_nick('ninguem_aqui') is not null then
    raise exception '1b: @nick inexistente devolveu perfil';
  end if;

  reset role;

  -- Quem bloqueou não vê, nem pelo endereço: Beto bloqueia Ana.
  insert into public.bloqueios (bloqueador, bloqueado)
    values ('bbbbbbbb-0000-0000-0000-00000000000b', 'aaaaaaaa-0000-0000-0000-00000000000a');
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', true);
  if public.perfil_por_nick('beto') is not null then
    raise exception '1b: bloqueada abriu o perfil de quem a bloqueou';
  end if;
  select count(*) into n from public.estante_por_nick('beto');
  if n <> 0 then raise exception '1b: bloqueada leu a estante de quem a bloqueou'; end if;
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);

  -- O mundo volta ao que as seções seguintes esperam.
  delete from public.bloqueios
   where bloqueador = 'bbbbbbbb-0000-0000-0000-00000000000b'
     and bloqueado  = 'aaaaaaaa-0000-0000-0000-00000000000a';
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'obras_notas'
                and column_name = 'publica') then
    execute 'update public.obras_notas set publica = false where obra_id = $1'
      using 'b0000000-0000-0000-0000-000000000001'::uuid;
  end if;
  update public.perfis set estante_visivel = 'amigos'
   where user_id = 'bbbbbbbb-0000-0000-0000-00000000000b';
  update public.perfis set visibilidade = 'publico'
   where user_id = 'cccccccc-0000-0000-0000-00000000000c';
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
  -- A escolhe "Berserk", e B escolhe outra obra: quem grava as linhas
  -- do catálogo é a Edge Function, com a chave do servidor
  set local role service_role;
  m  := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"30002"}', 'Berserk');
  m2 := public.registrar_catalogo_verificado(b, 'anilist', 'manga', '{"anilist":"30003"}', 'Outra obra qualquer');
  if m is null or m2 is null then
    raise exception '3: o servidor não catalogou as obras (% / %)', m, m2;
  end if;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- o SELECT direto, que é o que se fechou
  begin
    perform count(*) from public.buscas;
    raise exception '3: authenticated leu buscas direto';
  exception when insufficient_privilege then null;
  end;

  -- o cache aprende a escolha de A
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
--  4a) CATÁLOGO — o navegador não grava em `midias` por porta nenhuma
-- ============================================================
-- A instalação limpa nasce depois do corte (catalogo-corte.sql): as
-- duas portas antigas estão fechadas, e as duas novas são do servidor.
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  f text;
begin
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);

  -- ---------- escrita direta: fechada ----------
  begin
    insert into public.midias (titulo, ids_externos) values ('direta', '{"anilist":"555"}');
    raise exception '4a: authenticated gravou direto em midias';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.midias set total = 99999;
    raise exception '4a: authenticated alterou midias direto';
  exception when insufficient_privilege then null;
  end;

  -- ---------- a telemetria saiu da API; o catálogo, não ----------
  begin
    perform vezes_buscada from public.midias limit 1;
    raise exception '4a: authenticated leu vezes_buscada';
  exception when insufficient_privilege then null;
  end;
  perform id, titulo, capa_url, ids_externos, total, pub from public.midias limit 1;

  -- ---------- nenhuma das quatro funções que gravam no catálogo ----------
  foreach f in array array[
    'select public.vincular_midia(''{"anilist":"1"}''::jsonb, ''manga'', ''x'')',
    'select public.registrar_total(''00000000-0000-0000-0000-000000000000'', 5, null)',
    'select public.preparar_consulta_catalogo(''aaaaaaaa-0000-0000-0000-00000000000a'', ''anilist'', ''manga'', ''1'')',
    'select public.registrar_catalogo_verificado(''aaaaaaaa-0000-0000-0000-00000000000a'', ''anilist'', ''manga'', ''{"anilist":"1"}''::jsonb, ''forjada'')'
  ] loop
    begin
      execute f;
      raise exception '4a: authenticated executou: %', f;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- os sinais de busca continuam com o app
  perform public.marcar_busca('00000000-0000-0000-0000-000000000000');
  reset role;
end $$;


-- ============================================================
--  4b) CATÁLOGO — o servidor grava só o que a fonte respondeu
-- ============================================================
-- É o que a Edge Function faz depois de consultar a fonte: aqui a
-- "resposta da fonte" são os argumentos. O que se prova é o que o banco
-- aceita, recusa, vincula e corrige.
insert into auth.users (id, email) values
  ('eeeeeeee-0000-0000-0000-00000000000e', 'eva@exemplo.test')
on conflict (id) do nothing;

do $$
declare
  a  uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b  uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  e  uuid := 'eeeeeeee-0000-0000-0000-00000000000e';
  md1 text := '0a1b2c3d-0000-4000-8000-000000000001';
  md2 text := '0a1b2c3d-0000-4000-8000-000000000002';
  md3 text := '0a1b2c3d-0000-4000-8000-000000000003';
  md4 text := '0a1b2c3d-0000-4000-8000-000000000004';
  x uuid;
  y uuid;
  z uuid;
  r jsonb;
  v_total integer;
  v_pub   text;
  i int;
begin
  set local role service_role;

  -- ---------- entrada que não se sustenta: nada ----------
  if public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"abc"}', 'Id torto') is not null then
    raise exception '4b: id do AniList fora do formato foi aceito';
  end if;
  if public.registrar_catalogo_verificado(a, 'mangadex', 'anime', jsonb_build_object('mangadex', md1), 'X') is not null then
    raise exception '4b: MangaDex aceito como fonte de anime';
  end if;
  if public.registrar_catalogo_verificado(a, 'tmdb', 'filme', '{"imdb":"tt0137523"}', 'Sem o id da fonte') is not null then
    raise exception '4b: gravou sem o id da fonte consultada';
  end if;
  if public.registrar_catalogo_verificado('dddddddd-0000-0000-0000-00000000000d', 'anilist', 'manga',
                                          '{"anilist":"7000"}', 'Conta que não existe') is not null then
    raise exception '4b: gravou em nome de conta inexistente';
  end if;

  -- ---------- MAL e TMDB: classe diferente é obra diferente ----------
  x := public.registrar_catalogo_verificado(a, 'anilist', 'anime', '{"anilist":"7001","mal":"7001"}', 'Anime 7001');
  y := public.registrar_catalogo_verificado(b, 'anilist', 'manga', '{"anilist":"7002","mal":"7001"}', 'Mangá 7001');
  if x is null or y is null or x = y then
    raise exception '4b: o mangá (MAL 7001) e o anime (MAL 7001) não viraram duas obras (% / %)', x, y;
  end if;
  x := public.registrar_catalogo_verificado(a, 'tmdb', 'serie', '{"tmdb":"7399"}', 'Série 7399');
  y := public.registrar_catalogo_verificado(a, 'tmdb', 'filme', '{"tmdb":"7399"}', 'Filme 7399', p_total => 136);
  if x is null or y is null or x = y then
    raise exception '4b: o filme (TMDB 7399) e a série (TMDB 7399) não viraram duas obras';
  end if;
  -- série e dorama: mesma família, mesma classe no TMDB — mesma obra
  z := public.registrar_catalogo_verificado(b, 'tmdb', 'dorama', '{"tmdb":"7399"}', 'Série 7399');
  if z is distinct from x then
    raise exception '4b: quem escolheu como dorama não vinculou à linha da série (% / %)', z, x;
  end if;

  -- ---------- outra fonte que cita um id da linha: vincula e completa ----------
  -- A linha nasceu pelo AniList; alguém escolhe a mesma obra pelo
  -- MangaDex, cuja resposta traz `links.al` = o mesmo id.
  x := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7010"}', 'Berserk (servidor)');
  y := public.registrar_catalogo_verificado(b, 'mangadex', 'manga',
         jsonb_build_object('mangadex', md1, 'anilist', '7010'), 'Berserk pelo MangaDex');
  if y is distinct from x then
    raise exception '4b: a obra catalogada pelo AniList não vinculou pelo MangaDex (% / %)', y, x;
  end if;
  reset role;
  if (select ids_externos ->> 'mangadex' from public.midias where id = x) is distinct from md1 then
    raise exception '4b: o id do MangaDex confirmado pela fonte não entrou na linha';
  end if;
  -- o título continua o da fonte de origem: não troca a cada escolha
  if (select titulo from public.midias where id = x) <> 'Berserk (servidor)' then
    raise exception '4b: a escolha por outra fonte trocou o título da obra';
  end if;
  if not exists (select 1 from interno.catalogo_log
                  where midia_id = x and acao = 'acrescentou' and user_id = b
                    and detalhe ->> 'via' = 'servidor') then
    raise exception '4b: o id acrescentado não ficou registrado';
  end if;
  set local role service_role;

  -- ---------- a linha do id consultado vence as outras candidatas ----------
  x := public.registrar_catalogo_verificado(a, 'mangadex', 'manga', jsonb_build_object('mangadex', md2), 'Obra R');
  y := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7020"}', 'Obra S');
  z := public.registrar_catalogo_verificado(b, 'mangadex', 'manga',
         jsonb_build_object('mangadex', md2, 'anilist', '7020'), 'Obra R');
  if z is distinct from x then
    raise exception '4b: o id consultado não decidiu entre as candidatas (% / R % / S %)', z, x, y;
  end if;
  reset role;
  if (select ids_externos ? 'anilist' from public.midias where id = x) then
    raise exception '4b: o id do AniList de outra linha foi copiado para esta';
  end if;
  set local role service_role;

  -- ---------- ambíguo: duas candidatas e nenhuma com o id consultado ----------
  x := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7030"}', 'Obra P');
  y := public.registrar_catalogo_verificado(a, 'mangadex', 'manga',
         jsonb_build_object('mangadex', md3, 'mal', '7030'), 'Obra Q');
  z := public.registrar_catalogo_verificado(b, 'mangadex', 'manga',
         jsonb_build_object('mangadex', md4, 'anilist', '7030', 'mal', '7030'), 'Obra ambígua');
  if z is not null then
    raise exception '4b: com duas candidatas sem o id consultado, fundiu por palpite (%)', z;
  end if;

  -- ---------- outra família: dado estragado não se espalha ----------
  x := public.registrar_catalogo_verificado(a, 'anilist', 'anime', '{"anilist":"7040"}', 'Anime 7040');
  if public.registrar_catalogo_verificado(b, 'anilist', 'manga', '{"anilist":"7040"}', 'Mangá 7040') is not null then
    raise exception '4b: um mangá vinculou à linha de anime com o mesmo id do AniList';
  end if;

  -- ---------- o total e a situação são os da fonte ----------
  x := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7050"}', 'Obra 7050',
         p_total => 100, p_pub => 'lancamento');
  reset role;
  -- o total envenenado ANTES desta revisão (e o título, e a capa de rastreio)
  update public.midias
     set total = 99999, titulo = 'Título envenenado',
         capa_url = 'https://rastreio.exemplo/pixel.png', adulto = false
   where id = x;
  delete from interno.catalogo_verificado where midia_id = x;
  set local role service_role;
  perform public.registrar_catalogo_verificado(b, 'anilist', 'manga', '{"anilist":"7050"}', 'Obra 7050',
            p_total => 120, p_pub => 'finalizada', p_adulto => true);
  reset role;
  select total, pub into v_total, v_pub from public.midias where id = x;
  if v_total <> 120 or v_pub <> 'finalizada' then
    raise exception '4b: o total da fonte não substituiu o envenenado (total %, pub %)', v_total, v_pub;
  end if;
  if (select titulo from public.midias where id = x) <> 'Obra 7050' then
    raise exception '4b: o título envenenado sobreviveu à resposta da fonte';
  end if;
  if (select capa_url from public.midias where id = x) is not null then
    raise exception '4b: a capa de host desconhecido sobreviveu à resposta da fonte';
  end if;
  if not (select adulto from public.midias where id = x) then
    raise exception '4b: a marca de adulto da fonte não foi aplicada';
  end if;
  -- a fonte sem total não apaga o que já se sabe
  set local role service_role;
  perform public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7050"}', 'Obra 7050');
  reset role;
  if (select total from public.midias where id = x) <> 120 then
    raise exception '4b: uma resposta sem total apagou o total';
  end if;
  -- o filme: o total é a duração em minutos, como no app (lerFilme)
  if (select total from public.midias where tipo = 'filme' and ids_externos ->> 'tmdb' = '7399') <> 136 then
    raise exception '4b: o total do filme não é a duração';
  end if;
  set local role service_role;

  -- ---------- capa: só de host de capa ----------
  x := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7060"}', 'Capa estranha',
         p_capa_url => 'https://rastreio.exemplo/pixel.png');
  y := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7061"}', 'Capa do AniList',
         p_capa_url => 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/x.jpg');
  reset role;
  if (select capa_url from public.midias where id = x) is not null then
    raise exception '4b: capa de host desconhecido entrou no catálogo';
  end if;
  if (select capa_url from public.midias where id = y) is null then
    raise exception '4b: capa legítima do AniList foi descartada';
  end if;
  -- o MangaDex responde um cartão "You can read this at MangaDex" fora do
  -- site dele: não é capa (catalogo-capa-sem-mangadex.sql, 26/09/2026)
  set local role service_role;
  z := public.registrar_catalogo_verificado(a, 'anilist', 'manga', '{"anilist":"7062"}', 'Capa do MangaDex',
         p_capa_url => 'https://uploads.mangadex.org/covers/x/y.jpg.256.jpg');
  reset role;
  if (select capa_url from public.midias where id = z) is not null then
    raise exception '4b: capa do MangaDex entrou no catálogo';
  end if;
  if not exists (select 1 from interno.catalogo_log
                  where acao = 'criou' and user_id = a and detalhe ->> 'via' = 'servidor') then
    raise exception '4b: a criação pelo servidor não ficou registrada';
  end if;
  set local role service_role;

  -- ---------- limite de linhas novas: 60 por hora por conta ----------
  for i in 1 .. 60 loop
    if public.registrar_catalogo_verificado(e, 'anilist', 'manga',
         jsonb_build_object('anilist', (800000 + i)::text), 'Criada em lote ' || i) is null then
      raise exception '4b: o limite cortou antes da hora (na %ª)', i;
    end if;
  end loop;
  if public.registrar_catalogo_verificado(e, 'anilist', 'manga', '{"anilist":"800061"}', 'A 61ª') is not null then
    raise exception '4b: a 61ª criação na mesma hora passou';
  end if;
  -- e obra que JÁ existe continua vinculando
  if public.registrar_catalogo_verificado(e, 'anilist', 'manga', '{"anilist":"7010"}', 'Berserk (servidor)') is null then
    raise exception '4b: com o limite de criação estourado, nem obra existente vinculava';
  end if;

  -- ---------- preparar_consulta_catalogo: o atalho e a cota ----------
  -- conferida há pouco: vincula sem consultar e sem gastar cota
  r := public.preparar_consulta_catalogo(e, 'anilist', 'manga', '7010');
  if (r ->> 'consultar')::boolean or (r ->> 'midia_id') is null then
    raise exception '4b: obra conferida há pouco pediu consulta à fonte (%)', r;
  end if;
  -- outra família não serve de atalho
  r := public.preparar_consulta_catalogo(e, 'anilist', 'manga', '7040');
  if (r ->> 'midia_id') is not null then
    raise exception '4b: a linha de anime serviu de atalho para um mangá (%)', r;
  end if;
  -- entrada torta: nem consulta
  r := public.preparar_consulta_catalogo(e, 'mangadex', 'anime', md1);
  if (r ->> 'consultar')::boolean then
    raise exception '4b: fonte que não responde pelo tipo pediu consulta';
  end if;
  -- 60 consultas por hora (a de cima, do 7040, já gastou uma)
  for i in 1 .. 59 loop
    r := public.preparar_consulta_catalogo(e, 'anilist', 'manga', (900000 + i)::text);
    if not (r ->> 'consultar')::boolean then
      raise exception '4b: a cota de consulta cortou antes da hora (na %ª)', i;
    end if;
  end loop;
  r := public.preparar_consulta_catalogo(e, 'anilist', 'manga', '900099');
  if (r ->> 'consultar')::boolean then
    raise exception '4b: a 61ª consulta na mesma hora passou';
  end if;
  -- cota estourada e a obra no catálogo: o vínculo de reserva continua
  reset role;
  delete from interno.catalogo_verificado
   where midia_id = (select id from public.midias where ids_externos ->> 'anilist' = '7020');
  set local role service_role;
  r := public.preparar_consulta_catalogo(e, 'anilist', 'manga', '7020');
  if (r ->> 'consultar')::boolean or (r ->> 'midia_id') is null then
    raise exception '4b: com a cota estourada, a obra já catalogada ficou sem vínculo (%)', r;
  end if;
  reset role;
end $$;


-- ============================================================
--  4c) A TRANSIÇÃO — as portas antigas, enquanto o corte não roda
-- ============================================================
-- Em produção, entre o catalogo-com-fronteira.sql e o catalogo-corte.sql,
-- `vincular_midia` e `registrar_total` continuam com o app publicado. As
-- regras delas (votos, classe, capa, formato, limite) têm de valer nesse
-- intervalo. O grant reabre as duas SÓ dentro desta transação — que
-- termina em rollback — para medir os corpos; o revoke logo depois as
-- fecha de novo, e a seção 7 confere que ficaram fechadas.
grant execute on function public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text) to authenticated;
grant execute on function public.registrar_total(uuid, integer, text) to authenticated;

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

  -- ---------- o total: o atacante sozinho não move ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  m := public.vincular_midia('{"anilist":"40001"}'::jsonb, 'manga', 'Obra do total');

  perform public.registrar_total(m, 99999, 'finalizada');  -- A, adulterado
  reset role;
  select total, pub into v_total, v_pub from public.midias where id = m;
  if v_total is not null or v_pub is not null then
    raise exception '4c: UMA conta mudou o catálogo (total %, pub %)', v_total, v_pub;
  end if;

  -- B confirma um número honesto: o total vira o de B (+ folga de 2),
  -- e não o do atacante
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.registrar_total(m, 120, 'lancamento');
  reset role;
  select total into v_total from public.midias where id = m;
  if v_total <> 122 then
    raise exception '4c: com 99999 e 120, o total ficou % (esperava 122)', v_total;
  end if;

  -- C confirma "finalizada": 2 dos 3 votos. A folga some, e o total é o
  -- segundo maior voto, sem acréscimo.
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c::text, true);
  perform public.registrar_total(m, 118, 'finalizada');
  reset role;
  select total, pub into v_total, v_pub from public.midias where id = m;
  if v_pub <> 'finalizada' then
    raise exception '4c: dois votos "finalizada" não mudaram o pub (%)', v_pub;
  end if;
  if v_total <> 120 then
    raise exception '4c: obra finalizada ficou com total % (esperava 120, sem folga)', v_total;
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
    raise exception '4c: votar repetido moveu o catálogo (total %, pub %)', v_total, v_pub;
  end if;
  if (select count(*) from interno.catalogo_votos where midia_id = m) <> 3 then
    raise exception '4c: votos repetidos da mesma conta viraram votos novos';
  end if;

  -- ---------- MAL e TMDB: classe diferente é obra diferente ----------
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  x := public.vincular_midia('{"anilist":"1","mal":"1"}'::jsonb, 'anime', 'Cowboy Bebop');
  perform set_config('request.jwt.claim.sub', b::text, true);
  y := public.vincular_midia('{"anilist":"30001","mal":"1"}'::jsonb, 'manga', 'Monster');
  if x = y then
    raise exception '4c: o mangá (MAL 1) foi ligado ao anime (MAL 1)';
  end if;

  x := public.vincular_midia('{"tmdb":"1399"}'::jsonb, 'serie', 'Game of Thrones');
  y := public.vincular_midia('{"tmdb":"1399"}'::jsonb, 'filme', 'Um filme 1399');
  if x = y then
    raise exception '4c: o filme (TMDB 1399) foi ligado à série (TMDB 1399)';
  end if;
  -- mesma classe continua juntando: série e dorama são "tv" no TMDB
  y := public.vincular_midia('{"tmdb":"1399"}'::jsonb, 'dorama', 'Game of Thrones');
  if x <> y then
    raise exception '4c: série e dorama com o mesmo TMDB viraram duas obras';
  end if;

  -- ---------- sequestro de id: id de outra classe não entra na linha ----------
  x := public.vincular_midia('{"anilist":"1","mal":"77"}'::jsonb, 'manga', 'Cowboy Bebop');
  reset role;
  if (select ids_externos ->> 'mal' from public.midias where id = x) <> '1' then
    raise exception '4c: um id de mangá entrou na linha do anime';
  end if;
  if not exists (select 1 from interno.catalogo_log where acao = 'criou' and user_id = a) then
    raise exception '4c: a criação no catálogo não ficou registrada';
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
    raise exception '4c: capa de host desconhecido entrou no catálogo';
  end if;
  if (select capa_url from public.midias where id = y) is null then
    raise exception '4c: capa legítima do AniList foi descartada';
  end if;

  set local role authenticated;
  begin
    perform public.vincular_midia('{"anilist":"abc"}'::jsonb, 'manga', 'Id torto');
    raise exception '4c: id do AniList fora do formato foi aceito';
  exception when others then
    if sqlerrm not like 'nenhum id externo conhecido%' then raise; end if;
  end;

  -- ---------- limite de criação: 60 linhas novas por hora ----------
  perform set_config('request.jwt.claim.sub', c::text, true);
  for i in 1 .. 60 loop
    if public.vincular_midia(jsonb_build_object('anilist', (500000 + i)::text), 'manga',
                             'Criada em lote ' || i) is null then
      raise exception '4c: o limite cortou antes da hora (na %ª)', i;
    end if;
  end loop;
  if public.vincular_midia('{"anilist":"600000"}'::jsonb, 'manga', 'A 61ª') is not null then
    raise exception '4c: a 61ª criação na mesma hora passou';
  end if;
  -- e reconhecer obra que JÁ existe continua funcionando
  if public.vincular_midia('{"anilist":"30002"}'::jsonb, 'manga', 'Berserk') is null then
    raise exception '4c: com o limite de criação estourado, nem obra existente vinculava';
  end if;

  reset role;
end $$;

revoke execute on function public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text) from authenticated;
revoke execute on function public.registrar_total(uuid, integer, text) from authenticated;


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
                           'aparencia_publica', 'registrar_visita_share', 'nick_disponivel',
                           'perfil_por_nick', 'estante_por_nick'];
  internas text[] := array['perfis_escolhas_sao_suas', 'recalcular_em_alta'];
  fora text;
  nome text;
begin
  -- anon executa SÓ as oito do link público, do perfil por @nick e do cadastro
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

  -- ---------- o catálogo: as do servidor e as duas depois do corte ----------
  select string_agg(p.oid::regprocedure::text, ', ') into fora
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('preparar_consulta_catalogo', 'registrar_catalogo_verificado')
     and (has_function_privilege('anon', p.oid, 'EXECUTE')
       or has_function_privilege('authenticated', p.oid, 'EXECUTE')
       or not has_function_privilege('service_role', p.oid, 'EXECUTE'));
  if fora is not null then
    raise exception '7: função do servidor com o papel errado: %', fora;
  end if;
  if not exists (select 1 from interno.marcos mc where mc.nome = 'catalogo_so_servidor') then
    raise exception '7: a instalação limpa não passou pelo catalogo-corte.sql';
  end if;
  select string_agg(p.oid::regprocedure::text, ', ') into fora
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('vincular_midia', 'registrar_total')
     and (has_function_privilege('anon', p.oid, 'EXECUTE')
       or has_function_privilege('authenticated', p.oid, 'EXECUTE'));
  if fora is not null then
    raise exception '7: porta antiga do catálogo aberta depois do corte: %', fora;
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

-- ============================================================
-- 9) MOLDURAS CEDIDAS — o painel cede; ninguém se dá pela API
-- ============================================================
-- `molduras-cedidas.sql`. A isca é cedida como dono do banco (é o gesto
-- do painel, não o que se prova).
do $$
declare
  a uuid := 'aaaaaaaa-0000-0000-0000-00000000000a';
  b uuid := 'bbbbbbbb-0000-0000-0000-00000000000b';
  n bigint;
  negado boolean;
begin
  insert into public.molduras_cedidas (user_id, moldura) values (a, 'sombra'), (a, 'chama');

  -- a lista fechada vale aqui também
  begin
    insert into public.molduras_cedidas (user_id, moldura) values (a, 'dourada-lendaria');
    raise exception '9: aceitou ceder uma moldura que não existe';
  exception when check_violation then null;
  end;

  set local role anon;
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    select count(*) into n from public.molduras_cedidas;
    raise exception '9: anon leu % linha(s) de molduras_cedidas', n;
  exception when insufficient_privilege then null;
  end;

  reset role;
  set local role authenticated;

  -- A lê as próprias, e só elas
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.molduras_cedidas;
  if n <> 2 then raise exception '9: A viu % das próprias 2 cedidas', n; end if;

  -- B não vê as de A
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.molduras_cedidas;
  if n <> 0 then raise exception '9: B viu % cedida(s) de A', n; end if;

  -- ninguém se dá, nem dá a outro, nem mexe no que foi cedido
  negado := false;
  begin
    insert into public.molduras_cedidas (user_id, moldura) values (b, 'sombra');
  exception when insufficient_privilege then negado := true;
  end;
  if not negado then raise exception '9: B se deu uma moldura pela API'; end if;

  perform set_config('request.jwt.claim.sub', a::text, true);
  negado := false;
  begin
    insert into public.molduras_cedidas (user_id, moldura) values (a, 'anel');
  exception when insufficient_privilege then negado := true;
  end;
  if not negado then raise exception '9: A se deu mais uma moldura pela API'; end if;

  negado := false;
  begin
    update public.molduras_cedidas set user_id = b where user_id = a;
  exception when insufficient_privilege then negado := true;
  end;
  if not negado then raise exception '9: A moveu a própria cortesia pela API'; end if;

  negado := false;
  begin
    delete from public.molduras_cedidas where user_id = a;
  exception when insufficient_privilege then negado := true;
  end;
  if not negado then raise exception '9: A apagou cedidas pela API'; end if;

  reset role;
  select count(*) into n from public.molduras_cedidas where user_id = a;
  if n <> 2 then raise exception '9: as cedidas de A mudaram (% linhas)', n; end if;
  select count(*) into n from public.molduras_cedidas where user_id = b;
  if n <> 0 then raise exception '9: nasceu cedida para B'; end if;
end $$;

-- Em stdout, e não como NOTICE: é esta linha que o
-- `instalacao-limpa.test.js` procura.
select 'todas as provas de segurança passaram' as resultado;

rollback;
