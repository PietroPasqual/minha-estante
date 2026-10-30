-- ============================================================
--  Grupos como clube de leitura — a obra do grupo
--
--  PARA REVISAR E RODAR no editor SQL do painel. Só acrescenta duas
--  colunas opcionais; grupo sem obra continua sendo o grupo de sempre.
--
--  ---------- o que muda ----------
--  O grupo era só uma sala de chat com nome e emoji. Com uma OBRA DO
--  GRUPO fixada, o topo da conversa mostra em que capítulo cada membro
--  está nela, e a mensagem que começa com "[cap. 45]" fica coberta para
--  quem ainda não chegou lá — o que tornou os clubes de leitura
--  populares é exatamente poder conversar sem estragar a leitura alheia.
--
--  ---------- por que nome e tipo, e não o id de uma obra ----------
--  `obras` é a cópia de CADA pessoa: o id da obra do dono não existe na
--  estante dos outros membros. O que é comum aos membros é a OBRA no
--  mundo — e o app já sabe casar duas cópias pelo nome e pelo tipo (a
--  mesma régua da trilha e da estante do amigo, lib/vinculoCatalogo.js).
--
--  ---------- quem pode escolher ----------
--  O dono, pela política que já existe: "dono edita o grupo" (UPDATE
--  com `dono = auth.uid()`). Nenhuma política nova.
--
--  ---------- e de onde vem o progresso dos membros ----------
--  Da política de `obras` que já deixa membros de um mesmo grupo verem
--  as obras uns dos outros (respeitando estante 'privado' e bloqueio).
--  Também nada novo: quem fechou a estante continua fora da barra.
-- ============================================================

alter table public.grupos
  add column if not exists obra_nome text,
  add column if not exists obra_tipo text;

-- Teto de tamanho, pelo mesmo motivo de todo texto livre do esquema:
-- sem ele a coluna aceita um livro inteiro.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'grupos_obra_nome_tamanho') then
    alter table public.grupos
      add constraint grupos_obra_nome_tamanho check (obra_nome is null or char_length(obra_nome) <= 300);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'grupos_obra_tipo_valido') then
    alter table public.grupos
      add constraint grupos_obra_tipo_valido
      check (obra_tipo is null or obra_tipo in ('manga', 'serie', 'dorama', 'anime', 'filme', 'livro'));
  end if;
end $$;

-- ---------- conferência ----------
-- Deve listar as duas colunas.
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public' and table_name = 'grupos' and column_name like 'obra_%';
