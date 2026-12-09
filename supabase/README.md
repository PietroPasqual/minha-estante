# supabase/ — o banco, o Storage e as Edge Functions

O **mesmo banco serve o site (`app-react/`) e o app nativo
(`app-mobile/`)**: uma conta, uma estante, dos dois lados. Por isso esta
pasta não pertence a nenhum dos dois e fica na raiz.

Nada aqui é publicado sozinho. Cada `.sql` é **colado à mão no editor
SQL do painel do Supabase** (o cabeçalho de cada arquivo diz se depende
de outro, se é idempotente e se apaga alguma coisa), e as Edge Functions
sobem pelo botão **Actions → "Publicar Edge Function"**. O deploy do
site no Cloudflare não lê esta pasta.

> **Por que os `.sql` ficam todos soltos aqui, sem subpastas.** Testes do
> `app-react/` e do `app-mobile/` leem estes arquivos pelo caminho
> (`supabase/bloqueio.sql`, `supabase/em-alta.sql`…), a instalação do
> zero os lista pelo nome em `instalacao/ordem.txt`, e o
> `instalacao-limpa.test.js` cobra que todo `.sql` daqui esteja
> classificado. Mover um arquivo quebraria tudo isso de uma vez. Esta
> página faz o papel das pastas: agrupa por assunto sem mudar caminho.

## Subpastas

| pasta | o que é |
|---|---|
| [`functions/`](functions/) | as Edge Functions (Deno). `_compartilhado/` tem o que todas usam: autorização, limite por chamador, push |
| [`instalacao/`](instalacao/README.md) | montar este banco do zero: a ordem (`ordem.txt`), o que fica de fora e por quê (`nao-instala.txt`) e as provas |
| [`auto-hospedado/`](auto-hospedado/README.md) | sair do Supabase gerenciado: instalação preparada e teste de carga — nada disso em produção |
| [`sonda-local/`](sonda-local/README.md) | rodar a sonda de RLS contra um Postgres local |

## Documentos

| arquivo | responde a |
|---|---|
| [`README-backup.md`](README-backup.md) | **leia este.** Não há backup automático neste plano: como fazer a cópia à mão |
| [`README-push.md`](README-push.md) | o push de capítulo novo, o `pg_cron` e o `x-cron-secret` |
| [`EXCLUSAO-DE-CONTA.md`](EXCLUSAO-DE-CONTA.md) | o que some e o que fica quando alguém apaga a conta |
| [`CONSENTIMENTO-E-AUTORIA.md`](CONSENTIMENTO-E-AUTORIA.md) | consentimento da amizade e autoria das anotações (DB-1 e DB-2) |
| [`capacidade-medida.md`](capacidade-medida.md) | quanto o banco aguenta, medido |

## Edge Functions

Publicadas pelo fluxo `.github/workflows/publicar-funcoes.yml` (sob
pedido, uma por vez).

| função | o que faz |
|---|---|
| `buscar-tmdb` | busca de séries, filmes, animes e doramas no TMDB; temporadas do "Assistindo" (alimentam `midias_episodios`) e busca reversa por título de episódio (modo `reversa`) |
| `buscar-mangadex` | busca de mangás no MangaDex |
| `buscar-mangaupdates` | busca e contagem de capítulos no MangaUpdates |
| `buscar-trakt` | lê a lista pública de alguém no Trakt (importação); busca de episódio pelo título (modo `episodio`, fallback da busca reversa) |
| `catalogo-verificado` | grava no catálogo `midias` só o que a fonte respondeu |
| `avisar-capitulos` | o aviso de capítulo novo (chamado pelo `pg_cron`) |
| `semear-episodios` | enche `midias_episodios` com as séries populares dos quatro streamings no Brasil (chamada pelo `pg_cron`, ver abaixo) |
| `apagar-conta` | a exclusão de conta, de ponta a ponta |

### Semear o índice de episódios

A busca reversa do "Assistindo" só acha a série de um episódio que já
está em `midias_episodios`. A `semear-episodios` põe lá, antes de
alguém assistir, as 200 séries mais populares de cada streaming (Netflix,
HBO Max, Disney+ e Crunchyroll) no Brasil. Cada chamada faz uma fatia
(um streaming, uma página de 20 séries); sem corpo, a fatia sai da hora,
então um agendamento de hora em hora dá a volta inteira em ~40 horas e
depois só renova a temporada que está saindo.

1. Rode `midias-episodios.sql` e `midias-episodios-aproximada.sql`.
2. No painel → Edge Functions → Secrets: `TMDB_KEY` e `CRON_SECRET` (o
   mesmo da `avisar-capitulos`, se já houver).
3. Publique: Actions → "Publicar Edge Function" → `semear-episodios`.
4. Primeira carga, sem esperar o relógio: Actions → "Semear índice de
   episódios" → Run workflow (precisa dos segredos do repositório
   `SUPABASE_PROJECT_REF`, `VITE_SUPABASE_ANON_KEY` e `CRON_SECRET`).
5. A rotina, no `pg_cron` (extensões `pg_cron` e `pg_net` ligadas; o
   segredo vem do Vault, como no README-push.md):

```sql
select vault.create_secret('COLE-O-CRON-SECRET-AQUI', 'cron_secret_semear_episodios');

select cron.schedule(
  'semear-episodios-hora',
  '17 * * * *',
  $$
  select net.http_post(
    url     := 'https://SEU-PROJETO.supabase.co/functions/v1/semear-episodios',
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer SUA-CHAVE-ANON',
      'x-cron-secret', (select decrypted_secret
                          from vault.decrypted_secrets
                         where name = 'cron_secret_semear_episodios')
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 150000
  )
  $$
);
```

Cada chamada responde um relatório (`series`, `temporadasGravadas`,
`adiadas`, e `semChave`/`semBanco`/`limiteDoTmdb` quando falta algo).

## Os `.sql`, por assunto

### Ler sem mudar nada (diagnóstico)

| arquivo | o que é |
|---|---|
| `conferir.sql` | o que já está no banco e o que falta |
| `auditoria.sql` | quem alcança o quê — quatro consultas de leitura |
| `crescimento.sql` | duas consultas para saber onde o app está |
| `gerar-esquema-atual.sql` | refaz o retrato do banco (`esquema-atual.sql`) |
| `pre-voo-revisao.sql` | pré-voo da revisão de segurança de 23/09/2026 |
| `instantaneo-antes-da-revisao.sql` | instantâneo de produção antes daquela revisão |
| `provar-bloqueio.sql` | as provas do bloqueio, via `psql` |
| `sondar-rls.mjs` | a sonda de RLS com duas contas (o CI roda) |

### Retrato e montagem do banco

| arquivo | o que é |
|---|---|
| `esquema-atual.sql` | **retrato** das tabelas e funções em produção (gerado) |
| `politicas-atuais.sql` | **retrato** das políticas RLS em produção |
| `politicas-faltantes.sql` | políticas que o retrato não guarda (só para banco novo) |
| `rodar-tudo.sql` | as correções de segurança e integridade num arquivo só |

### Segurança, RLS e limites

| arquivo | o que é |
|---|---|
| `rls-ligada.sql` | liga a RLS em todas as tabelas de `public` |
| `rls-uma-vez-por-consulta.sql` | `auth.uid()` avaliado uma vez por consulta, não por linha |
| `correcoes-seguranca.sql` | correções da auditoria de RLS de 01/08/2026 |
| `definer-privilegio-minimo.sql` | `security definer` com privilégio mínimo |
| `fechar-anon.sql` | fecha o EXECUTE do `anon` nas funções do app logado |
| `unaccent-fora-do-public.sql` | a extensão `unaccent` sai do schema `public` |
| `buscas-so-pela-funcao.sql` | `buscas` deixa de ser listável |
| `storage-sem-listagem.sql` | imagem pública, listagem do balde não |
| `limites-de-uso.sql` | limite de uso por pessoa nas escritas compartilhadas |
| `metricas-com-limite.sql` | contadores de visita não aceitam qualquer número |
| `integridade.sql` | o banco recusando o que não faz sentido |
| `melhorias-banco.sql` | índices e integridade sugeridos (não urgente) |

### Catálogo, busca e descoberta

| arquivo | o que é |
|---|---|
| `midias.sql` | o catálogo canônico, compartilhado entre contas |
| `midias-tmdb.sql` | o catálogo passa a conhecer TMDB e IMDb |
| `busca-cache.sql` | cache de busca compartilhado |
| `midias-episodios.sql` | índice reverso global de episódios (título → série), só a `buscar-tmdb` e a `semear-episodios` escrevem |
| `midias-episodios-aproximada.sql` | a busca reversa por título PARECIDO (`pg_trgm`), só com temporada e episódio |
| `catalogo-verificado.sql` | só o servidor grava em `midias` |
| `catalogo-com-fronteira.sql` | uma conta sozinha não decide o que todas veem |
| `catalogo-corte.sql` | o último passo: as RPCs antigas saem do navegador |
| `catalogo-retroativo.sql` | liga ao catálogo as obras que já existiam |
| `catalogo-capa-sem-mangadex.sql` | o catálogo sem capa do MangaDex |
| `notas-comunidade.sql` | a média das notas dos outros usuários |
| `em-alta.sql` | o "Em alta" |
| `populares-de-sempre.sql` | as mais populares de sempre |
| `volumes.sql` | mapa de volumes por obra |

### Estante e leitura

| arquivo | o que é |
|---|---|
| `status-em-pausa.sql` | o status `em_pausa` |
| `status-dropado.sql` | o status `dropado` e o ranking "Mangás/Manhwas" |
| `finalizacoes.sql` | quando você terminou cada leitura |
| `finalizadas-no-fim.sql` | acerta obras Finalizadas que ficaram no meio |
| `releituras.sql` | quantas vezes você já leu ou viu cada obra |
| `resenhas.sql` | a resenha escrita |
| `meta-semanal.sql` | a meta semanal sai do aparelho e vai para o banco |
| `notas-em-tabela-propria.sql` | anotação privada em tabela própria (parte 1 de 2) |
| `notas-remover-de-obras.sql` | apaga a coluna `notes` da `obras` (parte 2 de 2) |
| `notas-no-perfil.sql` | a anotação escolhida aparece no perfil |
| `notas-vinculo-dono.sql` | a anotação pertence ao dono da obra (DB-2) |
| `estante-visivel.sql` | `perfis.estante_visivel`, o "Só eu" da estante |
| `visibilidade-publica-padrao.sql` | visibilidade pública vira o padrão |

### Perfil, aparência e estante pública

| arquivo | o que é |
|---|---|
| `perfil-avatar-setup.sql` | foto e bio |
| `perfil-fase-2.sql` | personalização do perfil: colunas e travas |
| `perfil-fase-2-leitura.sql` | leitura pública e estatísticas de quem visita |
| `perfil-fase-2-nivel.sql` | o nível do leitor |
| `aparencia-perfil.sql` | a aparência da estante, escolhida pelo dono |
| `cores-preto-e-branco.sql` | as cores Preto e Branco na paleta |
| `titulo-perfil.sql` | o selo ao lado do nome |
| `depoimentos.sql` | depoimentos de amigos |
| `nick-no-cadastro.sql` | o @nick escolhido na criação da conta |
| `moldura-arvore.sql`, `moldura-inverno.sql`, `moldura-soneca.sql`, `moldura-vampiro.sql` | uma moldura nova cada, na lista que o banco aceita |
| `molduras-cedidas.sql` | molduras dadas de cortesia pelo painel |
| `listas-publicas.sql` | publicar uma coleção, não a estante inteira |
| `listas-no-perfil.sql` | as listas aparecem no perfil |
| `share-em-tabela-propria.sql` | o token do link sai do perfil (parte 1 de 2) |
| `share-remover-do-perfis.sql` | o token do link sai do perfil (parte 2 de 2) |
| `previa-do-link.sql` | a prévia do link da estante pública (lida pela Function da borda do site) |

### Amigos, grupos, chat e moderação

| arquivo | o que é |
|---|---|
| `amizades-consentimento.sql` | amizade exige convite e aceite (DB-1) |
| `seguidores.sql` | seguir, convivendo com a amizade |
| `sugestoes-de-perfil.sql` | sugerir gente por gosto em comum |
| `resumo-dos-amigos.sql` | contar no banco, e não no navegador |
| `ranking-semanal.sql` | quem leu mais desde segunda, entre amigos |
| `bloqueio.sql` | bloqueio entre pessoas |
| `nao-lidas.sql` | mensagem não lida que sobrevive a fechar o app |
| `nao-lidas-sem-bloqueado.sql` | a contagem de não lidas ignora quem está bloqueado |
| `chat-em-escala.sql` | o chat quando a conversa fica grande |
| `realtime-publicacao.sql` | as tabelas que o tempo real entrega |
| `criar-grupo-transacional.sql` | criar grupo e membros de uma vez |
| `grupo-so-com-amigos.sql` | só entra no grupo quem é amigo do dono |
| `grupo-clube.sql` | grupo como clube de leitura |
| `denuncias.sql` | denúncias de conteúdo |
| `denuncias-denunciante-anulavel.sql` | `denunciante_id` aceita nulo (exclusão de conta) |

### Feed (saiu do app; os arquivos ficam pelo histórico e pela instalação)

| arquivo | o que é |
|---|---|
| `atividades.sql` | a linha do tempo do que cada pessoa fez |
| `postou.sql` | post livre, sem obra |
| `posts-storage-setup.sql` | imagem opcional nos posts |
| `comentarios.sql` | comentar um post |
| `curtidas-atividade.sql` | curtir um post |
| `repost.sql`, `repost-fix-recursao.sql` | repostar, e o conserto da recursão que ele causou |
| `contagens-do-feed.sql` | contar curtida, comentário e repost no banco |
| `feed-preferencias.sql` | o interruptor de quem publica o quê |
| `feed-publico.sql` | `publico` abre para quem não segue |
| `feed-desligado.sql` | fecha a leitura que o feed abria |

### Storage, push e erros

| arquivo | o que é |
|---|---|
| `storage-completo.sql` | os três baldes, com limite e tipos |
| `push-setup.sql` | inscrições do push do **site** (capítulo novo) |
| `push-nativo.sql` | tokens de push do **app nativo** — ainda não rodado em produção |
| `erros.sql` | tabela de erros de produção |
| `erros-retencao.sql` | quem apaga e quem lê a tabela de erros |

### Faxina — estes APAGAM dados

Leia o cabeçalho inteiro antes de rodar.

| arquivo | o que apaga |
|---|---|
| `limpar-leituras-invalidas.sql` | leituras e capítulos fora dos limites |
| `limpar-capas-mangadex.sql` | capas do MangaDex já gravadas |
| `limpar-storage.sql` | fotos de perfil e capas órfãs no Storage |
| `limpar-atividades-sem-leitor.sql` | tipos de atividade que ninguém lê mais |

## Arquivo novo

Um `.sql` novo entra **aqui na raiz de `supabase/`**, ganha uma linha na
seção certa desta página e é classificado em `instalacao/ordem.txt` ou
`instalacao/nao-instala.txt` (o teste cobra o segundo passo; o primeiro
é para a próxima pessoa achar o arquivo).
