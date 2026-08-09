-- ============================================================
--  Limpar as capas do MangaDex que já foram gravadas
--
--  ---------- o que aconteceu ----------
--  O `uploads.mangadex.org` responde com um cartão escrito "You can read
--  the at MANGADEX" quando a imagem é pedida de outro domínio — e às
--  vezes nem responde, e a imagem fica em branco. A requisição dá certo,
--  então nada no app dava erro: a capa simplesmente era um aviso.
--
--  O botão "Buscar capítulo final e capa" chegava a GRAVAR essa URL em
--  `obras.cover_url`. O app já não faz mais isso (a URL nasce filtrada
--  agora), mas o que foi gravado antes continua lá — o conserto no
--  código não desfaz dado que já está no banco.
--
--  ---------- o que este arquivo faz ----------
--  Troca essas capas por NULO. Nulo é o estado de "obra sem capa", que o
--  app já sabe desenhar: aparece a inicial da obra, como em qualquer
--  obra cadastrada à mão. Ou seja, a troca é "aviso de outro site" por
--  "inicial legível" — nunca por tela quebrada.
--
--  NÃO apaga obra, não mexe em mais nenhuma coluna, e não toca em capa
--  que você mesmo tenha colado.
--
--  ---------- como rodar ----------
--  Rode a PARTE 1 sozinha primeiro. Ela só conta. Se o número for zero,
--  não há nada a fazer e você pode fechar o arquivo. Se não for, olhe a
--  lista e então rode a PARTE 2.
-- ============================================================


-- ------------------------------------------------------------
-- PARTE 1 — só olhar (não muda nada)
-- ------------------------------------------------------------
-- Quantas obras apontam para lá. ATENÇÃO: o painel roda como
-- superusuário e enxerga as obras de TODAS as contas, não só as suas —
-- por isso este número pode ser maior que o que você vê no app.
select count(*) as obras_com_capa_do_mangadex
  from public.obras
 where cover_url like '%uploads.mangadex.org%';

-- A lista, para você reconhecer. Se aparecer alguma obra cuja capa você
-- gosta e que ESTÁ aparecendo certo no card, pare aqui e me diga: quer
-- dizer que a URL funciona para você, e a regra do app está descartando
-- capa boa.
select id, name, cover_url
  from public.obras
 where cover_url like '%uploads.mangadex.org%'
 order by name;


-- ------------------------------------------------------------
-- PARTE 2 — a limpeza
-- ------------------------------------------------------------
-- ---------- ATENÇÃO: o painel IGNORA a RLS ----------
-- A primeira versão deste arquivo não filtrava por usuário, com um
-- comentário dizendo que "a RLS já resolve". Está ERRADO, e só apareceu
-- ao rodar num PostgreSQL local com linhas de dois usuários: a linha do
-- outro foi limpa junto.
--
-- O SQL Editor do Supabase roda como superusuário, e superusuário passa
-- por cima de toda política de RLS. O que protege o app não protege
-- nada aqui — aqui quem protege é o `where`.
--
-- Por isso a limpeza vem em duas versões. Use a A.

-- ---------- A) só as SUAS obras (recomendada) ----------
-- Troque o e-mail pelo da sua conta. O `auth.users` é a tabela de
-- contas do Supabase; o sub-select acha o seu id sem você precisar
-- copiá-lo de lugar nenhum.
--
-- Se o e-mail estiver errado, o sub-select devolve nada e o update não
-- altera linha alguma — falha para o lado seguro.
update public.obras
   set cover_url = null
 where cover_url like '%uploads.mangadex.org%'
   and user_id = (select id from auth.users where email = 'SEU-EMAIL-AQUI')
returning id, name;

-- ---------- B) TODAS as contas ----------
-- Só use se a intenção for essa mesmo — limpar o app inteiro, de todo
-- mundo. Está comentado de propósito: descomente conscientemente.
--
-- update public.obras
--    set cover_url = null
--  where cover_url like '%uploads.mangadex.org%'
-- returning id, name;

-- O `returning` mostra o que foi alterado. Se o número não bater com o
-- da PARTE 1, ou a PARTE 1 contou obras de outras contas (ela conta
-- todas, porque o painel enxerga tudo), ou algo mudou no meio.


-- ------------------------------------------------------------
-- PARTE 3 — conferir
-- ------------------------------------------------------------
-- ESPERADO: zero, se você rodou a versão B. Se rodou a A (a
-- recomendada), o esperado é "zero DAS SUAS" — obras de outras contas
-- continuam como estavam, que é o certo.
select count(*) as ainda_apontando_para_o_mangadex
  from public.obras
 where cover_url like '%uploads.mangadex.org%';

-- ------------------------------------------------------------
--  Depois disso, as obras afetadas aparecem com a inicial no lugar da
--  capa. Para ter capa de verdade de novo, é só abrir a obra e tocar em
--  "Buscar capítulo final e capa": agora a busca traz a do AniList, que
--  carrega em qualquer lugar.
-- ------------------------------------------------------------
