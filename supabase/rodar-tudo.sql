-- ============================================================
--  TUDO NUM ARQUIVO SÓ — cole no editor SQL do Supabase e rode
--
--  Junta as correções de segurança (correcoes-seguranca.sql) com os
--  índices e a integridade que faltavam (melhorias-banco.sql). Os dois
--  arquivos originais continuam no repositório, comentados em detalhe;
--  este aqui é o atalho para executar.
--
--  Pode rodar mais de uma vez sem medo: tudo é "if not exists",
--  "or replace" ou "drop antes de criar".
--
--  Os índices são criados SEM concurrently, de propósito: assim o
--  script inteiro cabe numa transação só. O preço é um bloqueio de
--  escrita na tabela enquanto o índice é construído — com o tamanho
--  atual do banco, isso é questão de milissegundos, e leitura não
--  bloqueia em momento nenhum. Se um dia as tabelas crescerem muito,
--  volte a usar o melhorias-banco.sql, que roda concorrente.
--
--  O último comando é um relatório: quando terminar, a tela mostra uma
--  tabela dizendo, item por item, o que ficou de pé. Confira por ali.
-- ============================================================


-- ============================================================
--  PARTE 1 — Segurança
-- ============================================================

-- ------------------------------------------------------------
-- 1.1) Qualquer pessoa entra num grupo cujo id ela conheça
--                                                   (o mais sério)
--
-- A política de INSERT em grupo_membros permite "(dono do grupo) OR
-- (user_id = auth.uid())". O segundo ramo tinha a intenção de aceitar
-- convite, mas não existe convite no esquema — então o que ele diz, na
-- prática, é que qualquer pessoa autenticada se adiciona a qualquer
-- grupo, bastando ter o id.
--
-- E entrar num grupo não é pouco: "colegas de grupo veem obras" abre a
-- estante INTEIRA de cada membro, inclusive o campo `notes`, que é
-- anotação privada. E o histórico do chat do grupo junto.
--
-- O app não perde nada: quem cria o grupo escolhe os membros na hora
-- (criarGrupo, em socialService.js), e sair do grupo é DELETE, que tem
-- política própria e não muda aqui.

drop policy if exists "dono adiciona membros" on grupo_membros;

create policy "dono adiciona membros" on grupo_membros for insert
  with check (
    exists (select 1 from grupos g
            where g.id = grupo_membros.grupo_id and g.dono = auth.uid())
  );


-- ------------------------------------------------------------
-- 1.2) A estante pública entrega as anotações privadas
--
-- estante_publica() devolve `notes` entre as colunas. A tela não
-- desenha isso, mas o dado viaja para qualquer pessoa com o link — que
-- nem precisa ter conta. Anotação é onde se escreve coisa pessoal.
--
-- Esta versão é idêntica à de produção, sem `notes`.
--
-- Precisa de DROP antes: tirar uma coluna muda o tipo de retorno da
-- função, e "create or replace" não faz isso — recusa com "cannot
-- change return type of existing function". Por isso o drop e, depois
-- de recriar, os grants de volta, que o drop leva junto.
--
-- ---------- este corpo tinha ficado para trás ----------
-- Ele lia `perfis.share_id`, e o token mudou de casa para a
-- `perfis_share` (share-em-tabela-propria.sql) — a coluna não existe
-- mais. Como o passo é "drop e cria", rodar este arquivo de novo
-- derrubava a função que funciona e falhava ao recriá-la: o cabeçalho
-- promete "pode rodar mais de uma vez sem medo", e não podia. Quem
-- achou foi o teste de instalação limpa.
--
-- A coluna `tipo` entra pelo mesmo motivo: produção já a devolve.

drop function if exists public.estante_publica(uuid);

create function public.estante_publica(share uuid)
returns table (
  id uuid, name text, link text, chapter numeric, status text,
  favorite boolean, rating numeric, cover_url text, tags text[],
  last_chapter numeric, first_chapter numeric, serie text,
  updated_at timestamptz, dono text, tipo text
)
language sql stable security definer set search_path to 'public'
as $function$
  select
    o.id, o.name, o.link, o.chapter, o.status, o.favorite,
    o.rating, o.cover_url, o.tags, o.last_chapter, o.first_chapter,
    o.serie, o.updated_at,
    coalesce(u.raw_user_meta_data ->> 'display_name', 'Leitor') as dono,
    o.tipo
  from public.perfis_share s
  join public.obras o on o.user_id = s.user_id
  join auth.users u on u.id = s.user_id
  where s.share_id = share and s.share_enabled = true
$function$;

-- o link público é aberto por quem nem tem conta: sem isto, o `anon`
-- perde o direito de chamar a função e a estante compartilhada quebra
grant execute on function public.estante_publica(uuid) to anon, authenticated;


-- ------------------------------------------------------------
-- 1.3) Função esquecida que diz se um e-mail tem conta
--
-- buscar_usuario(email) roda como SECURITY DEFINER, consulta
-- auth.users e devolve o user_id de quem tem aquele e-mail. Exposta
-- por RPC, vira um verificador de e-mails: dá para testar uma lista
-- inteira e descobrir quem usa o site.
--
-- É sobra do app antigo, que convidava por e-mail. Hoje o convite é
-- por @nick, e nada no código chama esta função.

drop function if exists public.buscar_usuario(text);


-- ------------------------------------------------------------
-- 1.4) Política de exclusão duplicada no balde de capas
--
-- Duas políticas de DELETE com a mesma regra e nomes diferentes. Não é
-- falha — duas políticas permissivas iguais somam ao mesmo resultado.
-- É sujeira que confunde a próxima leitura. Apaga a que sobrou do
-- limpar-storage.sql e mantém a original.
--
-- Vai dentro de um bloco com tratamento de erro porque storage.objects
-- não pertence a você: se o Supabase recusar por permissão, o resto do
-- script segue em frente em vez de desfazer tudo.

do $$
begin
  drop policy if exists "capas: apagar da própria pasta" on storage.objects;
exception when insufficient_privilege then
  raise notice 'sem permissão para mexer em storage.objects — apague a política pelo painel (Storage > Policies)';
end $$;


-- ============================================================
--  PARTE 2 — Índices que faltam
--
--  Fora os que vieram de graça com as chaves primárias e as UNIQUE, o
--  banco tinha UM índice. Toda coluna que o app filtra e que não é
--  chave estava sem — inclusive as que toda tela usa.
--
--  E não é só a consulta do app que passa por aqui: as próprias
--  políticas RLS rodam subconsultas nestas tabelas a cada leitura
--  ("existe amizade aceita entre nós?"). Elas também estavam pagando.
-- ============================================================

-- a mais quente de todas: sua estante, a estante de um amigo, a
-- trilha, o ranking — tudo começa filtrando por user_id
create index if not exists obras_user_id_idx on public.obras (user_id);

-- o histórico do chat filtra pelos dois lados, e o realtime assina
-- "para=eq.<eu>"
create index if not exists mensagens_para_idx on public.mensagens (para, created_at);
create index if not exists mensagens_de_idx   on public.mensagens (de, created_at);

-- abrir o chat de um grupo
create index if not exists grupo_mensagens_grupo_idx
  on public.grupo_mensagens (grupo_id, created_at);

-- "de quais grupos eu participo?" — a chave primária é
-- (grupo_id, user_id): como user_id não é a primeira coluna, ela não
-- responde essa pergunta
create index if not exists grupo_membros_user_idx
  on public.grupo_membros (user_id);

-- a UNIQUE (de, para) já cobre buscas por `de`, mas não por `para` —
-- e a política de RLS pergunta pelos dois lados
create index if not exists amizades_para_idx on public.amizades (para);

-- a sequência e o mapa de calor filtram por data; o histórico de uma
-- obra filtra por obra
create index if not exists leituras_user_data_idx
  on public.leituras (user_id, created_at desc);
create index if not exists leituras_obra_idx on public.leituras (obra_id);


-- ============================================================
--  PARTE 3 — Amizade duplicada em espelho
--
--  A constraint é UNIQUE (de, para): impede o MESMO convite duas
--  vezes, mas não o invertido. Se A convida B e, antes de B aceitar, B
--  convida A, ficam duas linhas — nenhuma viola a UNIQUE, porque os
--  pares são diferentes:
--
--      (de=A, para=B, aceita)
--      (de=B, para=A, aceita)
--
--  O efeito aparece na tela: a mesma pessoa listada duas vezes em
--  Amigos, com a mesma chave de React nos dois itens.
--
--  O índice trata o par como não-ordenado: (A,B) e (B,A) viram a mesma
--  coisa. O app já mostra "Vocês já têm um convite ou amizade" quando a
--  inserção falha por duplicidade, então a mensagem certa aparece
--  sozinha.
--
--  Se JÁ existirem pares espelhados, criar o índice é impossível — e o
--  bloco abaixo trata isso em vez de derrubar o script inteiro: ele
--  desiste desta parte e o relatório final avisa. Nesse caso, rode a
--  consulta do fim do arquivo para ver quais são e apague o excedente
--  à mão (a escolha de qual linha fica é sua, não minha).
-- ============================================================

do $$
begin
  create unique index if not exists amizades_par_unico
    on public.amizades (least(de, para), greatest(de, para));
exception when unique_violation then
  raise notice 'ha amizades espelhadas no banco — indice nao criado, veja o relatorio';
end $$;


-- ============================================================
--  PARTE 4 — updated_at pelo relógio do banco
--
--  Não existe nenhum gatilho no banco. Quem preenche obras.updated_at
--  é o app, em estanteService:
--
--      .update({ ...campos, updated_at: new Date().toISOString() })
--
--  Ou seja, o valor vem do relógio do aparelho. Um celular com a data
--  errada grava uma data errada — e a ordenação padrão da estante é
--  justamente "Recentes", por updated_at. Uma obra pode encalhar no
--  topo ou sumir no fim da lista sem motivo aparente.
--
--  Com o gatilho, o banco carimba a hora dele em toda atualização e
--  ignora o que o cliente mandar. O app pode continuar mandando o
--  campo — não atrapalha, e por isso não precisa mexer no código.
-- ============================================================

create or replace function public.carimbar_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists obras_updated_at on public.obras;

create trigger obras_updated_at
  before update on public.obras
  for each row execute function public.carimbar_updated_at();


-- ============================================================
--  RELATÓRIO
--
--  A tabela abaixo é o resultado que aparece na tela. Tudo com "ok" é
--  porque foi conferido no catálogo do Postgres depois de rodar — não
--  é o script dizendo que deu certo, é o banco respondendo.
-- ============================================================

select item, situacao from (

  select 1 as n,
    'seguranca: so o dono adiciona membros ao grupo' as item,
    case when exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = 'grupo_membros'
        and cmd = 'INSERT' and with_check like '%user_id = auth.uid()%'
    ) then 'AINDA ABERTO' else 'ok' end as situacao

  union all select 2,
    'seguranca: estante publica sem o campo notes',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'estante_publica'
        and pg_get_functiondef(p.oid) like '%notes%'
    ) then 'AINDA VAZANDO' else 'ok' end

  union all select 3,
    'seguranca: buscar_usuario(email) removida',
    case when exists (
      select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'buscar_usuario'
    ) then 'AINDA EXISTE' else 'ok' end

  union all select 4,
    'limpeza: politica de capas duplicada',
    case when exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects'
        and policyname = 'capas: apagar da própria pasta'
    ) then 'apague pelo painel (Storage > Policies)' else 'ok' end

  union all select 5,
    'desempenho: indices criados',
    (select count(*) || ' de 8' from pg_indexes
     where schemaname = 'public' and indexname in (
       'obras_user_id_idx', 'mensagens_para_idx', 'mensagens_de_idx',
       'grupo_mensagens_grupo_idx', 'grupo_membros_user_idx',
       'amizades_para_idx', 'leituras_user_data_idx', 'leituras_obra_idx'))

  union all select 6,
    'integridade: amizade espelhada bloqueada',
    case when exists (
      select 1 from pg_indexes
      where schemaname = 'public' and indexname = 'amizades_par_unico'
    ) then 'ok'
    else 'NAO criado — ha ' || (
      select coalesce(count(*), 0) from (
        select 1 from public.amizades
        group by least(de, para), greatest(de, para) having count(*) > 1
      ) d) || ' par(es) repetido(s) para limpar' end

  union all select 7,
    'integridade: updated_at carimbado pelo banco',
    case when exists (
      select 1 from pg_trigger where tgname = 'obras_updated_at' and not tgisinternal
    ) then 'ok' else 'FALHOU' end

) relatorio order by n;


-- ------------------------------------------------------------
-- Se a linha 6 do relatório disser que há pares repetidos, rode esta
-- consulta à parte para ver quais são, e apague uma linha de cada par
-- (a que estiver 'pendente', se houver; senão, a mais antiga):
--
--   select least(de, para) a, greatest(de, para) b,
--          count(*), array_agg(id), array_agg(status)
--   from amizades
--   group by 1, 2 having count(*) > 1;
--
-- Depois, para criar o índice que ficou faltando:
--
--   create unique index amizades_par_unico
--     on public.amizades (least(de, para), greatest(de, para));
-- ------------------------------------------------------------
