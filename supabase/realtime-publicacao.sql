-- ============================================================
--  As tabelas que o tempo real entrega
--
--  O app assina três tabelas pelo Realtime (`obras`, `mensagens`,
--  `grupo_mensagens` — ver hooks/useRealtimeObras.js, hooks/useMensagens.js
--  e services/chatService.js) e a produção publica também `amizades`.
--  O Realtime só entrega mudança de tabela que esteja na publicação
--  `supabase_realtime`.
--
--  Até aqui isso não estava em arquivo nenhum: o `esquema-atual.sql` só
--  ANOTA, em comentário, quais tabelas estão publicadas. Quem montava o
--  banco a partir do repositório ganhava um app em que o tempo real não
--  dizia nada — nem erro: o canal confirma a assinatura e simplesmente
--  nunca recebe evento. Descoberto montando o Supabase auto-hospedado
--  em 03/12/2026 (ver supabase/auto-hospedado/README.md).
--
--  Idempotente: rodar duas vezes, ou num banco que já tem as tabelas
--  publicadas (produção), não muda nada. Num Postgres sem Supabase (o da
--  instalação limpa), a publicação não existe e o arquivo não faz nada.
-- ============================================================

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'sem a publicação supabase_realtime (Postgres sem Supabase): nada a fazer';
    return;
  end if;

  foreach t in array array['amizades', 'grupo_mensagens', 'mensagens', 'obras'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;
