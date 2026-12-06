-- ============================================================
--  As provas que a instalação limpa tem de passar
--
--  Rode DEPOIS do `instalar.sh`. Cada bloco levanta exceção quando o
--  que ele afirma não é verdade, então `psql -v ON_ERROR_STOP=1` já
--  transforma este arquivo num passa/não passa.
--
--  Tudo acontece dentro de uma transação que termina em ROLLBACK: não
--  fica linha nenhuma depois.
--
--  São os quatro testes que o Bloco 4 da auditoria pede pelo nome:
--  instalação limpa, RLS com usuários distintos, constraints recusando
--  dado inválido, e Storage impedindo escrita na pasta de outra pessoa.
-- ============================================================

begin;

-- Precisa existir gente para as chaves estrangeiras.
insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222'),
  -- A terceira conta é dos depoimentos: alguém que NÃO é amigo de A, e
  -- que por isso não pode escrever sobre A nem ler o que B escreveu.
  ('33333333-3333-3333-3333-333333333333')
on conflict do nothing;

-- As contas de teste "nascem" em 2020: as provas gravam leituras com
-- datas fixas de 2026, e o `leituras-data-no-limite.sql` puxa para a
-- criação da conta toda leitura anterior a ela. Com a conta criada
-- agora, a leitura de fevereiro viraria leitura de hoje.
update auth.users set created_at = '2020-01-01T00:00:00Z'
 where id in ('11111111-1111-1111-1111-111111111111',
              '22222222-2222-2222-2222-222222222222',
              '33333333-3333-3333-3333-333333333333');

-- ------------------------------------------------------------
-- A data de uma leitura não é inventada (leituras-data-no-limite.sql)
-- ------------------------------------------------------------
-- Achado em produção em 04/12/2026: leituras em 2099 e 1900. Uma em
-- 2099 é "desta semana" em toda semana do ranking dos amigos.
do $$
declare
  a constant uuid := '11111111-1111-1111-1111-111111111111';
  o uuid;
  quando timestamptz;
begin
  insert into public.obras (user_id, name) values (a, 'prova-data') returning id into o;

  insert into public.leituras (user_id, obra_id, delta, created_at)
    values (a, o, 1, '2099-12-31T00:00:00Z') returning created_at into quando;
  if quando > now() then
    raise exception 'leitura no futuro entrou como veio (%): o ranking da semana a conta para sempre', quando;
  end if;

  insert into public.leituras (user_id, obra_id, delta, created_at)
    values (a, o, 1, '1900-01-01T00:00:00Z') returning created_at into quando;
  if quando <> '2020-01-01T00:00:00Z' then
    raise exception 'leitura de antes da conta não foi para a criação da conta: %', quando;
  end if;

  -- a fila offline manda o instante real; ele tem de passar intacto
  insert into public.leituras (user_id, obra_id, delta, created_at)
    values (a, o, 1, '2026-02-01T12:00:00Z') returning created_at into quando;
  if quando <> '2026-02-01T12:00:00Z' then
    raise exception 'leitura offline teve a data mexida: %', quando;
  end if;

  delete from public.leituras where obra_id = o;
  delete from public.obras where id = o;
end $$;

-- No Supabase estes grants já vêm feitos.
grant usage on schema storage to authenticated;
grant all on all tables in schema public  to authenticated;
grant all on all tables in schema storage to authenticated;

do $$
declare
  a uuid := '11111111-1111-1111-1111-111111111111';
  b uuid := '22222222-2222-2222-2222-222222222222';
  n integer;
  sem_rls text;
begin
  -- ---------- 1) a instalação ficou de pé ----------
  select string_agg(c.relname, ', ' order by c.relname) into sem_rls
    from pg_class c
    join pg_namespace ns on ns.oid = c.relnamespace
   where ns.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if sem_rls is not null then
    raise exception 'RLS desligada em: %', sem_rls;
  end if;

  -- Tabela com RLS ligada e ZERO política é tabela trancada: não vaza
  -- nada, e nada funciona. Foi assim que onze tabelas passaram
  -- despercebidas — a prova antiga só exercia `obras` e `perfis`.
  --
  -- ---------- as duas exceções, e por que são exceções ----------
  -- As de sufixo `_backup`: guardam linha de várias contas antes de uma
  -- limpeza, e ninguém as lê pela API. Sem esta exceção a prova
  -- acusaria o `limpar-leituras-invalidas.sql` por fazer a coisa certa.
  --
  -- `em_alta`: trancada é o desenho, não o descuido. A tabela é lida
  -- SÓ pela `em_alta_agora()`, que roda como dona e escolhe as colunas
  -- — uma política aqui desfaria isso, entregando `posicao` e
  -- `janela_fim` e abrindo a porta para alguém cruzar a tabela com
  -- outra coisa. Ver o passo 5 do supabase/em-alta.sql.
  --
  -- `buscas`: mesma decisão, pelo mesmo motivo. Listar a tabela dava a
  -- qualquer conta todos os termos procurados no app; a leitura é só
  -- pela `busca_em_cache()`, que responde a UM termo exato. Ver o
  -- supabase/buscas-so-pela-funcao.sql.
  --
  -- A exceção é NOMEADA e não um padrão: cada tabela trancada tem de
  -- ser uma decisão escrita, senão a próxima passa despercebida — que
  -- é exatamente o que esta prova existe para impedir.
  -- Subconsulta porque o `group by ... having` devolve UMA LINHA POR
  -- TABELA, e um `select into` sobre ele pegaria só a primeira.
  select string_agg(t, ', ' order by t) into sem_rls from (
    select c.relname as t
      from pg_class c
      join pg_namespace ns on ns.oid = c.relnamespace
      left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
     where ns.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
       and c.relname not like '%\_backup'
       and c.relname not in ('em_alta', 'buscas')
     group by c.relname
    having count(p.policyname) = 0
  ) trancadas;
  if sem_rls is not null then
    raise exception 'trancada (RLS ligada, nenhuma política): %', sem_rls;
  end if;

  select count(*) into n from storage.buckets
   where file_size_limit is null or allowed_mime_types is null;
  if n > 0 then
    raise exception '% balde(s) sem limite de tamanho ou lista de tipos', n;
  end if;

  -- ---------- 2) uma conta não vê nem escreve na outra ----------
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', a::text, true);
  insert into public.obras (user_id, name, chapter) values (a, 'Obra da conta A', 1);

  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.obras;
  if n <> 0 then
    raise exception 'a conta B enxergou % obra(s) da conta A', n;
  end if;

  begin
    insert into public.obras (user_id, name) values (a, 'plantada por B');
    raise exception 'a conta B gravou uma obra NA CONTA de A';
  exception when insufficient_privilege then
    null; -- é o que tem de acontecer
  end;

  -- ---------- 3) o Storage é por pasta ----------
  begin
    insert into storage.objects (bucket_id, name) values ('capas', a::text || '/roubada.jpg');
    raise exception 'a conta B escreveu na pasta de A dentro de `capas`';
  exception when insufficient_privilege then
    null;
  end;

  begin
    insert into storage.objects (bucket_id, name) values ('avatars', a::text || '/roubada.jpg');
    raise exception 'a conta B escreveu na pasta de A dentro de `avatars`';
  exception when insufficient_privilege then
    null;
  end;

  -- e na própria pasta continua podendo: uma regra que barra todo mundo
  -- não é segurança, é app quebrado
  insert into storage.objects (bucket_id, name) values ('capas', b::text || '/minha.jpg');

  reset role;

  -- ---------- 4) as constraints recusam ----------
  begin
    insert into public.obras (user_id, name, chapter) values (a, 'X', -5);
    raise exception 'o banco aceitou capítulo negativo';
  exception when check_violation then null;
  end;

  begin
    insert into public.obras (user_id, name) values (a, repeat('x', 400));
    raise exception 'o banco aceitou nome de 400 caracteres';
  exception when check_violation then null;
  end;

  begin
    insert into public.obras (user_id, name, tags) values (a, 'X', array[repeat('t', 100)]);
    raise exception 'o banco aceitou etiqueta de 100 caracteres';
  exception when check_violation then null;
  end;

  begin
    insert into public.obras (user_id, name, volumes) values (a, 'X', '[{"v":"um"}]'::jsonb);
    raise exception 'o banco aceitou volume com texto no lugar de número';
  exception when check_violation then null;
  end;

  begin
    insert into public.visitas (dono, total) values (a, -1);
    raise exception 'o banco aceitou contador de visitas negativo';
  exception when check_violation then null;
  end;

  begin
    insert into public.push_inscricoes (user_id, endpoint, p256dh, auth)
      values (a, repeat('u', 5000), 'kkkkkkkkkkkk', 'aaaaaaaaaaaa');
    raise exception 'o banco aceitou endpoint de push de 5000 caracteres';
  exception when check_violation then null;
  end;

  -- ---------- 5) a aparência do perfil ----------
  -- As quatro travas do `aparencia-perfil.sql`. A do título é a que
  -- mais importa: ele deixou de ser privado, e sem ela qualquer pessoa
  -- grava texto arbitrário pela API e o exibe no feed de outras.
  insert into public.perfis (user_id) values (a)
    on conflict (user_id) do nothing;

  begin
    update public.perfis set titulo = '<script>oi</script>' where user_id = a;
    raise exception 'o banco aceitou um título que não é nome de conquista';
  exception when check_violation then null;
  end;

  begin
    update public.perfis set cor_destaque = 'roxo-neon' where user_id = a;
    raise exception 'o banco aceitou uma cor fora da paleta';
  exception when check_violation then null;
  end;

  begin
    update public.perfis set destaques = array[
      gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
      gen_random_uuid(), gen_random_uuid()
    ] where user_id = a;
    raise exception 'o banco aceitou cinco obras na vitrine de quatro';
  exception when check_violation then null;
  end;

  begin
    update public.perfis set destaques = array[a, a] where user_id = a;
    raise exception 'o banco aceitou a mesma obra duas vezes na vitrine';
  exception when check_violation then null;
  end;

  -- E o que é válido continua passando: uma trava que barra tudo não é
  -- trava, é recurso quebrado.
  update public.perfis
     set titulo = 'Maratonista', cor_destaque = 'jade', destaques = array[a]
   where user_id = a;

  -- ---------- 6) ninguém personaliza a estante de outra pessoa ----------
  -- A regra central deste recurso: a aparência é de quem é dono dela. A
  -- política de update de `perfis` (`auth.uid() = user_id`) é quem
  -- garante, e as colunas novas entram sob ela sem exceção.
  insert into public.perfis (user_id) values (b)
    on conflict (user_id) do nothing;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);

  update public.perfis set cor_destaque = 'carmim' where user_id = a;
  if found then
    raise exception 'a conta B pintou o perfil de A';
  end if;

  -- e na própria continua podendo
  update public.perfis set cor_destaque = 'oceano' where user_id = b;
  if not found then
    raise exception 'a conta B não conseguiu escolher a cor do PRÓPRIO perfil';
  end if;

  reset role;

  -- ============================================================
  --  Fase 2 da personalização — supabase/perfil-fase-2.sql
  -- ============================================================

  -- ---------- 7) cada trava recusa o que deve ----------
  -- Um laço, e não dez blocos copiados: o que muda entre os casos é o
  -- comando e o nome. Um `begin/exception` por caso porque um erro
  -- aborta a transação inteira, e aqui a transação é a prova.
  declare
    casos text[][] := array[
      array['moldura inventada',     'update public.perfis set moldura=''dourada-lendaria'' where user_id=$A$'],
      array['quatro insígnias',      'update public.perfis set insignias=array[''coruja'',''critico'',''imortal'',''lendario''] where user_id=$A$'],
      array['insígnia repetida',     'update public.perfis set insignias=array[''coruja'',''coruja''] where user_id=$A$'],
      array['insígnia inventada',    'update public.perfis set insignias=array[''mestre-supremo''] where user_id=$A$'],
      array['banner fora do bucket', 'update public.perfis set banner_url=''https://malvado.exemplo/rastreia.png'' where user_id=$A$'],
      array['status de 30 dias',     'update public.perfis set status_texto=''oi'', status_expira_em=now()+interval ''30 days'' where user_id=$A$'],
      array['status longo demais',   'update public.perfis set status_texto=repeat(''a'',61), status_expira_em=now()+interval ''1 day'' where user_id=$A$'],
      array['status com quebra',     'update public.perfis set status_texto=E''oi\nola'', status_expira_em=now()+interval ''1 day'' where user_id=$A$'],
      array['letra no lugar de emoji','update public.perfis set status_emoji=''A'', status_expira_em=now()+interval ''1 day'' where user_id=$A$'],
      array['vinte emoji de uma vez','update public.perfis set status_emoji=repeat(''🙂'',20), status_expira_em=now()+interval ''1 day'' where user_id=$A$'],
      array['módulo inventado',      'update public.perfis set ordem_modulos=array[''vitrine-secreta''] where user_id=$A$'],
      array['módulo repetido',       'update public.perfis set ordem_modulos=array[''diario'',''diario''] where user_id=$A$'],
      array['duas divisas',          'update public.perfis set ordem_modulos=array[''ocultos'',''diario'',''ocultos''] where user_id=$A$'],
      array['obra que não existe',   'update public.perfis set lendo_agora=''99999999-9999-9999-9999-999999999999'' where user_id=$A$'],
      array['lista que não existe',  'update public.perfis set lista_destaque=''99999999-9999-9999-9999-999999999999'' where user_id=$A$']
    ];
    i int;
  begin
    for i in 1 .. array_length(casos, 1) loop
      begin
        execute replace(casos[i][2], '$A$', quote_literal(a));
        raise exception 'a trava deixou passar: %', casos[i][1];
      exception
        when check_violation or foreign_key_violation then null;
      end;
    end loop;
  end;

  -- ---------- 7.1) o que é de outra pessoa não vira sua vitrine ----------
  -- A FK só sabe se o uuid aponta para uma linha que EXISTE; quem sabe
  -- se ela é SUA é o gatilho `perfis_escolhas_sao_suas`. Sem ele, um
  -- PATCH à mão punha no seu perfil a obra de qualquer um — e `perfis` é
  -- gravável pela API com a chave anon.
  insert into public.obras (id, user_id, name)
    values ('b0b0b0b0-0000-0000-0000-000000000001', b, 'Obra da conta B')
    on conflict (id) do nothing;
  insert into public.colecoes (user_id, nome, visibilidade, share_id)
    values (b, 'Lista da conta B', 'link', 'b0b0b0b0-0000-0000-0000-000000000002')
    on conflict do nothing;
  insert into public.colecoes (user_id, nome, visibilidade, share_id)
    values (a, 'Minha lista fechada', 'privada', 'a0a0a0a0-0000-0000-0000-000000000001')
    on conflict do nothing;
  insert into public.colecoes (user_id, nome, visibilidade, share_id)
    values (a, 'Minha lista publicada', 'link', 'a0a0a0a0-0000-0000-0000-000000000002')
    on conflict do nothing;

  declare
    alheios text[][] := array[
      array['obra de outra pessoa em lendo_agora', 'update public.perfis set lendo_agora=''b0b0b0b0-0000-0000-0000-000000000001'' where user_id=$A$'],
      array['obra de outra pessoa em obra_da_vez', 'update public.perfis set obra_da_vez=''b0b0b0b0-0000-0000-0000-000000000001'' where user_id=$A$'],
      array['lista de outra pessoa em destaque',   'update public.perfis set lista_destaque=''b0b0b0b0-0000-0000-0000-000000000002'' where user_id=$A$'],
      array['lista sua, mas não publicada',        'update public.perfis set lista_destaque=''a0a0a0a0-0000-0000-0000-000000000001'' where user_id=$A$']
    ];
    j int;
  begin
    for j in 1 .. array_length(alheios, 1) loop
      begin
        execute replace(alheios[j][2], '$A$', quote_literal(a));
        raise exception 'o gatilho deixou passar: %', alheios[j][1];
      exception
        when check_violation or foreign_key_violation then null;
      end;
    end loop;
  end;

  -- E a lista que é sua E está publicada passa: uma trava que barra tudo
  -- não é trava.
  update public.perfis
     set lista_destaque = 'a0a0a0a0-0000-0000-0000-000000000002'
   where user_id = a;
  if not found then
    raise exception 'o gatilho barrou a lista publicada do próprio dono';
  end if;

  -- ---------- 7.2) status sem prazo é "para sempre", e passa ----------
  -- Este caso era uma RECUSA: o `perfis_status_tem_prazo` exigia prazo,
  -- com o argumento de que status sem expiração é uma segunda bio. O
  -- dono pediu a opção, a trava caiu, e a prova virou do avesso — que é
  -- o lugar certo para ela ficar, porque uma trava removida sem prova
  -- volta sozinha no próximo `create or replace`.
  update public.perfis
     set status_emoji = '📖', status_texto = 'lendo sempre', status_expira_em = null
   where user_id = a;
  if not found then
    raise exception 'o banco recusou um status sem prazo';
  end if;

  -- ---------- 8) e o que é válido continua passando ----------
  -- Inclusive os emoji compostos, que foram o caso em que a primeira
  -- versão errou: com teto de 16 bytes ela recusava 👨‍👩‍👧, que tem 18.
  -- O pior caso comum medido é 👩🏻‍❤️‍💋‍👨🏿, com 35 — daí os 48 de hoje.
  update public.perfis
     set moldura = 'anel-duplo',
         insignias = array['coruja', 'critico', 'imortal'],
         status_emoji = '👩🏻‍❤️‍💋‍👨🏿',
         status_texto = 'lendo Berserk',
         status_expira_em = now() + interval '3 days',
         -- Com a divisa: `diario` e `favoritos` aparecem, `no-ar` está
         -- desligado. É o formato que o "Não mostrar" grava — ver
         -- `OCULTOS` em app-react/src/features/perfil/modulos.js.
         ordem_modulos = array['diario', 'favoritos', 'ocultos', 'no-ar']
   where user_id = a;

  -- ---------- 9) apagar a obra não deixa uuid órfão ----------
  -- É a FK com `on delete set null` que faz isso, e não um gatilho — ver
  -- o comentário da seção 6 do perfil-fase-2.sql.
  insert into public.obras (id, user_id, name)
    values ('44444444-4444-4444-4444-444444444444', a, 'Obra de teste')
    on conflict (id) do nothing;
  update public.perfis
     set lendo_agora = '44444444-4444-4444-4444-444444444444',
         obra_da_vez = '44444444-4444-4444-4444-444444444444'
   where user_id = a;
  delete from public.obras where id = '44444444-4444-4444-4444-444444444444';
  if exists (select 1 from public.perfis
              where user_id = a and (lendo_agora is not null or obra_da_vez is not null)) then
    raise exception 'apagar a obra deixou o uuid órfão em `perfis`';
  end if;

  -- ---------- 10) a conta B não personaliza o perfil de A ----------
  -- A mesma prova da seção 6, agora sobre as colunas da Fase 2: elas
  -- entram sob a MESMA política de update, e é isso que se confere —
  -- que ninguém criou exceção para as colunas novas.
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);

  update public.perfis
     set moldura = 'chama', insignias = array['coruja'], status_emoji = '😈',
         status_expira_em = now() + interval '1 day'
   where user_id = a;
  if found then
    raise exception 'a conta B personalizou o perfil de A';
  end if;

  update public.perfis set moldura = 'brilho' where user_id = b;
  if not found then
    raise exception 'a conta B não conseguiu escolher a moldura do PRÓPRIO perfil';
  end if;

  reset role;

  -- ---------- 11) as estatísticas respeitam o mesmo portão ----------
  -- `leituras` é histórico privado: duas políticas, as duas exigindo
  -- `auth.uid() = user_id`. A `estatisticas_publicas` devolve NÚMEROS
  -- tirados dela, e quem autoriza é a `pode_ver_estante` — a mesma da
  -- estante e das coleções. Esta prova é de que ela não ganhou regra
  -- própria pelo caminho.
  insert into public.obras (id, user_id, name, tipo)
    values ('55555555-5555-5555-5555-555555555555', a, 'Obra da prova', 'manga')
    on conflict (id) do nothing;
  insert into public.leituras (user_id, obra_id, delta, created_at)
    values (a, '55555555-5555-5555-5555-555555555555', 7, now());

  update public.perfis set estante_visivel = 'publico' where user_id = a;

  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);

  if (select total_capitulos from public.estatisticas_publicas(a, 'UTC')) = 0 then
    raise exception 'estante pública e a conta B não viu estatística nenhuma';
  end if;

  reset role;
  update public.perfis set estante_visivel = 'privado' where user_id = a;
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', b::text, true);

  if (select total_capitulos from public.estatisticas_publicas(a, 'UTC')) <> 0 then
    raise exception 'estante privada e a conta B viu a estatística de A';
  end if;

  reset role;

  -- ---------- 12) o fuso muda o DIA, e é por isso que ele é argumento
  -- Uma leitura à 01h UTC é do dia anterior em São Paulo. Sem o fuso, a
  -- conta do banco discordaria da do app (`diaLocal()` usa o relógio do
  -- navegador) para todo mundo que lê à noite no Brasil.
  update public.perfis set estante_visivel = 'publico' where user_id = a;
  insert into public.leituras (user_id, obra_id, delta, created_at)
    values (a, '55555555-5555-5555-5555-555555555555', 40, '2026-03-10T01:00:00Z');

  if (select maior_maratona_dia from public.estatisticas_publicas(a, 'UTC'))
     = (select maior_maratona_dia from public.estatisticas_publicas(a, 'America/Sao_Paulo')) then
    raise exception 'o fuso não mudou o dia da maratona — o argumento virou enfeite';
  end if;

  -- ---------- 13) a conta do banco e a do app dão o mesmo ----------
  -- A `estatisticas_publicas` responde para quem visita; o
  -- `app-react/src/lib/maratona.js` responde para o dono enquanto a
  -- função não existe (ou enquanto a resposta não chega). São duas
  -- contas da mesma coisa, e duas contas da mesma coisa divergem na
  -- primeira distração.
  --
  -- Esta fixture é a MESMA do `lib/maratona.test.js`, com os mesmos
  -- números esperados. Ela existe para pegar o desempate, que é a regra
  -- fácil de escrever diferente: 04/01 e 05/01 somam 12 os dois, e o
  -- `order by total desc, dia desc` manda ficar com o mais RECENTE.
  --
  -- O que o app testa e aqui não dá para testar: dia que soma zero ou
  -- menos. A `leituras_delta_check` recusa o insert, então o `having` do
  -- SQL só alcança dado que já estava lá antes da constraint.
  delete from public.leituras where user_id = a;
  insert into public.leituras (user_id, obra_id, delta, created_at) values
    (a, '55555555-5555-5555-5555-555555555555',  5, '2026-01-04T12:00:00Z'),
    (a, '55555555-5555-5555-5555-555555555555',  7, '2026-01-04T18:00:00Z'),
    (a, '55555555-5555-5555-5555-555555555555', 12, '2026-01-05T12:00:00Z'),
    (a, '55555555-5555-5555-5555-555555555555',  3, '2026-01-06T12:00:00Z');

  if (select maior_maratona from public.estatisticas_publicas(a, 'UTC')) <> 12 then
    raise exception 'a maior maratona do banco não deu 12';
  end if;
  if (select maior_maratona_dia from public.estatisticas_publicas(a, 'UTC')) <> '2026-01-05' then
    raise exception 'o desempate da maratona não ficou com o dia mais recente';
  end if;

  -- ---------- 14) os quatro totais do nível batem com os do app ----------
  -- Mesma ideia do bloco 13, e o mesmo perigo: a `estatisticas_publicas`
  -- responde para quem visita e o `app-react/src/lib/nivel.js`
  -- (`totaisPorUnidade`) responde para o dono enquanto a função não
  -- chega. Duas contas da mesma coisa divergem na primeira distração.
  --
  -- Esta fixture é a MESMA do `nivel.test.js`, com os mesmos totais
  -- esperados. O que ela existe para pegar é o AGRUPAMENTO, que é a
  -- regra fácil de escrever diferente: `anime`, `serie` e `dorama` caem
  -- juntos em episódios, mas `filme` NÃO — ele conta em minuto, e
  -- somá-lo ali faria um filme de 120 minutos valer 120 episódios.
  --
  -- E `livro` tem balde próprio, que é a razão desta migração existir:
  -- enquanto ele somava com mangá, uma página valia um capítulo.
  delete from public.leituras where user_id = a;
  delete from public.obras   where user_id = a;
  insert into public.obras (id, user_id, name, tipo, chapter) values
    ('aa000001-0000-0000-0000-000000000001', a, 'de mangá',  'manga',  1),
    ('aa000002-0000-0000-0000-000000000002', a, 'de livro',  'livro',  1),
    ('aa000003-0000-0000-0000-000000000003', a, 'de anime',  'anime',  1),
    ('aa000004-0000-0000-0000-000000000004', a, 'de série',  'serie',  1),
    ('aa000005-0000-0000-0000-000000000005', a, 'de dorama', 'dorama', 1),
    ('aa000006-0000-0000-0000-000000000006', a, 'de filme',  'filme',  1);
  insert into public.leituras (user_id, obra_id, delta, created_at) values
    (a, 'aa000001-0000-0000-0000-000000000001',  12, '2026-02-01T12:00:00Z'),
    -- dois lançamentos na mesma obra somam, e não contam como dois
    (a, 'aa000001-0000-0000-0000-000000000001',   8, '2026-02-01T13:00:00Z'),
    (a, 'aa000002-0000-0000-0000-000000000002', 150, '2026-02-02T12:00:00Z'),
    (a, 'aa000003-0000-0000-0000-000000000003',  12, '2026-02-03T12:00:00Z'),
    (a, 'aa000004-0000-0000-0000-000000000004',  10, '2026-02-04T12:00:00Z'),
    (a, 'aa000005-0000-0000-0000-000000000005',   6, '2026-02-05T12:00:00Z'),
    (a, 'aa000006-0000-0000-0000-000000000006', 120, '2026-02-06T12:00:00Z');

  if (select total_capitulos from public.estatisticas_publicas(a, 'UTC')) <> 20 then
    raise exception 'total_capitulos não deu 20 — mangá está somando com outra mídia';
  end if;
  if (select total_episodios from public.estatisticas_publicas(a, 'UTC')) <> 28 then
    raise exception 'total_episodios não deu 28 — anime, série e dorama têm de cair juntos';
  end if;
  if (select total_paginas from public.estatisticas_publicas(a, 'UTC')) <> 150 then
    raise exception 'total_paginas não deu 150 — livro perdeu o balde próprio';
  end if;
  if (select total_minutos from public.estatisticas_publicas(a, 'UTC')) <> 120 then
    raise exception 'total_minutos não deu 120 — filme voltou a contar como episódio';
  end if;

  -- ---------- e a regra 3, que é a que some sem avisar ----------
  -- Leitura SEM OBRA não entra em balde nenhum: o `join` com `obras` a
  -- descarta antes dos `filter`.
  --
  -- ---------- os outros dois casos da regra 3 não cabem aqui ----------
  -- "Obra de tipo desconhecido" e "tipo nulo" são impossíveis NESTE
  -- banco: `obras.tipo` é `not null` e tem CHECK com as seis mídias. Um
  -- insert desses é recusado pela tabela, não pela função — tentar
  -- provar aqui só derruba a prova.
  --
  -- Eles continuam testados no `nivel.test.js`, e não por preciosismo: o
  -- JS recebe linha vinda da rede, e o dia em que o CHECK for ampliado
  -- para uma sétima mídia, o app velho ainda em uso vai receber um tipo
  -- que ele não conhece. O `filter` sem `else` aqui e o
  -- `if (!balde) continue` lá são as duas metades do mesmo cinto.
  insert into public.leituras (user_id, obra_id, delta, created_at)
    values (a, null, 999, '2026-02-08T12:00:00Z');

  if (select total_capitulos + total_episodios + total_paginas + total_minutos
        from public.estatisticas_publicas(a, 'UTC')) <> 20 + 28 + 150 + 120 then
    raise exception 'leitura sem obra entrou em algum balde';
  end if;

  -- ---------- 14.1) o interruptor do nível desce na leitura pública ----------
  if not (select mostrar_nivel from public.perfis where user_id = a) then
    raise exception 'mostrar_nivel não nasceu ligado';
  end if;

  update public.perfis set mostrar_nivel = false where user_id = a;
  if (select public.aparencia_publica(s.share_id) ->> 'mostrar_nivel'
        from public.perfis_share s where s.user_id = a) <> 'false' then
    raise exception 'a aparencia_publica não está devolvendo mostrar_nivel';
  end if;
  update public.perfis set mostrar_nivel = true where user_id = a;

  -- ============================================================
  --  Depoimentos — supabase/depoimentos.sql
  -- ============================================================
  -- O fluxo inteiro, com três contas: A é o dono do perfil, B é amigo
  -- de A (e escreve), C não é amigo de ninguém. Cada bloco leva o nome
  -- da regra que prova, e um `begin/exception` por recusa esperada.
  declare
    c uuid := '33333333-3333-3333-3333-333333333333';
    dep uuid;
    v_status text;
  begin
    insert into public.perfis (user_id) values (c) on conflict (user_id) do nothing;
    -- A e B são amigos; C não é de ninguém.
    insert into public.amizades (de, para, status) values (a, b, 'aceita')
      on conflict do nothing;

    -- ---------- 15) quem não é amigo não escreve ----------
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', c::text, true);
    begin
      insert into public.depoimentos (autor_id, dono_id, texto) values (c, a, 'oi');
      raise exception 'a conta C, que não é amiga de A, escreveu no perfil de A';
    exception when insufficient_privilege then null;
    end;

    -- ---------- 16) ninguém escreve em nome de outro ----------
    perform set_config('request.jwt.claim.sub', b::text, true);
    begin
      insert into public.depoimentos (autor_id, dono_id, texto) values (c, a, 'oi');
      raise exception 'a conta B escreveu um depoimento como se fosse C';
    exception when insufficient_privilege then null;
    end;

    -- ---------- 17) o amigo escreve, e o status é forçado ----------
    -- Mandar `aprovado` na inserção não dá erro: vira `pendente`. É a
    -- garantia de que nenhum valor mandado pelo cliente pula o dono.
    insert into public.depoimentos (autor_id, dono_id, texto, status)
      values (b, a, 'Leitor de gosto duvidoso e coração enorme.', 'aprovado')
      returning id into dep;
    if (select status from public.depoimentos where id = dep) <> 'pendente' then
      raise exception 'o depoimento nasceu com status escolhido pelo cliente';
    end if;

    -- ---------- 18) as travas de conteúdo ----------
    begin
      update public.depoimentos set texto = repeat('x', 501) where id = dep;
      raise exception 'o banco aceitou depoimento de 501 caracteres';
    exception when check_violation then null;
    end;
    begin
      update public.depoimentos set texto = '   ' where id = dep;
      raise exception 'o banco aceitou depoimento em branco';
    exception when check_violation then null;
    end;

    -- ---------- 19) um por par: o segundo é recusado ----------
    begin
      insert into public.depoimentos (autor_id, dono_id, texto) values (b, a, 'outro');
      raise exception 'B escreveu dois depoimentos pendentes para A';
    exception when unique_violation then null;
    end;

    -- ---------- 20) o autor não aprova o próprio depoimento ----------
    begin
      update public.depoimentos set status = 'aprovado' where id = dep;
      raise exception 'o autor aprovou o próprio depoimento';
    exception when insufficient_privilege then null;
    end;

    -- ---------- 21) pendente não aparece para terceiro ----------
    perform set_config('request.jwt.claim.sub', c::text, true);
    if exists (select 1 from public.depoimentos where id = dep) then
      raise exception 'a conta C leu um depoimento pendente';
    end if;

    -- ---------- 22) o dono aprova, e só mexe no status ----------
    perform set_config('request.jwt.claim.sub', a::text, true);
    begin
      update public.depoimentos set texto = 'reescrito pelo dono' where id = dep;
      raise exception 'o dono editou o texto que outra pessoa escreveu';
    exception when insufficient_privilege then null;
    end;
    update public.depoimentos set status = 'aprovado' where id = dep;
    if not found then
      raise exception 'o dono não conseguiu aprovar';
    end if;

    -- ---------- 23) aprovado aparece para quem vê o perfil ----------
    -- Com A em `amigos`, C (que não é amigo nem segue) não vê. Com A em
    -- `publico`, passa a ver. O valor é escrito, e não assumido: o
    -- padrão da coluna já mudou duas vezes neste projeto (ver o
    -- `VISIBILIDADE_PADRAO` em lib/relacao.js).
    reset role;
    update public.perfis set visibilidade = 'amigos' where user_id = a;
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', c::text, true);
    if exists (select 1 from public.depoimentos where id = dep) then
      raise exception 'C leu o depoimento aprovado num perfil que não pode ver';
    end if;
    reset role;
    update public.perfis set visibilidade = 'publico' where user_id = a;
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', c::text, true);
    if not exists (select 1 from public.depoimentos where id = dep) then
      raise exception 'C não leu o depoimento aprovado num perfil público';
    end if;
    -- e C não escreve nele nem o apaga
    update public.depoimentos set status = 'recusado' where id = dep;
    if found then
      raise exception 'a conta C mudou o status de um depoimento alheio';
    end if;
    delete from public.depoimentos where id = dep;
    if found then
      raise exception 'a conta C apagou um depoimento alheio';
    end if;

    -- ---------- 24) editar volta a pendente ----------
    perform set_config('request.jwt.claim.sub', b::text, true);
    update public.depoimentos set texto = 'Leitor de gosto duvidoso e coração gigante.'
     where id = dep;
    if (select status from public.depoimentos where id = dep) <> 'pendente' then
      raise exception 'o texto mudou e o "sim" do dono continuou valendo';
    end if;

    -- ---------- 25) desfazer a amizade esconde ----------
    perform set_config('request.jwt.claim.sub', a::text, true);
    update public.depoimentos set status = 'aprovado' where id = dep;
    delete from public.amizades where de = a and para = b;
    select status into v_status from public.depoimentos where id = dep;
    if v_status <> 'oculto' then
      raise exception 'a amizade acabou e o depoimento continuou "%"', v_status;
    end if;
    -- e o dono não reaprova sem a amizade
    begin
      update public.depoimentos set status = 'aprovado' where id = dep;
      raise exception 'o dono reaprovou um depoimento de quem já não é amigo';
    exception when insufficient_privilege then null;
    end;
    -- nem o autor reescreve
    perform set_config('request.jwt.claim.sub', b::text, true);
    begin
      update public.depoimentos set texto = 'de novo' where id = dep;
      raise exception 'o autor reescreveu um depoimento de quem já não é amigo';
    exception when insufficient_privilege then null;
    end;

    -- ---------- 26) bloquear também esconde, pelo outro gatilho ----------
    reset role;
    delete from public.depoimentos where id = dep;
    insert into public.amizades (de, para, status) values (a, b, 'aceita');
    set local role authenticated;
    perform set_config('request.jwt.claim.sub', b::text, true);
    insert into public.depoimentos (autor_id, dono_id, texto) values (b, a, 'de volta')
      returning id into dep;
    perform set_config('request.jwt.claim.sub', a::text, true);
    update public.depoimentos set status = 'aprovado' where id = dep;
    perform public.bloquear(b);
    if (select status from public.depoimentos where id = dep) <> 'oculto' then
      raise exception 'A bloqueou B e o depoimento de B continuou aprovado';
    end if;

    -- ---------- 27) a denúncia conhece o tipo novo ----------
    -- B (bloqueado) não vê mais; o dono A vê o próprio, e denuncia. O
    -- alvo da denúncia é o AUTOR, que é quem responde pelo texto.
    perform public.denunciar('depoimento', dep, 'ofensivo', null);
    if (select alvo_dono_id from public.denuncias
         where tipo_alvo = 'depoimento' and alvo_id = dep) <> b then
      raise exception 'a denúncia do depoimento não apontou para o autor';
    end if;
    perform set_config('request.jwt.claim.sub', c::text, true);
    begin
      perform public.denunciar('depoimento', dep, 'spam', null);
      raise exception 'C denunciou um depoimento oculto que não pode ver';
    exception when insufficient_privilege then null;
    end;
    reset role;
  end;

end $$;

-- ============================================================
--  28–30) O status `dropado` e o ranking "Mangás/Manhwas"
--  (supabase/status-dropado.sql)
-- ============================================================
-- Contas próprias: o bloco de cima deixa A e B bloqueados um pelo
-- outro, e o ranking precisa de amizades limpas.
insert into auth.users (id) values
  ('44444444-4444-4444-4444-444444444444'),  -- quem pergunta
  ('55555555-5555-5555-5555-555555555555'),  -- Ana
  ('66666666-6666-6666-6666-666666666666'),  -- Bruno
  ('77777777-7777-7777-7777-777777777777'),  -- Carla
  ('88888888-8888-8888-8888-888888888888'),  -- Duda
  ('99999999-9999-9999-9999-999999999999'),  -- Eli
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),  -- Gil (só anime)
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'),  -- Fabi (um mangá só)
  ('ffffffff-ffff-ffff-ffff-ffffffffffff'),  -- Hugo (dois, um arquivado)
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),  -- estranho: não é amigo
  ('cccccccc-cccc-cccc-cccc-cccccccccccc'),  -- amigo com a estante em "Só eu"
  ('dddddddd-dddd-dddd-dddd-dddddddddddd')   -- amigo bloqueado
on conflict do nothing;

-- Pelo mesmo motivo do começo do arquivo: as leituras daqui têm data
-- fixa, e conta criada agora as puxaria para hoje.
update auth.users set created_at = '2020-01-01T00:00:00Z'
 where id in ('44444444-4444-4444-4444-444444444444', '55555555-5555-5555-5555-555555555555',
              '66666666-6666-6666-6666-666666666666', '77777777-7777-7777-7777-777777777777',
              '88888888-8888-8888-8888-888888888888', '99999999-9999-9999-9999-999999999999',
              'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
              'ffffffff-ffff-ffff-ffff-ffffffffffff', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
              'cccccccc-cccc-cccc-cccc-cccccccccccc', 'dddddddd-dddd-dddd-dddd-dddddddddddd');

-- As MESMAS linhas do app-react/src/lib/__fixtures__/ranking-mangas.js.
-- Geradas de lá por `linhasSql()`, e o ranking-mangas.test.js confere
-- que cada uma continua aqui: mudou a fixture, mude este bloco.
insert into public.obras (user_id, name, tipo, status, chapter, last_chapter, tags, finalizacoes) values
    ('55555555-5555-5555-5555-555555555555', 'rk-1', 'manga', 'lendo', 120, null, '{}', '[]'),
    ('55555555-5555-5555-5555-555555555555', 'rk-2', 'manga', 'finalizado', 50, 50, '{}', '["2026-01-10T12:00:00.000Z"]'),
    ('55555555-5555-5555-5555-555555555555', 'rk-3', 'anime', 'lendo', 300, null, '{}', '[]'),
    ('55555555-5555-5555-5555-555555555555', 'rk-4', 'manga', 'comecar', 0, null, '{}', '[]'),
    ('55555555-5555-5555-5555-555555555555', 'rk-5', 'manga', 'dropado', 40, null, '{}', '[]'),
    ('66666666-6666-6666-6666-666666666666', 'rk-1', 'manga', 'em_pausa', 30.5, null, '{}', '[]'),
    ('66666666-6666-6666-6666-666666666666', 'rk-2', 'manga', 'lendo', 3, 100, '{}', '["2026-01-10T12:00:00.000Z"]'),
    ('66666666-6666-6666-6666-666666666666', 'rk-3', 'manga', 'lendo', 39.5, null, '{}', '[]'),
    ('66666666-6666-6666-6666-666666666666', 'rk-4', 'manga', 'finalizado', 500, 500, '{_arquivada}', '["2026-01-10T12:00:00.000Z"]'),
    ('77777777-7777-7777-7777-777777777777', 'rk-1', 'manga', 'lendo', 0.1, null, '{}', '[]'),
    ('77777777-7777-7777-7777-777777777777', 'rk-2', 'manga', 'lendo', 0.2, null, '{}', '[]'),
    ('77777777-7777-7777-7777-777777777777', 'rk-3', 'manga', 'lendo', null, null, '{}', '[]'),
    ('77777777-7777-7777-7777-777777777777', 'rk-4', 'manga', 'em_pausa', 7, null, '{}', '["2026-01-10T12:00:00.000Z"]'),
    ('88888888-8888-8888-8888-888888888888', 'rk-1', 'manga', 'finalizado', 7.3, null, '{}', '[]'),
    ('88888888-8888-8888-8888-888888888888', 'rk-2', 'manga', 'dropado', 90, 120, '{}', '["2026-01-10T12:00:00.000Z"]'),
    ('99999999-9999-9999-9999-999999999999', 'rk-1', 'manga', 'comecar', 0, null, '{}', '[]'),
    ('99999999-9999-9999-9999-999999999999', 'rk-2', 'manga', 'comecar', 0, null, '{}', '[]'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'rk-1', 'anime', 'finalizado', 24, 24, '{}', '["2026-01-10T12:00:00.000Z"]'),
    ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'rk-1', 'manga', 'lendo', 500, null, '{}', '[]'),
    ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'rk-1', 'manga', 'lendo', 400, null, '{}', '[]'),
    ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'rk-2', 'manga', 'lendo', 1, null, '{_arquivada}', '[]'),
    ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'rk-3', 'anime', 'lendo', 10, null, '{}', '[]');

-- E três que a RLS tem de esconder, com mangá de sobra para aparecer
-- se ela falhasse.
insert into public.obras (user_id, name, tipo, status, chapter) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'rk-estranho', 'manga', 'lendo', 999),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'rk-privado',  'manga', 'lendo', 999),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'rk-bloqueado', 'manga', 'lendo', 999);

insert into public.perfis (user_id, estante_visivel)
  values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'privado');

-- Amizade aceita com todos, menos o estranho. O bloqueado continua
-- amigo de propósito: é o `ha_bloqueio` da política que tem de segurar,
-- e não o `bloquear()` desfazendo a amizade.
insert into public.amizades (de, para, status)
select '44444444-4444-4444-4444-444444444444', x::uuid, 'aceita'
  from unnest(array[
    '55555555-5555-5555-5555-555555555555', '66666666-6666-6666-6666-666666666666',
    '77777777-7777-7777-7777-777777777777', '88888888-8888-8888-8888-888888888888',
    '99999999-9999-9999-9999-999999999999', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'cccccccc-cccc-cccc-cccc-cccccccccccc', 'dddddddd-dddd-dddd-dddd-dddddddddddd',
    'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'ffffffff-ffff-ffff-ffff-ffffffffffff'
  ]) x;
insert into public.bloqueios (bloqueador, bloqueado)
  values ('44444444-4444-4444-4444-444444444444', 'dddddddd-dddd-dddd-dddd-dddddddddddd');

do $$
declare
  eu uuid := '44444444-4444-4444-4444-444444444444';
  todos uuid[] := array[
    '55555555-5555-5555-5555-555555555555', '66666666-6666-6666-6666-666666666666',
    '77777777-7777-7777-7777-777777777777', '88888888-8888-8888-8888-888888888888',
    '99999999-9999-9999-9999-999999999999', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    'dddddddd-dddd-dddd-dddd-dddddddddddd', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    'ffffffff-ffff-ffff-ffff-ffffffffffff'
  ]::uuid[];
  sobra text;
begin
  -- ---------- 28) o CHECK aceita `dropado`, e só o que existe ----------
  -- Com ou sem progresso: Dropado não exige capítulo (27/09).
  insert into public.obras (user_id, name, status, chapter) values (eu, 'rk-dropada', 'dropado', 3);
  insert into public.obras (user_id, name, status, chapter) values (eu, 'rk-dropada-no-zero', 'dropado', 0);
  begin
    insert into public.obras (user_id, name, status) values (eu, 'X', 'abandonada');
    raise exception 'o banco aceitou um status que não existe';
  exception when check_violation then null;
  end;

  -- ---------- 29) o ranking de mangás, pelos olhos de quem pergunta ----------
  -- Como `authenticated`, com a RLS valendo: é assim que o app chama.
  set local role authenticated;
  perform set_config('request.jwt.claim.sub', eu::text, true);

  -- A diferença simétrica entre o que a função devolve e o esperado
  -- (os números do ranking-mangas.test.js). Vazia = iguais. O estranho,
  -- o privado e o bloqueado estão em `todos` e NÃO podem aparecer; Gil
  -- (só anime) também não; Fabi e Hugo (um mangá só na estante) ficam
  -- abaixo do mínimo de 2.
  with devolvido as (
    select r.user_id, r.pontos, r.finalizadas, r.mangas
      from public.ranking_mangas_dos_amigos(todos) r
  ),
  esperado(user_id, pontos, finalizadas, mangas) as (values
      ('55555555-5555-5555-5555-555555555555'::uuid, 170::numeric, 1::bigint, 4::bigint),
      ('66666666-6666-6666-6666-666666666666'::uuid, 170::numeric, 0::bigint, 3::bigint),
      ('77777777-7777-7777-7777-777777777777'::uuid, 7.3::numeric, 0::bigint, 4::bigint),
      ('88888888-8888-8888-8888-888888888888'::uuid, 7.3::numeric, 1::bigint, 2::bigint),
      ('99999999-9999-9999-9999-999999999999'::uuid, 0::numeric, 0::bigint, 2::bigint)
  )
  select string_agg(format('%s → %s pts, %s fin., %s mangás', user_id, pontos, finalizadas, mangas), '; ')
    into sobra
    from ((select * from devolvido except select * from esperado)
          union all
          (select * from esperado except select * from devolvido)) d;
  if sobra is not null then
    raise exception 'o ranking de mangás divergiu do esperado: %', sobra;
  end if;

  -- ---------- 30) o recorte não passa por cima da RLS ----------
  -- Pedir SÓ os três escondidos, um por vez: nenhuma linha. `p_ids` é o
  -- recorte, nunca a permissão.
  if exists (select 1 from public.ranking_mangas_dos_amigos(
               array['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb']::uuid[])) then
    raise exception 'o ranking de mangás mostrou a estante de um estranho';
  end if;
  if exists (select 1 from public.ranking_mangas_dos_amigos(
               array['cccccccc-cccc-cccc-cccc-cccccccccccc']::uuid[])) then
    raise exception 'o ranking de mangás mostrou uma estante em "Só eu"';
  end if;
  if exists (select 1 from public.ranking_mangas_dos_amigos(
               array['dddddddd-dddd-dddd-dddd-dddddddddddd']::uuid[])) then
    raise exception 'o ranking de mangás mostrou a estante de quem foi bloqueado';
  end if;
  reset role;

  -- e o visitante nem chama: o EXECUTE do `anon` foi revogado
  if has_function_privilege('anon', 'public.ranking_mangas_dos_amigos(uuid[])', 'EXECUTE') then
    raise exception 'o visitante pode chamar o ranking de mangás';
  end if;
  if (select prosecdef from pg_proc
       where oid = to_regprocedure('public.ranking_mangas_dos_amigos(uuid[])')) then
    raise exception 'o ranking de mangás virou security definer — a RLS deixou de valer';
  end if;
end $$;

-- Em stdout, e não como NOTICE: é esta linha que o
-- `instalacao-limpa.test.js` procura, e NOTICE sai por stderr.
select 'todas as provas passaram' as resultado;

rollback;
