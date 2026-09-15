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
  ('22222222-2222-2222-2222-222222222222')
on conflict do nothing;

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
       and c.relname <> 'em_alta'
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

end $$;

-- Em stdout, e não como NOTICE: é esta linha que o
-- `instalacao-limpa.test.js` procura, e NOTICE sai por stderr.
select 'todas as provas passaram' as resultado;

rollback;
