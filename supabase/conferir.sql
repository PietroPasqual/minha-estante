-- ============================================================
--  conferir.sql — o que já está no banco e o que falta
--
--  Cole no editor SQL do painel e rode. NÃO MUDA NADA: só lê o
--  catálogo de sistema do Postgres e diz, em português, o que ainda
--  precisa ser aplicado.
--
--  Serve para não rodar arquivo à toa nem ficar na dúvida se aquele
--  SQL de semanas atrás chegou a ser executado.
--
--  ---------- por que é UM comando só, e não vários ----------
--  O editor do painel mostra o resultado do ÚLTIMO comando. Este
--  arquivo já teve quatro `select` no fim, e o dono rodou e recebeu de
--  volta só o quarto — a nota de rodapé, que é a linha menos útil de
--  todas. O relatório inteiro estava ali, atrás de uma aba que ele não
--  tinha por que procurar.
--
--  Então é tudo um `select` só. Seja qual for o painel, seja qual for a
--  aba que ele abrir, o que aparece é a resposta.
-- ============================================================

with itens as (

  select
    'obras.volumes (mapa de volumes)'          as item,
    'supabase/volumes.sql'                     as arquivo,
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'volumes')    as pronto

  union all select
    'tabela erros (erros de produção)',
    'supabase/erros.sql',
    to_regclass('public.erros') is not null

  union all select
    'erros: política de INSERT',
    'supabase/erros.sql',
    exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'erros' and cmd = 'INSERT')

  union all select
    'status "Em pausa" aceito em obras.status',
    'supabase/status-em-pausa.sql',
    coalesce((select position('em_pausa' in pg_get_constraintdef(oid)) > 0
                from pg_constraint
               where conrelid = 'public.obras'::regclass
                 and conname = 'obras_status_check'), false)

  union all select
    'status "Dropado" aceito em obras.status',
    'supabase/status-dropado.sql',
    coalesce((select position('dropado' in pg_get_constraintdef(oid)) > 0
                from pg_constraint
               where conrelid = 'public.obras'::regclass
                 and conname = 'obras_status_check'), false)

  union all select
    'ranking "Mangás/Manhwas" somado no banco',
    'supabase/status-dropado.sql',
    to_regprocedure('public.ranking_mangas_dos_amigos(uuid[])') is not null

  union all select
    'tabela midias (catálogo canônico)',
    'supabase/midias.sql',
    to_regclass('public.midias') is not null

  union all select
    'obras.midia_id (vínculo com o catálogo)',
    'supabase/midias.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'midia_id')

  union all select
    'função vincular_midia (porta de escrita)',
    'supabase/midias.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'vincular_midia')

  union all select
    'midias: índices únicos por fonte externa',
    'supabase/midias.sql',
    (select count(*) from pg_indexes
      where schemaname = 'public' and tablename = 'midias'
        and indexname like '%_unico') >= 4

  union all select
    'catálogo aceita as chaves tmdb/imdb',
    'supabase/midias-tmdb.sql',
    coalesce((select position('tmdb' in pg_get_functiondef(p.oid)) > 0
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'vincular_midia'
               limit 1), false)

  union all select
    'estante_publica() sem vazar `notes`',
    'supabase/rodar-tudo.sql',
    coalesce((select position('notes' in pg_get_functiondef(p.oid)) = 0
                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'public' and p.proname = 'estante_publica'
               limit 1), false)

  -- ============================================================
  --  os que este arquivo não conhecia
  -- ============================================================
  --  A lista acima parou de crescer junto com a pasta: doze `.sql`
  --  entraram depois e nenhum chegou aqui. O efeito é o pior possível
  --  para um arquivo cuja razão de existir é "não ficar na dúvida" —
  --  ele respondia "está tudo aplicado" olhando só um pedaço.
  --
  --  Cada bloco abaixo procura o OBJETO que o arquivo cria, não o nome
  --  do arquivo: rodar duas vezes, rodar em outra ordem ou rodar o
  --  conteúdo colado à mão dá o mesmo resultado.

  union all select
    'tabela colecoes (listas públicas)',
    'supabase/listas-publicas.sql',
    to_regclass('public.colecoes') is not null

  union all select
    'função colecao_publica (o link da lista)',
    'supabase/listas-publicas.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'colecao_publica')

  union all select
    'tabela buscas (cache da busca de capítulo)',
    'supabase/busca-cache.sql',
    to_regclass('public.buscas') is not null

  union all select
    'função busca_em_cache (não repete na API)',
    'supabase/busca-cache.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'busca_em_cache')

  union all select
    'função notas_da_comunidade',
    'supabase/notas-comunidade.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'notas_da_comunidade')

  union all select
    'tabela seguidores',
    'supabase/seguidores.sql',
    to_regclass('public.seguidores') is not null

  -- Três perguntas e não uma: a tabela pode existir sem a função (e aí
  -- ninguém consegue denunciar, porque não há política de INSERT), e a
  -- função pode existir aberta ao visitante. Um item só, respondendo
  -- "existe?", diria ✅ nos dois casos.
  union all select
    'tabela denuncias',
    'supabase/denuncias.sql',
    to_regclass('public.denuncias') is not null

  union all select
    'função denunciar (a única porta de escrita)',
    'supabase/denuncias.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'denunciar')

  union all select
    'denúncias fechadas ao visitante',
    'supabase/denuncias.sql',
    coalesce((
      select bool_and(not has_function_privilege('anon', p.oid, 'EXECUTE'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('denunciar', 'cancelar_denuncia')
    ), false)
    and not coalesce(has_table_privilege('anon', 'public.denuncias', 'SELECT'), false)

  union all select
    'tabela comentarios',
    'supabase/comentarios.sql',
    to_regclass('public.comentarios') is not null

  union all select
    'obras.resenha (a resenha e o aviso de spoiler)',
    'supabase/resenhas.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'resenha')

  union all select
    'obras.finalizacoes (quantas vezes terminou)',
    'supabase/finalizacoes.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'obras'
               and column_name = 'finalizacoes')

  union all select
    'perfis.titulo',
    'supabase/titulo-perfil.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'perfis'
               and column_name = 'titulo')

  -- Aqui o que se confere é o VALOR PADRÃO, e não a existência da
  -- coluna: quem cria `visibilidade` é o seguidores.sql, e este arquivo
  -- só troca o padrão de 'amigos' para 'publico'.
  union all select
    'perfis.visibilidade nasce pública',
    'supabase/visibilidade-publica-padrao.sql',
    coalesce((select column_default like '%publico%'
                from information_schema.columns
               where table_schema = 'public' and table_name = 'perfis'
                 and column_name = 'visibilidade'), false)

  -- ---------- o token do link, em duas partes ----------
  -- `perfis.share_id` é a chave da estante pública, e a política
  -- "perfil publico e publico" entrega a linha inteira de qualquer
  -- perfil público para QUALQUER pessoa logada — token incluso. Como
  -- `visibilidade` nasce 'publico', isso vale para todo mundo.
  --
  -- A parte 1 é aditiva e não fecha nada sozinha; quem fecha é a 2, e
  -- ela só pode rodar com o app novo no ar. Por isso são duas linhas
  -- aqui: dá para estar no meio do caminho, e é bom o relatório dizer
  -- em qual metade você está.
  union all select
    'token do link em tabela própria (parte 1, aditiva)',
    'supabase/share-em-tabela-propria.sql',
    to_regclass('public.perfis_share') is not null

  union all select
    'token do link FORA do perfil (parte 2 — só ela fecha o vazamento)',
    'supabase/share-remover-do-perfis.sql',
    not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'perfis'
                   and column_name = 'share_id')

  -- ---------- este é conserto de FURO, e não melhoria ----------
  -- Com a política antiga ("dono adiciona membros"), qualquer pessoa
  -- criava um grupo, punha VOCÊ nele sem pedir nada, e passava a ler a
  -- sua estante inteira pela política "colegas de grupo veem obras" —
  -- `notes` incluso, que é a anotação privada. Reproduzido num
  -- PostgreSQL 16 com as políticas exatas de produção.
  --
  -- Enquanto esta linha estiver ❌, o furo está aberto no seu banco.
  union all select
    'grupo: só entra amigo do dono (FURO enquanto faltar)',
    'supabase/grupo-so-com-amigos.sql',
    exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'grupo_membros'
               and policyname = 'dono adiciona amigos, ou voce entra')
       and not exists (select 1 from pg_policies
             where schemaname = 'public' and tablename = 'grupo_membros'
               and policyname = 'dono adiciona membros')

  -- Este é ao contrário: o certo é a política NÃO existir. O
  -- feed-desligado.sql derrubou a leitura pública das atividades, e um
  -- `create policy` que a devolvesse por engano é o que se procura.
  union all select
    'feed continua desligado (política pública fora)',
    'supabase/feed-desligado.sql',
    not exists (select 1 from pg_policies
                 where schemaname = 'public' and tablename = 'atividades'
                   and policyname = 'atividade publica e publica')

  -- ============================================================
  --  os DEZOITO que ficaram de fora da segunda vez
  -- ============================================================
  --  Este arquivo já documentava ter ficado para trás uma vez ("doze
  --  .sql entraram depois e nenhum chegou aqui"). Aconteceu de novo:
  --  numa conferência de 20/08/2026, 18 dos 44 arquivos da pasta não
  --  eram olhados por ele — e um deles apontou algo real, o
  --  `atividade_visivel_para` aberto ao visitante.
  --
  --  Um arquivo cuja razão de existir é "não ficar na dúvida"
  --  respondendo sobre um pedaço é pior que não ter arquivo: ele dá a
  --  sensação de resposta completa.

  union all select
    'tabela atividades (a linha do tempo)',
    'supabase/atividades.sql',
    to_regclass('public.atividades') is not null

  union all select
    'tabela curtidas_atividade',
    'supabase/curtidas-atividade.sql',
    to_regclass('public.curtidas_atividade') is not null

  union all select
    'tabela metas (meta semanal)',
    'supabase/meta-semanal.sql',
    to_regclass('public.metas') is not null

  union all select
    'tabela obras_notas (anotação privada fora de obras)',
    'supabase/notas-em-tabela-propria.sql',
    to_regclass('public.obras_notas') is not null

  -- Ao contrário: o certo é a coluna NÃO existir. Enquanto ela estiver
  -- lá, a anotação privada sai junto com a obra nas políticas de amigo.
  union all select
    'obras.notes REMOVIDA (a anotação não vaza mais)',
    'supabase/notas-remover-de-obras.sql',
    not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'obras'
                   and column_name = 'notes')

  union all select
    'tabela push_inscricoes',
    'supabase/push-setup.sql',
    to_regclass('public.push_inscricoes') is not null

  union all select
    'perfis.feed_tipos (preferência do feed)',
    'supabase/feed-preferencias.sql',
    exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'perfis'
               and column_name = 'feed_tipos')

  union all select
    'função nick_disponivel',
    'supabase/nick-no-cadastro.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'nick_disponivel')

  union all select
    'função resumo_publico (prévia do link)',
    'supabase/previa-do-link.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'resumo_publico')

  union all select
    'função atividade_visivel_para (repost sem recursão)',
    'supabase/repost-fix-recursao.sql',
    exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'atividade_visivel_para')

  union all select
    'índice único do repost',
    'supabase/repost.sql',
    exists (select 1 from pg_indexes
             where schemaname = 'public' and indexname = 'atividades_repost_unico')

  union all select
    'atividades aceita o tipo "postou"',
    'supabase/postou.sql',
    coalesce((select position('postou' in pg_get_constraintdef(oid)) > 0
                from pg_constraint
               where conrelid = 'public.atividades'::regclass
                 and conname = 'atividades_tipo_check'), false)

  union all select
    'índices de desempenho (obras_user_id_idx)',
    'supabase/melhorias-banco.sql',
    exists (select 1 from pg_indexes
             where schemaname = 'public' and indexname = 'obras_user_id_idx')

  union all select
    'bucket avatars + políticas',
    'supabase/perfil-avatar-setup.sql',
    exists (select 1 from storage.buckets where id = 'avatars')

  union all select
    'bucket posts + políticas',
    'supabase/posts-storage-setup.sql',
    exists (select 1 from storage.buckets where id = 'posts')

  -- ---------- a pergunta é sobre o `anon`, e não sobre o PUBLIC ----------
  -- O Supabase concede EXECUTE direto ao papel `anon`; tirar do PUBLIC
  -- deixa o do `anon` intacto. Perguntar pelo PUBLIC é a armadilha que o
  -- próprio fechar-anon.sql existe para documentar — e ela foi pisada de
  -- novo na conferência de 20/08, com um alarme que não queria dizer
  -- nada.
  --
  -- As cinco de exceção precisam do visitante: as três de link público,
  -- o aviso de @nick no cadastro (que roda sem sessão) e a prévia do
  -- link, chamada pelo rastreador do WhatsApp.
  union all select
    'nenhuma função aberta ao visitante além das cinco públicas',
    'supabase/fechar-anon.sql',
    not exists (
      select 1 from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f'
        and p.proname not in ('estante_publica', 'colecao_publica',
                              'registrar_visita_share', 'nick_disponivel',
                              'resumo_publico')
        -- As de extensão (unaccent) ficam de fora: pertencem ao dono da
        -- extensão, um `revoke` de quem não é dono não faz nada, e elas
        -- não leem tabela nenhuma.
        and not exists (select 1 from pg_depend d
                         where d.objid = p.oid and d.deptype = 'e')
        and has_function_privilege('anon', p.oid, 'EXECUTE'))
)

-- ------------------------------------------------------------
--  o relatório, num `select` só
-- ------------------------------------------------------------
--  `ordem` existe para o que importa ficar em cima: pendência
--  primeiro, depois o que já está, e as observações no fim. Ela não
--  aparece na saída — só manda no `order by`.
select situacao, item, rode_este_arquivo from (

  -- 1) a lista principal
  select
    case when pronto then 1 else 0 end                    as ordem,
    case when pronto then '✅ já está' else '❌ FALTA' end as situacao,
    item,
    case when pronto then '—' else arquivo end            as rode_este_arquivo
  from itens

  -- 2) releituras.sql, que já vivia solto aqui embaixo
  union all select
    case when existe then 1 else 0 end,
    case when existe then '✅ já está' else '❌ FALTA' end,
    'obras.releituras (quantas vezes releu)',
    case when existe then '—' else 'supabase/releituras.sql' end
  from (select exists (
          select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'obras'
             and column_name = 'releituras') as existe) r

  -- 3) o opcional, com o número que decide a hora
  --
  -- Não entra como "❌ FALTA" de propósito: o índice do
  -- chat-em-escala.sql só serve depois que o `listarMensagens` passar a
  -- filtrar por `conversa` em vez do OU. Antes disso ele é índice sem
  -- uso mais custo de escrita em toda mensagem nova.
  --
  -- Em vez de mandar rodar, mostra a MAIOR CONVERSA de hoje ao lado da
  -- régua — assim a decisão sai de um número, e não de um palpite.
  union all select
    2,
    case when aplicado then '✅ já está'
         else '⏸ ainda não — e está certo assim' end,
    'chat-em-escala: maior conversa hoje tem ' || maior || ' mensagens (de '
      || total || ' no total)',
    case when aplicado then '—'
         else 'rode o supabase/chat-em-escala.sql quando passar de alguns milhares' end
  from (
    select
      exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'mensagens'
                 and column_name = 'conversa')                as aplicado,
      (select count(*) from public.mensagens)                 as total,
      (select coalesce(max(c), 0) from (
         select count(*) as c from public.mensagens
          group by least(de, para), greatest(de, para)) t)     as maior
  ) c

  -- 4) e o que não tem estado para conferir
  --
  -- `limpar-capas-mangadex.sql` e `limpar-storage.sql` são faxina: um
  -- `update`/`delete` que roda, resolve e não muda esquema. Rodar de
  -- novo é sempre seguro; não rodar nunca não quebra nada.
  --
  -- `auditoria.sql` e `crescimento.sql` são leitura pura, pelo mesmo
  -- motivo. E o `sondar-rls.mjs` não é SQL: roda no terminal, com duas
  -- contas, e tenta ENTRAR em vez de ler o catálogo.
  union all select
    3,
    'ℹ️ nada a fazer',
    'faxina (limpar-*) e leitura (auditoria, crescimento) não deixam estado',
    'o sondar-rls.mjs não é SQL: roda no terminal, ver o cabeçalho dele'

) relatorio
order by ordem, item;
