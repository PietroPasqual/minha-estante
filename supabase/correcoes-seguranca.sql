-- ============================================================
--  Correções apontadas na auditoria de RLS — 2026-08-01
--
--  Cada bloco é independente: dá para rodar um, conferir o app, e só
--  então rodar o próximo. Leia o comentário antes de executar; o
--  bloco 1 muda comportamento de produto, não só de segurança.
--
--  Se você quer só resolver e seguir, tudo isto já está dentro de
--  rodar-tudo.sql, junto com os índices. Este arquivo existe para ler
--  com calma e aplicar em pedaços.
-- ============================================================


-- ------------------------------------------------------------
-- 1) Qualquer pessoa pode se inscrever num grupo que conheça o id
--                                                    (o mais sério)
--
-- A política de INSERT em grupo_membros é:
--     (dono do grupo)  OR  (user_id = auth.uid())
--
-- O segundo ramo tinha a intenção de "aceitar convite", mas não existe
-- convite no esquema — então o que ele diz, na prática, é: QUALQUER
-- pessoa autenticada pode se adicionar a QUALQUER grupo, bastando ter
-- o id dele.
--
-- E entrar num grupo não é pouco: "colegas de grupo veem obras" dá
-- acesso à estante INTEIRA de cada membro (inclusive o campo `notes`,
-- que é anotação privada), e "membros leem o chat do grupo" dá acesso
-- a todo o histórico de conversa.
--
-- Não é trivial de explorar — o id é um UUID aleatório, não se
-- adivinha. Mas ele vaza fácil: um print, um link colado, qualquer
-- resposta de API que alguém guarde.
--
-- A correção fecha para "só o dono adiciona". O app continua
-- funcionando: quem cria o grupo escolhe os membros na hora (veja
-- criarGrupo em socialService.js), e sair do grupo é DELETE, que tem
-- política própria e não muda.
--
-- Se um dia existir convite de grupo, o certo é uma tabela
-- grupo_convites e um ramo que exija convite pendente — não este.

drop policy if exists "dono adiciona membros" on grupo_membros;

create policy "dono adiciona membros" on grupo_membros for insert
  with check (
    exists (select 1 from grupos g
            where g.id = grupo_membros.grupo_id and g.dono = auth.uid())
  );


-- ------------------------------------------------------------
-- 2) A estante pública entrega as anotações privadas
--
-- estante_publica() devolve o campo `notes` entre as colunas. A tela
-- não desenha isso — confirmado em EstantePublica.jsx — mas o dado
-- viaja para QUALQUER pessoa com o link, que nem precisa ter conta.
--
-- Anotação é o lugar onde se escreve "parei aqui porque enjoei" ou
-- coisa bem mais pessoal. Não deve sair no link público.
--
-- Esta versão é idêntica à atual, sem `notes`.
--
-- Precisa de DROP antes: tirar uma coluna muda o tipo de retorno, e
-- "create or replace" não faz isso — recusa com "cannot change return
-- type of existing function". O drop leva os grants junto, por isso
-- eles voltam logo depois.

drop function if exists public.estante_publica(uuid);

create function public.estante_publica(share uuid)
returns table (
  id uuid, name text, link text, chapter numeric, status text,
  favorite boolean, rating numeric, cover_url text, tags text[],
  last_chapter numeric, first_chapter numeric, serie text,
  updated_at timestamptz, dono text
)
language sql stable security definer set search_path to 'public'
as $function$
  select
    o.id, o.name, o.link, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.tags, o.last_chapter, o.first_chapter,
    o.serie, o.updated_at,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono
  from public.perfis p
  join public.obras o on o.user_id = p.user_id
  join auth.users u on u.id = p.user_id
  where p.share_id = share and p.share_enabled = true
$function$;

-- o link público é aberto por quem nem tem conta: sem isto, o `anon`
-- perde o direito de chamar a função e a estante compartilhada quebra
grant execute on function public.estante_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 3) Função esquecida que diz se um e-mail tem conta
--
-- buscar_usuario(email) roda como SECURITY DEFINER, consulta
-- auth.users e devolve o user_id de quem tem aquele e-mail. Como é
-- exposta por RPC, vira um verificador de e-mails: dá para testar uma
-- lista inteira e descobrir quem é usuário do site.
--
-- É sobra do app antigo, que convidava amigos por e-mail. O app de
-- hoje convida por @nick e NÃO chama esta função (conferido no
-- código). buscar_por_nick continua e é o caminho certo: exige saber
-- o apelido exato, que a própria pessoa escolheu divulgar.

drop function if exists public.buscar_usuario(text);


-- ------------------------------------------------------------
-- 4) Política de exclusão duplicada no balde de capas
--
-- Existem duas políticas de DELETE com a mesma regra e nomes
-- diferentes: "capas: apagar da própria pasta" (criada pelo
-- limpar-storage.sql) e "usuario apaga sua capa" (a original, que já
-- existia). Não é falha — duas políticas permissivas iguais somam ao
-- mesmo resultado. É só sujeira que confunde a próxima leitura.
--
-- Apaga a que eu adicionei, mantendo a original.

drop policy if exists "capas: apagar da própria pasta" on storage.objects;


-- ============================================================
--  Conferido e NÃO mexido, para o registro:
--
--  - RLS ligada nas 11 tabelas.
--  - obras, leituras, perfis, push_inscricoes: escrita só do dono.
--  - mensagens: só quem enviou ou recebeu lê, e só se manda para
--    amizade aceita. Sem UPDATE/DELETE, ninguém reescreve o passado.
--  - visitas: escrita nenhuma pelo cliente; só as funções definer.
--    (registrar_visita aceita qualquer id, então dá para inflar o
--    contador dos outros — é enfeite, não dado sensível.)
--  - perfis: quem te convida vê seu nome antes de você aceitar. É
--    necessário para a tela de convites mostrar de quem é o convite.
-- ============================================================
