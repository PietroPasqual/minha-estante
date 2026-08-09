-- ---------- Título da conta ----------
-- O selo ao lado do nome, no alto da estante, era a palavra "Leitor"
-- escrita no código. Agora ele é escolhido entre as conquistas já
-- desbloqueadas, e a escolha precisa de um lugar para morar.
--
-- Uma coluna só, aceitando nulo. NULO É O PADRÃO: significa "Leitor".
-- Guardar a palavra faria o valor depender de ela continuar escrita
-- igual no código do app.
--
-- O app aguenta rodar ANTES desta migração: ele reconhece o 42703
-- (coluna desconhecida) e avisa que falta rodar este arquivo, em vez de
-- dizer "erro ao salvar" e mandar você procurar defeito onde não há.

alter table public.perfis
  add column if not exists titulo text;

-- ---------- por que um limite de tamanho ----------
-- O app só oferece nomes de conquista, que são curtos. Mas a coluna é
-- gravável por quem tem a sessão, e nada impede um cliente escrevendo
-- direto na API mandar um texto de 10 MB — que depois apareceria no
-- cabeçalho de quem visse o perfil. O limite fecha isso no banco, que é
-- onde limite de verdade mora.
alter table public.perfis
  drop constraint if exists perfis_titulo_tamanho;

alter table public.perfis
  add constraint perfis_titulo_tamanho
  check (titulo is null or char_length(titulo) <= 40);

-- ---------- e as políticas? ----------
-- Nenhuma mudança necessária. A tabela `perfis` já tem RLS com update
-- restrito a `auth.uid() = user_id`, e uma coluna nova entra sob a
-- mesma política — ninguém edita o título de outra pessoa.
--
-- Confira você mesmo, se quiser:
--   select policyname, cmd, qual
--     from pg_policies
--    where schemaname = 'public' and tablename = 'perfis';
