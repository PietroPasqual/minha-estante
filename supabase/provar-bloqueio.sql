-- ============================================================
--  As provas do bloqueio
--
--      psql "$URL" -v ON_ERROR_STOP=1 -f supabase/provar-bloqueio.sql
--
--  Rode DEPOIS do `bloqueio.sql`. Cada bloco levanta exceção quando o
--  que ele afirma não é verdade, então o `ON_ERROR_STOP=1` já
--  transforma este arquivo num passa/não passa. Mesmo desenho do
--  `instalacao/provas.sql`.
--
--  Tudo acontece dentro de uma transação que termina em ROLLBACK. Não
--  fica linha nenhuma depois, e dá para rodar num banco com dado de
--  verdade — mas prefira o descartável do `instalar.sh`.
--
--  ---------- por que este arquivo existe ----------
--  O relatório do fim do `bloqueio.sql` confere se as PEÇAS estão de
--  pé: a tabela existe, as 14 políticas citam a função, o `anon` não
--  alcança. Isso é ler a planta baixa.
--
--  Aqui a porta é empurrada. Três contas de verdade, RLS ligada,
--  `set role authenticated` — o que se mede é o que uma pessoa
--  consegue, não o que o esquema promete. É a mesma distinção que o
--  cabeçalho do `sondar-rls.mjs` faz entre o `auditoria.sql` e ele.
--
--  ---------- por que TRÊS contas, e não duas ----------
--  Duas provam a simetria. A terceira prova a decisão 2, que é a que
--  mais dá errado calada: o comentário do bloqueado tem de sumir para
--  quem bloqueou e CONTINUAR para quem não bloqueou ninguém. Com duas
--  contas, "sumiu para todo mundo" e "sumiu para os dois" dão o mesmo
--  resultado — e são coisas bem diferentes.
-- ============================================================

begin;

insert into auth.users (id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc')
on conflict do nothing;

grant all on all tables in schema public to authenticated;

do $$
declare
  a uuid := 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';  -- quem bloqueia
  b uuid := 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';  -- o bloqueado
  c uuid := 'cccccccc-cccc-cccc-cccc-cccccccccccc';  -- terceiro, não bloqueou ninguém
  n   integer;
  g   uuid;
  ata uuid;
  obr uuid;
  ok  boolean;

  -- Entrar como fulano é isto, e aparece muitas vezes.
  procedure_placeholder text;
begin
  -- ---------- o cenário ----------
  -- Montado como dono (sem role authenticated) para a RLS não atrapalhar
  -- a semeadura: o que se testa é a LEITURA depois, não o insert daqui.
  insert into public.perfis (user_id, display_name, username, visibilidade, estante_visivel)
  values (a, 'Ana',  'ana',  'publico', 'publico'),
         (b, 'Beto', 'beto', 'publico', 'publico'),
         (c, 'Caio', 'caio', 'publico', 'publico')
  on conflict (user_id) do update
     set visibilidade = 'publico', estante_visivel = 'publico';

  -- A e B são amigos, se seguem, estão no mesmo grupo e têm conversa.
  -- É o pior caso de propósito: todo laço que o app sabe criar.
  insert into public.amizades (de, para, status) values (a, b, 'aceita');
  insert into public.seguidores (seguidor, seguido) values (a, b), (b, a);

  -- ---------- e C é amigo dos dois ----------
  -- Não é enfeite, e a primeira versão desta prova errou aqui: C entrou
  -- sem laço nenhum, e a prova 10d falhou acusando que "o comentário de
  -- B sumiu para C". Sumira mesmo — mas por causa da RLS de
  -- `atividades`, que nunca deixou C ver post de estranho (o
  -- feed-desligado.sql derrubou a política que fazia isso). O bloqueio
  -- não tinha nada com aquilo.
  --
  -- Para a prova 10d medir a DECISÃO 2, C precisa enxergar o post de B
  -- por um caminho legítimo. Amizade é o mais curto.
  insert into public.amizades (de, para, status) values (c, b, 'aceita'), (c, a, 'aceita');

  insert into public.grupos (id, nome, dono) values (gen_random_uuid(), 'Clube', c)
  returning id into g;
  insert into public.grupo_membros (grupo_id, user_id) values (g, c), (g, a), (g, b);

  insert into public.mensagens (de, para, texto) values (b, a, 'oi, sou o Beto');
  insert into public.grupo_mensagens (grupo_id, de, texto) values (g, b, 'Beto no grupo');

  insert into public.obras (id, user_id, name, chapter)
  values (gen_random_uuid(), b, 'Obra do Beto', 1) returning id into obr;
  -- A também precisa de obra própria: a prova 16 mede o que o amigo C lê
  -- da estante DE A, e sem linha nenhuma ela aprovaria o silêncio.
  insert into public.obras (user_id, name, chapter, resenha)
  values (a, 'Obra da Ana', 1, 'resenha privada da Ana');

  insert into public.atividades (id, user_id, tipo) values (gen_random_uuid(), b, 'iniciou')
  returning id into ata;
  insert into public.comentarios (atividade_id, user_id, texto) values (ata, b, 'comentario do Beto');
  insert into public.curtidas_atividade (atividade_id, user_id) values (ata, b);
  insert into public.curtidas (obra_id, user_id) values (obr, b);

  set local role authenticated;

  -- ============================================================
  --  ANTES do bloqueio: A enxerga B. Sem isto, todas as provas de
  --  baixo passariam num app quebrado — "não vejo nada" é o resultado
  --  certo pelo motivo errado. É a mesma armadilha que o bloco 3 do
  --  sondar-rls.mjs descreve.
  -- ============================================================
  perform set_config('request.jwt.claim.sub', a::text, true);

  if not public.pode_ver_estante(b) then
    raise exception 'cenário inválido: A já não via a estante de B ANTES do bloqueio';
  end if;
  select count(*) into n from public.buscar_por_nick('beto');
  if n <> 1 then raise exception 'cenário inválido: A não achava @beto antes (%)', n; end if;
  select count(*) into n from public.comentarios where user_id = b;
  if n <> 1 then raise exception 'cenário inválido: A não via o comentário de B antes (%)', n; end if;

  -- ============================================================
  --  A BLOQUEIA B
  -- ============================================================
  perform public.bloquear(b);

  -- ---------- 1) simetria: os dois lados perdem a visão ----------
  -- A decisão 1 do bloqueio.sql. Se um dos dois lados continuar
  -- enxergando, o `ha_bloqueio` virou assimétrico.
  if public.pode_ver_estante(b) then
    raise exception '1a: A ainda vê a estante de B';
  end if;
  perform set_config('request.jwt.claim.sub', b::text, true);
  if public.pode_ver_estante(a) then
    raise exception '1b: B ainda vê a estante de A — o bloqueio virou assimétrico';
  end if;

  -- ---------- 2) o grupo: corta a visão, NÃO expulsa ----------
  -- A decisão mais fácil de errar. Os dois continuam membros, e nenhum
  -- lê a estante do outro pelo `colegas de grupo veem obras`.
  select count(*) into n from public.grupo_membros where grupo_id = g and user_id in (a, b);
  if n <> 2 then
    raise exception '2a: o bloqueio expulsou alguém do grupo (sobraram % de 2)', n;
  end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.obras where user_id = b;
  if n <> 0 then
    raise exception '2b: A leu % obra(s) de B pelo grupo em comum', n;
  end if;

  -- ---------- 3) a atividade, e portanto o repost ----------
  if public.atividade_visivel_para(ata, a) then
    raise exception '3a: A ainda vê a atividade de B — o repost continuaria possível';
  end if;
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.atividades where user_id = a;
  if n <> 0 then raise exception '3b: B ainda lê % atividade(s) de A', n; end if;

  -- ---------- 4) a busca por @nick ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.buscar_por_nick('beto');
  if n <> 0 then raise exception '4a: A ainda acha @beto na busca'; end if;
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.buscar_por_nick('ana');
  if n <> 0 then raise exception '4b: B ainda acha @ana na busca'; end if;

  -- ---------- 5) o perfil ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.perfis where user_id = b;
  if n <> 0 then raise exception '5a: A ainda lê o perfil de B'; end if;
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.perfis where user_id = a;
  if n <> 0 then raise exception '5b: B ainda lê o perfil de A'; end if;

  -- ---------- 6) laço existente desfeito ----------
  -- Decisão 3: amizade e seguir somem nos DOIS sentidos, e ninguém
  -- precisou pedir duas vezes.
  select count(*) into n from public.amizades
   where (de = a and para = b) or (de = b and para = a);
  if n <> 0 then raise exception '6a: a amizade sobreviveu ao bloqueio'; end if;
  select count(*) into n from public.seguidores
   where (seguidor = a and seguido = b) or (seguidor = b and seguido = a);
  if n <> 0 then raise exception '6b: sobrou % linha(s) de seguir', n; end if;

  -- ---------- 7) laço NOVO recusado ----------
  -- Sem isto o bloqueio duraria até o outro apertar "seguir" de novo.
  perform set_config('request.jwt.claim.sub', b::text, true);
  begin
    insert into public.seguidores (seguidor, seguido) values (b, a);
    raise exception '7a: B conseguiu voltar a seguir A';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.amizades (de, para, status) values (b, a, 'pendente');
    raise exception '7b: B conseguiu convidar A de novo';
  exception when insufficient_privilege then null;
  end;

  -- ---------- 8) o chat: histórico fica, mensagem nova não ----------
  -- Decisão 3. As duas metades importam: apagar seria destruir dado do
  -- outro, e aceitar mensagem nova seria não bloquear nada.
  select count(*) into n from public.mensagens where de = b and para = a;
  if n <> 1 then
    raise exception '8a: o histórico da conversa sumiu (% linhas, esperado 1)', n;
  end if;
  begin
    insert into public.mensagens (de, para, texto) values (b, a, 'ainda alcanço você?');
    raise exception '8b: B mandou mensagem nova para A depois do bloqueio';
  exception when insufficient_privilege then null;
  end;

  -- ---------- 9) o bloqueado NÃO descobre ----------
  -- Se ele lesse a linha, o bloqueio viraria notificação — e é a
  -- notificação que provoca a retaliação que o bloqueio evita.
  select count(*) into n from public.bloqueios;
  if n <> 0 then
    raise exception '9: B leu % linha(s) de `bloqueios` e sabe que foi bloqueado', n;
  end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.bloqueios;
  if n <> 1 then raise exception '9b: A não lê o próprio bloqueio (%)', n; end if;

  -- ============================================================
  --  DECISÃO 2 — some para os dois, FICA para terceiros
  --  É por isto que existe a conta C.
  -- ============================================================
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.comentarios where user_id = b;
  if n <> 0 then raise exception '10a: A ainda vê o comentário de B'; end if;
  select count(*) into n from public.curtidas_atividade where user_id = b;
  if n <> 0 then raise exception '10b: A ainda vê a curtida de B no post'; end if;
  select count(*) into n from public.curtidas where user_id = b;
  if n <> 0 then raise exception '10c: A ainda vê a curtida de B na obra'; end if;

  perform set_config('request.jwt.claim.sub', c::text, true);
  select count(*) into n from public.comentarios where user_id = b;
  if n <> 1 then
    raise exception '10d: o comentário de B sumiu para C, que não bloqueou ninguém (%)', n;
  end if;
  select count(*) into n from public.curtidas_atividade where user_id = b;
  if n <> 1 then raise exception '10e: a curtida de B sumiu para C (%)', n; end if;

  -- ---------- 11) o chat de grupo, pelos dois ângulos ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.grupo_mensagens where de = b;
  if n <> 0 then raise exception '11a: A ainda lê a mensagem de B no grupo'; end if;
  perform set_config('request.jwt.claim.sub', c::text, true);
  select count(*) into n from public.grupo_mensagens where de = b;
  if n <> 1 then
    raise exception '11b: a mensagem de B no grupo sumiu para C (%)', n;
  end if;

  -- ---------- 12) a sugestão de perfil ----------
  -- O ponto que o sugestoes-de-perfil.sql deixou marcado. Não dá para
  -- exigir que B APAREÇA sem semear três obras em comum e catalogadas;
  -- o que se prova aqui é o que o item pedia: que ele não apareça.
  perform set_config('request.jwt.claim.sub', a::text, true);
  select count(*) into n from public.sugestoes_de_perfil() s where s.user_id = b;
  if n <> 0 then raise exception '12: B ainda aparece nas sugestões de A'; end if;

  -- ---------- 13) desbloquear devolve a visão ----------
  -- Menos a amizade e o seguir, que a decisão 3 diz não voltarem.
  delete from public.bloqueios where bloqueador = a and bloqueado = b;
  if not public.pode_ver_estante(b) then
    raise exception '13a: desbloquear não devolveu a visão da estante';
  end if;
  select count(*) into n from public.buscar_por_nick('beto');
  if n <> 1 then raise exception '13b: desbloquear não devolveu a busca por @nick'; end if;
  select count(*) into n from public.amizades where (de = a and para = b) or (de = b and para = a);
  if n <> 0 then
    raise exception '13c: a amizade VOLTOU sozinha ao desbloquear — não é o que a decisão 3 diz';
  end if;

  -- ---------- 14) as bordas da própria tabela ----------
  perform set_config('request.jwt.claim.sub', a::text, true);
  begin
    perform public.bloquear(a);
    raise exception '14a: deu para bloquear a si mesmo';
  exception when others then
    if sqlerrm like '14a:%' then raise; end if;
  end;
  begin
    perform public.bloquear('00000000-0000-0000-0000-000000000000');
    raise exception '14b: deu para bloquear um uuid que não existe — a função é um oráculo';
  exception when others then
    if sqlerrm like '14b:%' then raise; end if;
  end;
  -- Bloquear duas vezes é inofensivo: dois toques rápidos no botão não
  -- podem virar erro na tela.
  perform public.bloquear(b);
  perform public.bloquear(b);
  select count(*) into n from public.bloqueios where bloqueador = a and bloqueado = b;
  if n <> 1 then raise exception '14c: bloquear duas vezes criou % linhas', n; end if;

  -- Escrever direto na tabela não pode: a `bloquear()` é o único
  -- caminho, porque ela é a transação que desfaz amizade e seguir.
  begin
    insert into public.bloqueios (bloqueador, bloqueado) values (a, c);
    raise exception '14d: deu para inserir em `bloqueios` sem passar pela função';
  exception when insufficient_privilege then null;
  end;

  -- ---------- 15) o grafo de bloqueios não é consultável ----------
  -- A `ha_bloqueio` é `security definer` e TEM de ser executável por
  -- `authenticated`, senão as 14 políticas caem com "permission denied"
  -- (foi medido). E toda função com EXECUTE vira RPC no PostgREST. Sem
  -- a linha do `auth.uid()` lá dentro, qualquer pessoa logada consultava
  -- quem bloqueou quem entre TERCEIROS — informação que ninguém infere
  -- olhando a própria tela.
  --
  -- Esta prova é a que guarda aquela linha. Se ela cair, o oráculo volta
  -- e nada mais avisa.
  perform set_config('request.jwt.claim.sub', c::text, true);
  if public.ha_bloqueio(a, b) then
    raise exception '15a: C consultou o bloqueio entre A e B — o grafo virou oráculo';
  end if;

  -- E o contrário continua valendo para quem é parte: sem isto, alguém
  -- "conserta" o 15a devolvendo `false` sempre, e a simetria morre
  -- calada — o bloqueado voltaria a enxergar quem o bloqueou.
  perform set_config('request.jwt.claim.sub', a::text, true);
  if not public.ha_bloqueio(a, b) then
    raise exception '15b: A não enxerga o próprio bloqueio — a simetria quebrou';
  end if;
  perform set_config('request.jwt.claim.sub', b::text, true);
  if not public.ha_bloqueio(b, a) then
    raise exception '15c: B não recebe `true` — é essa resposta que faz a simetria valer do lado dele';
  end if;

  -- ---------- 16) o "Só eu" continua valendo ----------
  -- Esta prova não é sobre bloqueio. Ela está aqui porque a seção 5.9
  -- deste arquivo REESCREVE as duas políticas de `obras` que o
  -- `estante-visivel.sql` tinha criado — e a primeira versão da
  -- reescrita esqueceu o `estante_visivel <> 'privado'`, apagando o
  -- "Só eu" para todo amigo e todo colega de grupo. O relatório do
  -- `estante-visivel.sql` confere isso, mas ele não roda de novo depois
  -- do `bloqueio.sql`. Esta roda.
  --
  -- As duas metades importam: sem a primeira, a regressão volta; sem a
  -- segunda, alguém "conserta" recusando tudo e apaga a estante do
  -- amigo, que é o defeito oposto e igualmente calado.
  reset role;
  update public.perfis set estante_visivel = 'privado' where user_id = a;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c::text, true);
  select count(*) into n from public.obras where user_id = a;
  if n <> 0 then
    raise exception '16a: com a estante em "Só eu", o amigo C leu % obra(s) de A', n;
  end if;

  reset role;
  update public.perfis set estante_visivel = 'amigos' where user_id = a;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', c::text, true);
  select count(*) into n from public.obras where user_id = a;
  if n = 0 then
    raise exception '16b: com a estante em "amigos", o amigo C não lê nada — a política fechou demais';
  end if;

  raise notice 'as 16 provas do bloqueio passaram';
end;
$$;

-- ---------- o sinal de aprovação, e por que ele fica AQUI ----------
-- A versão original terminava no `raise notice` acima e mais nada. No
-- `psql` isso basta — ele imprime NOTICE. O editor SQL do painel do
-- Supabase NÃO imprime: ele mostra conjuntos de resultado, e um arquivo
-- que só levanta NOTICE aparece lá como "Success. No rows returned".
-- Quem rodasse pelo painel via a MESMA tela para "as 16 provas
-- passaram" e para "o bloco nem chegou ao fim".
--
-- ---------- e por que DENTRO da transação, e não depois ----------
-- A primeira tentativa de conserto pôs este `select` depois do
-- `rollback`. Medido, e estava errado: com a `ha_bloqueio` sabotada, a
-- prova 15a levantou exceção E A LINHA DE APROVAÇÃO APARECEU ASSIM
-- MESMO, porque um cliente sem `ON_ERROR_STOP` segue para o próximo
-- comando depois do erro. Seria trocar um sinal mudo por um que mente,
-- que é pior.
--
-- Aqui dentro ele não tem como mentir: qualquer `raise exception` acima
-- deixa a transação em estado abortado, e no Postgres TODO comando
-- seguinte dentro dela falha com "current transaction is aborted" até
-- o `rollback`. Então ou a linha aparece porque as 16 passaram, ou não
-- aparece — não existe terceiro caso, e não depende do cliente.
--
-- As linhas já enviadas ao cliente não voltam com o `rollback`: o
-- resultado aparece na tela e o banco continua sem uma linha nova.
select 'as 16 provas do bloqueio passaram' as resultado,
       16                                  as provas,
       'nenhuma linha ficou no banco'      as limpeza;

rollback;
