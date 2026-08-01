-- ============================================================
--  Índices e integridade — sugestões, 2026-08-01
--
--  Nada aqui é urgente nem muda comportamento visível. São coisas que
--  hoje não incomodam porque as tabelas são pequenas, e que ficam
--  caras conforme o app cresce. Rode um bloco por vez.
--
--  Todos os CREATE INDEX usam CONCURRENTLY: não travam a tabela, então
--  dá para rodar com o site no ar. Em compensação, precisam rodar FORA
--  de uma transação — no editor SQL do Supabase, execute UMA linha de
--  cada vez (selecione a linha e mande rodar).
--
--  Se isso for chato demais, use rodar-tudo.sql: são os mesmos índices
--  sem o CONCURRENTLY, num script único que roda de uma vez. Com o
--  tamanho atual das tabelas, o bloqueio dura milissegundos. Este
--  arquivo aqui passa a valer quando elas ficarem grandes.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Índices que faltam nas colunas mais consultadas
--
-- Hoje o banco só tem os índices que vieram de graça com as chaves
-- primárias e as constraints UNIQUE. Toda coluna que o app filtra e
-- que não é chave está sem índice — inclusive as que TODA tela usa.
--
-- Vale lembrar que não é só a consulta do app que passa por aqui: as
-- próprias políticas RLS rodam subconsultas nestas tabelas a cada
-- leitura ("existe amizade aceita entre nós?"), e elas também estão
-- pagando o preço.

-- obras.user_id — a mais quente de todas: carregar a sua estante,
-- abrir a estante de um amigo, montar a trilha e o ranking.
create index concurrently if not exists obras_user_id_idx on public.obras (user_id);

-- mensagens — o histórico do chat filtra pelos dois lados, e o
-- realtime assina "para=eq.<eu>".
create index concurrently if not exists mensagens_para_idx on public.mensagens (para, created_at);
create index concurrently if not exists mensagens_de_idx on public.mensagens (de, created_at);

-- grupo_mensagens.grupo_id — abrir o chat de um grupo.
create index concurrently if not exists grupo_mensagens_grupo_idx
  on public.grupo_mensagens (grupo_id, created_at);

-- grupo_membros.user_id — "de quais grupos eu participo?". A chave
-- primária é (grupo_id, user_id): como user_id não é a primeira
-- coluna, ela não serve para esta pergunta.
create index concurrently if not exists grupo_membros_user_idx
  on public.grupo_membros (user_id);

-- amizades.para — a UNIQUE (de, para) já cobre buscas por `de`, mas
-- não por `para`. E a política de RLS pergunta pelos dois lados.
create index concurrently if not exists amizades_para_idx on public.amizades (para);

-- leituras — a sequência e o mapa de calor filtram por data; o
-- histórico de uma obra filtra por obra.
create index concurrently if not exists leituras_user_data_idx
  on public.leituras (user_id, created_at desc);
create index concurrently if not exists leituras_obra_idx on public.leituras (obra_id);


-- ------------------------------------------------------------
-- 2) Amizade duplicada em espelho
--
-- A constraint é UNIQUE (de, para) — ela impede o MESMO convite duas
-- vezes, mas não o convite invertido. Se A convida B e, antes de B
-- aceitar, B convida A, ficam duas linhas:
--
--     (de=A, para=B, aceita)
--     (de=B, para=A, aceita)
--
-- Nenhuma das duas viola a UNIQUE, porque os pares são diferentes. O
-- efeito aparece na tela: a mesma pessoa listada duas vezes em
-- Amigos, com a mesma chave de React nos dois itens.
--
-- O índice abaixo trata o par como não-ordenado: (A,B) e (B,A) viram
-- a mesma coisa. O app já mostra "Vocês já têm um convite ou amizade"
-- quando a inserção falha por duplicidade, então a mensagem certa
-- aparece sozinha.
--
-- ATENÇÃO: se já existirem pares espelhados no banco, a criação do
-- índice FALHA. Confira antes e apague o excedente:
--
--   select least(de, para) a, greatest(de, para) b, count(*), array_agg(id)
--   from amizades group by 1, 2 having count(*) > 1;

create unique index concurrently if not exists amizades_par_unico
  on public.amizades (least(de, para), greatest(de, para));


-- ------------------------------------------------------------
-- 3) updated_at fica por conta do relógio de quem edita
--
-- Não existe nenhum gatilho no banco (conferido: pg_trigger devolve
-- zero linhas). Quem preenche updated_at é o app, em estanteService:
--
--     .update({ ...campos, updated_at: new Date().toISOString() })
--
-- Ou seja, o valor vem do relógio do aparelho. Um celular com a data
-- errada grava uma data errada — e a ordenação padrão da estante é
-- justamente "Recentes", por updated_at. Uma obra pode encalhar no
-- topo ou sumir no fim da lista sem motivo aparente.
--
-- Com o gatilho, o banco carimba a hora dele em toda atualização e o
-- que o cliente mandar é ignorado. O app pode continuar mandando o
-- campo — não atrapalha.

create or replace function public.carimbar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger obras_updated_at
  before update on public.obras
  for each row execute function public.carimbar_updated_at();


-- ============================================================
--  Conferido e sem nada a fazer:
--
--  - Realtime ligado em obras, mensagens e grupo_mensagens — as três
--    que o app assina. (amizades também está publicada, mas ninguém
--    escuta; não custa nada deixar.)
--  - perfis tem índice único em lower(username), que é exatamente
--    como buscar_por_nick e nick_disponivel comparam. Casa perfeito.
--  - As CHECK constraints cobrem status, tipo, pub_status, nota (0–10),
--    temporada (1–99) e tamanho de mensagem (1–500) — o mesmo que o
--    app valida na tela, agora garantido também no banco.
--  - Todas as FK apagam em cascata a partir de auth.users: excluir a
--    conta leva junto obras, mensagens, amizades e o resto. A exceção
--    é obras.compartilhada_de, que vira NULL — a obra importada fica,
--    só perde a marca de quem veio. É o comportamento certo.
-- ============================================================
