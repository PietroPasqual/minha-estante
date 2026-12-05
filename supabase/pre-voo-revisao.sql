-- ============================================================
--  Pré-voo da revisão de segurança de 23/09/2026
--
--  NÃO MUDA NADA. Um `select` só (o editor do painel mostra apenas o
--  resultado do último comando), que lê o catálogo do Postgres e
--  responde, no banco DE VERDADE, três perguntas antes de rodar a
--  seção 1 do docs/seguranca/SECURITY-PRODUCTION-CHECKLIST.md:
--
--    1. alguma coisa aqui faria uma migração falhar ou deixar porta
--       aberta sem avisar?
--    2. em que fase o banco está (o que já rodou, o que falta)?
--    3. há dado que precise de olho humano (totais suspeitos, linhas do
--       catálogo misturadas pelo defeito do MAL/TMDB)?
--
--  ---------- o risco que só o banco real mostra ----------
--  `create or replace function f(a, b)` só substitui a função com
--  EXATAMENTE essa assinatura. Se produção tiver uma `f` com outros
--  argumentos (criada no painel, ou por um arquivo antigo), a migração
--  cria uma SEGUNDA `f` e a antiga continua lá — com o corpo e os grants
--  de antes, chamável pela API. Nenhum arquivo acusa isso; esta consulta
--  acusa ("sobrecarga").
--
--  ---------- como ler ----------
--  Uma linha por conferência. `ok = false` é o que merece atenção; a
--  coluna `o_que_fazer` diz o quê. Mande o resultado inteiro para quem
--  for revisar — não há segredo nele (nomes de função, contagens e ids
--  de obras do catálogo, que é público para quem tem conta).
--
--  A lista de funções é a da matriz do `definer-privilegio-minimo.sql`;
--  o `revisao-de-seguranca.test.js` quebra se as duas divergirem.
-- ============================================================

with
matriz(assinatura, quem) as (values
  ('public.estante_publica(uuid)',                         'visitante'),
  ('public.colecao_publica(uuid)',                         'visitante'),
  ('public.resumo_publico(uuid)',                          'visitante'),
  ('public.aparencia_publica(uuid)',                       'visitante'),
  ('public.registrar_visita_share(uuid)',                  'visitante'),
  ('public.nick_disponivel(text)',                         'visitante'),
  ('public.perfil_por_nick(text)',                         'visitante'),
  ('public.estante_por_nick(text)',                        'visitante'),
  ('public.atividade_visivel_para(uuid, uuid)',            'logado'),
  ('public.eh_membro(uuid)',                               'logado'),
  ('public.ha_bloqueio(uuid, uuid)',                       'logado'),
  ('public.pode_ver_estante(uuid)',                        'logado'),
  ('public.bloquear(uuid)',                                'logado'),
  ('public.cancelar_denuncia(uuid)',                       'logado'),
  ('public.denunciar(text, uuid, text, text)',             'logado'),
  ('public.criar_grupo(text, text, uuid[])',               'logado'),
  ('public.marcar_lida(text, uuid)',                       'logado'),
  ('public.nao_lidas()',                                   'logado'),
  ('public.estante_do_perfil(uuid)',                       'logado'),
  ('public.lista_do_perfil(uuid, text)',                   'logado'),
  ('public.listas_do_perfil(uuid)',                        'logado'),
  ('public.estatisticas_publicas(uuid, text)',             'logado'),
  ('public.em_alta_agora()',                               'logado'),
  ('public.populares_de_sempre(integer)',                  'logado'),
  ('public.ranking_semanal_dos_amigos(text)',              'logado'),
  ('public.sugestoes_de_perfil(integer)',                  'logado'),
  ('public.notas_da_comunidade(uuid[])',                   'logado'),
  ('public.buscar_por_nick(text)',                         'logado'),
  ('public.busca_em_cache(text, text, integer)',           'logado'),
  ('public.registrar_busca(text, text, uuid[])',           'logado'),
  ('public.marcar_busca(uuid)',                            'logado'),
  ('public.registrar_visita(uuid)',                        'logado'),
  ('public.preparar_consulta_catalogo(uuid, text, text, text)', 'servidor'),
  ('public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)', 'servidor'),
  ('public.registrar_total(uuid, integer, text)',          'ate_o_corte'),
  ('public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)', 'ate_o_corte'),
  ('public.pode_ver_perfil(uuid)',                         'logado'),
  ('public.depoimentos_ocultar_entre(uuid, uuid)',         'ninguem'),
  ('public.depoimentos_antes_de_inserir()',                'ninguem'),
  ('public.depoimentos_antes_de_atualizar()',              'ninguem'),
  ('public.depoimentos_ao_bloquear()',                     'ninguem'),
  ('public.depoimentos_ao_desfazer_amizade()',             'ninguem'),
  ('public.perfis_escolhas_sao_suas()',                    'ninguem'),
  ('public.recalcular_em_alta()',                          'ninguem'),
  ('public.carimbar_updated_at()',                         'ninguem')
),
-- as INVOKER que a matriz também trata (perdem o anon) — eram três; a
-- `ranking_mangas_dos_amigos` (status-dropado.sql) é a quarta
invoker(assinatura) as (values
  ('public.contagens_do_feed(uuid[])'),
  ('public.resumo_dos_amigos(uuid[])'),
  ('public.ultima_obra_de_cada(uuid[])'),
  ('public.ranking_mangas_dos_amigos(uuid[])')
),
-- Comparação pelo oid (`to_regprocedure`), e não pelo texto: o Postgres
-- escreve a assinatura sem `public.` e sem espaço depois da vírgula.
esperadas as (
  select to_regprocedure(assinatura) as oid, split_part(substring(assinatura from 8), '(', 1) as nome from matriz
  union all
  select to_regprocedure(assinatura), split_part(substring(assinatura from 8), '(', 1) from invoker
),
funcoes as (
  select p.oid, p.proname as nome, p.oid::regprocedure::text as assinatura, p.prosecdef
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
),
coluna(tabela, col) as (values
  ('midias', 'ids_externos'), ('midias', 'tipo'), ('midias', 'total'), ('midias', 'pub'),
  ('midias', 'fonte'), ('midias', 'vezes_buscada'), ('midias', 'buscada_em'),
  ('midias', 'titulo_alt'), ('midias', 'generos'), ('midias', 'capa_url'),
  ('midias', 'criado_em'), ('midias', 'atualizado_em'),
  ('buscas', 'termo'), ('buscas', 'tipo'), ('buscas', 'midias'), ('buscas', 'vezes'), ('buscas', 'em'),
  ('visitas', 'dono'), ('visitas', 'total'),
  ('perfis_share', 'share_id'), ('perfis_share', 'share_enabled'),
  ('obras', 'midia_id'), ('obras', 'tags'),
  ('bloqueios', 'bloqueador'), ('bloqueios', 'bloqueado')
),
linhas(ordem, grupo, verificacao, esperado, encontrado, ok, o_que_fazer) as (

  -- ---------- 1. o que faria uma migração falhar ou deixar porta aberta ----------
  select 10, '1. compatibilidade', 'sobrecarga: ' || f.assinatura,
         'só a assinatura da matriz', 'existe também esta', false,
         'uma migração recria a versão da matriz e ESTA fica como está, com os grants de antes. Decida: apagar (drop function) ou classificar na matriz'
    from funcoes f
   where f.nome in (select nome from esperadas)
     and f.oid not in (select oid from esperadas where oid is not null)

  union all
  select 11, '1. compatibilidade', 'definer fora da matriz: ' || f.assinatura,
         'nenhuma', 'security definer não classificada', false,
         'aparece como nao_classificada no relatório do definer-privilegio-minimo.sql; classifique-a na matriz antes de rodar'
    from funcoes f
   where f.prosecdef
     and f.nome not in (select nome from esperadas)

  union all
  select 12, '1. compatibilidade', 'coluna ' || c.tabela || '.' || c.col,
         'existe', case when i.column_name is null then 'NÃO existe' else 'existe' end,
         i.column_name is not null,
         case when i.column_name is null then 'o arquivo que a usa vai falhar — rode antes o SQL que a cria (ver conferir.sql)' else '' end
    from coluna c
    left join information_schema.columns i
      on i.table_schema = 'public' and i.table_name = c.tabela and i.column_name = c.col

  union all
  select 13, '1. compatibilidade', 'papel ' || r.papel,
         'existe', case when exists (select 1 from pg_roles where rolname = r.papel) then 'existe' else 'NÃO existe' end,
         exists (select 1 from pg_roles where rolname = r.papel), ''
    from (values ('anon'), ('authenticated'), ('service_role')) r(papel)

  union all
  -- As que o storage-sem-listagem.sql apaga pelo nome saem sozinhas
  -- (ok = true); qualquer OUTRA com leitura sem pasta continuaria
  -- deixando listar o balde depois dele.
  select 14, '1. compatibilidade', 'Storage: leitura sem restrição de pasta — ' || pol.policyname,
         'nenhuma depois do storage-sem-listagem.sql', coalesce(pol.qual, '(sem condição)'),
         pol.policyname in ('avatares: leitura pública', 'capas: leitura pública',
                            'capas visíveis para todos', 'imagens de post: leitura pública'),
         case when pol.policyname in ('avatares: leitura pública', 'capas: leitura pública',
                                      'capas visíveis para todos', 'imagens de post: leitura pública')
              then 'o storage-sem-listagem.sql apaga esta pelo nome'
              else 'o storage-sem-listagem.sql NÃO apaga esta (nome desconhecido): ela continuaria deixando LISTAR o balde. Confira e apague à mão' end
    from pg_policies pol
   where pol.schemaname = 'storage' and pol.tablename = 'objects'
     and pol.cmd in ('SELECT', 'ALL')
     and coalesce(pol.qual, '') not like '%foldername%'

  union all
  select 15, '1. compatibilidade', 'extensão pg_cron',
         'opcional (agenda as faxinas)',
         case when exists (select 1 from pg_extension where extname = 'pg_cron') then 'instalada' else 'ausente' end,
         true,
         case when exists (select 1 from pg_extension where extname = 'pg_cron') then ''
              else 'sem ela, as faxinas de interno ficam só as oportunistas — funciona igual' end

  union all
  select 16, '1. compatibilidade', 'extensão unaccent',
         'fora de public, ou ausente',
         coalesce((select 'em ' || n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace
                    where e.extname = 'unaccent'), 'ausente'),
         coalesce((select n.nspname <> 'public' from pg_extension e join pg_namespace n on n.oid = e.extnamespace
                    where e.extname = 'unaccent'), true),
         'o unaccent-fora-do-public.sql move, se nada depender dela (ele mesmo avisa o que depende)'

  -- ---------- 2. em que fase o banco está ----------
  union all
  select 20, '2. fases', 'fase 1 · limites-de-uso.sql',
         'aplicado', case when to_regprocedure('interno.consumir_limite(uuid, text, integer, interval)') is not null
                            and to_regclass('interno.marcos') is not null then 'aplicado' else 'falta' end,
         to_regprocedure('interno.consumir_limite(uuid, text, integer, interval)') is not null
           and to_regclass('interno.marcos') is not null, ''
  union all
  select 21, '2. fases', 'fase 1 · buscas-so-pela-funcao.sql',
         'aplicado',
         case when not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'buscas')
                   and not has_table_privilege('authenticated', 'public.buscas', 'SELECT') then 'aplicado' else 'falta' end,
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'buscas')
           and not has_table_privilege('authenticated', 'public.buscas', 'SELECT'), ''
  union all
  select 22, '2. fases', 'fase 1 · catalogo-com-fronteira.sql',
         'aplicado', case when to_regclass('public.midias_mal_por_classe_unico') is not null then 'aplicado' else 'falta' end,
         to_regclass('public.midias_mal_por_classe_unico') is not null, ''
  union all
  select 23, '2. fases', 'fase 1 · catalogo-verificado.sql',
         'aplicado', case when to_regprocedure('public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)') is not null
                          then 'aplicado' else 'falta' end,
         to_regprocedure('public.registrar_catalogo_verificado(uuid, text, text, jsonb, text, text[], text, text, text[], integer, text, boolean, integer, text)') is not null,
         'sem ele, a Edge Function responde 503 e toda escolha salva sem vínculo'
  union all
  select 24, '2. fases', 'fase 1 · metricas-com-limite.sql',
         'aplicado', case when to_regclass('interno.visitas_vistas') is not null then 'aplicado' else 'falta' end,
         to_regclass('interno.visitas_vistas') is not null, ''
  union all
  select 25, '2. fases', 'fase 1 · nao-lidas-sem-bloqueado.sql',
         'aplicado', case when coalesce((select pg_get_functiondef(to_regprocedure('public.nao_lidas()')) like '%ha_bloqueio%'), false)
                          then 'aplicado' else 'falta' end,
         coalesce((select pg_get_functiondef(to_regprocedure('public.nao_lidas()')) like '%ha_bloqueio%'), false), ''
  union all
  select 26, '2. fases', 'fase 1 · definer-privilegio-minimo.sql',
         'aplicado',
         case when coalesce((select pg_get_functiondef(to_regprocedure('public.atividade_visivel_para(uuid, uuid)')) like '%auth.uid()%'), false)
                   and not exists (select 1 from funcoes f join matriz m on to_regprocedure(m.assinatura) = f.oid
                                    where m.quem <> 'visitante' and has_function_privilege('anon', f.oid, 'EXECUTE'))
              then 'aplicado' else 'falta' end,
         coalesce((select pg_get_functiondef(to_regprocedure('public.atividade_visivel_para(uuid, uuid)')) like '%auth.uid()%'), false)
           and not exists (select 1 from funcoes f join matriz m on to_regprocedure(m.assinatura) = f.oid
                            where m.quem <> 'visitante' and has_function_privilege('anon', f.oid, 'EXECUTE')), ''
  union all
  select 27, '2. fases', 'fase 1 · storage-sem-listagem.sql',
         'aplicado',
         case when exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                             and policyname like '%: ler a própria pasta') then 'aplicado' else 'falta' end,
         exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                   and policyname like '%: ler a própria pasta'), ''
  union all
  select 28, '2. fases', 'fase 4 · catalogo-corte.sql',
         'só DEPOIS da Edge Function e do app novo no ar',
         case when to_regclass('interno.marcos') is null then 'falta'
              when coalesce((select has_function_privilege('authenticated', to_regprocedure('public.vincular_midia(jsonb, text, text, text[], text, text, text[], integer, text, boolean, text)'), 'EXECUTE')), false)
                then 'falta (a porta antiga continua aberta)'
              else 'aplicado' end,
         true,
         'não é defeito enquanto a fase 3 (conferir uma escolha vinculando) não passou'

  -- ---------- 3. dado que pede olho humano ----------
  union all
  select 30, '3. dados', 'linhas do catálogo', 'informativo',
         (select count(*)::text from public.midias), true, ''
  union all
  select 31, '3. dados', 'termos no cache (buscas)', 'o mesmo número antes e depois',
         (select count(*)::text from public.buscas), true,
         'nenhum arquivo apaga linha de buscas: anote e compare depois'
  union all
  select 32, '3. dados', 'totais acima de 3000',
         '0, ou conferidos na fonte',
         (select count(*)::text || coalesce(' — ' || string_agg(titulo || ' (' || total || ')', ', ' order by total desc), '')
            from (select titulo, total from public.midias where total > 3000 order by total desc limit 10) t),
         (select count(*) = 0 from public.midias where total > 3000),
         'total que ninguém confirma: corrigir à mão com a fonte aberta (a Edge Function não substitui total de obra em andamento)'
  union all
  select 33, '3. dados', 'linhas com obras de classes diferentes (defeito MAL/TMDB)',
         '0, ou decididas à mão',
         (select count(*)::text from (
            select m.id from public.midias m join public.obras o on o.midia_id = m.id
             where m.ids_externos ?| array['mal', 'tmdb']
             group by m.id
            having count(distinct case when o.tipo in ('manga', 'livro') then 'manga'
                                       when o.tipo = 'filme' then 'filme' else 'tv' end) > 1) x),
         (select count(*) = 0 from (
            select m.id from public.midias m join public.obras o on o.midia_id = m.id
             where m.ids_externos ?| array['mal', 'tmdb']
             group by m.id
            having count(distinct case when o.tipo in ('manga', 'livro') then 'manga'
                                       when o.tipo = 'filme' then 'filme' else 'tv' end) > 1) x),
         'a consulta completa está no fim do catalogo-com-fronteira.sql; nenhuma linha é separada sozinha'
)
select grupo, verificacao, esperado, encontrado, ok, o_que_fazer
  from linhas
 order by ordem, ok, verificacao;
