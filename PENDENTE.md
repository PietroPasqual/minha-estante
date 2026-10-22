# O que está parado, e esperando o quê

Um lugar só para o que a auditoria produziu e **não** pode ser concluído
por mim: publicação de Edge Function, segredo, rotação de chave e as
decisões de produto. Cada item diz o que trava, o comando exato quando há
um, e o que acontece se ficar como está.

Atualizado em 22/10/2026, com a auditoria de produção de 21–22/10/2026:
o índice, as premissas, notas datadas nos itens 5, 7, 9, 11, 13 e 19, o
39 e o 42 riscados (os dois já estavam resolvidos em produção), e seis
itens novos, do 43 ao 48. A atualização anterior foi em 2026-10-07
(itens 13 e 26).

**Duas regras deste arquivo, e a segunda é nova.** A primeira é antiga e
está no que ele guarda: o raciocínio DESCARTADO fica, marcado com a data
e o motivo de ter caído — apagar o argumento vencido é a maneira mais
rápida de alguém refazê-lo do zero daqui a três meses. A segunda é a
seção [Premissas](#premissas--os-fatos-em-que-os-outros-itens-se-apoiam):
fato medido que sustenta outro item mora lá, e quem muda o valor de um
relê, no mesmo commit, os itens que a linha lista. Entrada nova que
contradiz uma antiga cita a antiga. O
`app-react/src/lib/pendente-conferivel.test.js` guarda a parte disso que
um teste consegue guardar.

## O que está aberto HOJE

A lista abaixo tem quarenta e oito itens e a maioria já está riscada.
Este índice existe porque quem abre o arquivo não deveria ter de varrer
quarenta e oito seções para descobrir o que sobrou. (Quando esta frase
foi escrita eram trinta e três; o número foi acertado em 22/10/2026.)

| o que | quem faz | onde |
|---|---|---|
| **Seis segredos da sonda de RLS** | você (painel + GitHub) | [13](#13-a-sonda-de-rls-está-ligada-no-ci-e-espera-seis-segredos) — reconferido em 22/10/2026 na última execução do CI na `main` (14/10): os seis continuam faltando |
| **Proteção contra senha vazada** | você (decisão de plano) | [7](#7-ligar-a-proteção-contra-senha-vazada) — um botão, mas só do plano Pro em diante; em 24/09 a organização está no Free. Em 21/10/2026 o advisor ainda a acusa desligada |
| **Apagar a conta de teste do relatório externo de 15–16/09** | você (painel → Authentication → Users) | [checklist, seção 8](docs/SECURITY-PRODUCTION-CHECKLIST.md) — e NÃO aplicar a seção 7.1 daquele relatório (`user_id` + `truncate` em `buscas`) |
| **React 18: a fixação é deliberada?** | você (escrever o motivo) | [16](#16-react-1831--nada-bloqueia-o-19-e-a-decisão-não-está-escrita) |
| **Rodar o `erros-retencao.sql`** | você (editor do painel) | [19](#19-a-retenção-da-tabela-erros-está-escrita-e-espera-uma-execução) — a seção 0 foi medida em 22/10/2026 (27 linhas); as seções 1 e 2 continuam NÃO aplicadas — a tentativa do assistente em 22/10 parou no modo de permissão da sessão, não no banco |
| **Rodar o `finalizadas-no-fim.sql`** | você (editor do painel) | [21](#21-as-obras-já-marcadas-como-finalizado-que-ficaram-no-meio) — o passo 1 mostra a amostra antes de gravar |
| **A resenha da "Obra da vez" desce para quem visita?** | você (decisão de produto) | [32](#32-a-obra-da-vez-mostra-a-resenha-só-para-o-dono-e-isso-é-uma-pergunta) |
| **Web Analytics da Cloudflare bloqueado pela CSP** | você (decisão: painel da Cloudflare ou `_headers`) | [43](#43-o-web-analytics-da-cloudflare-é-bloqueado-pela-csp-em-toda-visita--decisão-sua) — dois erros no console em toda visita, e o Analytics não registra nada |
| **Rodar de novo o `rls-uma-vez-por-consulta.sql`** | você (editor do painel) | [44](#44-as-cinco-políticas-dos-depoimentos-ainda-leem-authuid-linha-a-linha-em-produção) — as cinco políticas de `depoimentos` ainda avaliam `auth.uid()` por linha em produção; o arquivo do repositório já foi corrigido em 22/10 |
| **Mergear o conserto da varredura de layout** | você (merge) | [45](#45-a-varredura-de-layout-falhou-no-main-em-1910-e-o-conserto-espera-merge) — commit `50c5d98` da branch `ccr-012c5581-1xv2p3`; a execução agendada de 19/10 falhou no `main` |
| **Orçamento do bundle com 0,5 kB de folga** | quem fizer a próxima entrega que toque a entrada | [46](#46-o-orçamento-do-bundle-tem-05-kb-de-folga) — não é pendência de ninguém ainda; é o aviso de que a próxima estoura |
| **HSTS de 30 dias e o vermelho do rodapé a 4,24:1** | você (duas decisões pequenas) | [47](#47-duas-decisões-pequenas-o-hsts-de-30-dias-e-o-vermelho-do-rodapé) |
| **Mergear o PR #345 (Dependabot, `vite`)** | você (merge) | [48](#48-o-pr-345-está-verde-e-tira-o-high-do-vite-do-npm-audit) — CI verde em 19/10; tira o `high` do `vite` (os outros três `high` de desenvolvimento são de dependências transitivas, não conferidos) |

**Saíram daqui em 22/10/2026**, e ficam riscados abaixo para o registro
não sumir. Dois deles diziam o contrário um do outro desde 24/09, lado a
lado neste índice: um pedia para rodar o `depoimentos.sql`, o outro
registrava que os depoimentos já estavam em produção. É o defeito do
item 3 outra vez, agora dentro do lugar que existe para resumir.

| o que | quem fazia | onde |
|---|---|---|
| ~~**Versionar os depoimentos no repositório**~~ | quem escreveu a funcionalidade | **RESOLVIDO** — o `supabase/depoimentos.sql` entrou no `main` com o PR #312 (merge de 24/09/2026, commit `d74dee9`) e é a instalação 8.12 da `supabase/instalacao/ordem.txt`. O achado, como estava: existem em produção (tabela `depoimentos`, 4 gatilhos, `depoimentos_ocultar_entre`, `pode_ver_perfil`, 5 políticas) e em nenhuma branch — achado do pré-voo de 24/09 ([checklist, seção 1](docs/SECURITY-PRODUCTION-CHECKLIST.md)) |
| ~~**Rodar o `depoimentos.sql`**~~ | você (editor do painel) | **RESOLVIDO** — em produção e completo, conferido em 21/10/2026: [39](#39-a-etapa-10-depoimentos-espera-o-depoimentossql--em-produção-conferido-em-21102026). Como estava: sem ele o bloco não aparece e escrever avisa que falta a migração |
| ~~**Publicar o app com o status Dropado e o ranking de mangás**~~ | você (deploy) | **RESOLVIDO** — o site no ar é o `main` (`cfdfc25`, PR #349) e a demonstração mostra a aba DROPADOS, conferido em 21/10/2026: [42](#42-o-status-dropado-e-o-ranking-mangásmanhwas-esperam-o-status-dropadosql--rodado-em-30092026-e-publicado-conferido-em-21102026) |


E dois que **não** são para fazer agora, com o gatilho escrito em cada
um: o [15](#15-estanteslicejs--declarado-e-não-para-fazer-agora)
(`estanteSlice.js`) e a ampliação do bloco de ESCRITA da sonda
([13.1](#131-o-que-a-sonda-não-cobre--ampliada-em-09092026)).

O PR #279 saiu daqui: foi mergeado em 09/09/2026 às 17h06 UTC. Ver o
item [17](#17-o-pr-279--mergeado-em-09092026).

**O que este índice NÃO faz.** Ele dizia "tudo o mais nesta lista está
fechado ou é registro", e essa frase certificava como registro fiel um
item que estava mentindo havia seis dias (o 3, ver a
[varredura](#18-a-varredura-de-10092026-o-que-foi-conferido-e-o-que-não-deu)).
Um índice que resume um arquivo empresta autoridade a cada linha que ele
não conferiu. O que sobra da lista é registro **datado**, e a data é
parte da afirmação: o que sustenta um item de hoje está na seção de
[premissas](#premissas--os-fatos-em-que-os-outros-itens-se-apoiam), com
o comando de reconferir cada uma.

---

## Premissas — os fatos em que os outros itens se apoiam

Esta seção existe porque o arquivo falhou de um jeito específico, e vale
nomear o jeito. O item 3 não estava errado quando foi escrito: ele
media, concluía e recomendava, tudo certo, em 02/09. No dia **seguinte**
o item 12 registrou que o `pg_cron` fora agendado — e ninguém voltou ao
3, porque nada apontava do 12 para o 3. A recomendação seguiu de pé por
seis dias sobre um chão que já não existia, e duas rodadas de trabalho
passaram por cima dela sem reparar.

O defeito não é de nenhum dos dois textos. É que **um fato medido morava
dentro de um item**, onde só quem lê aquele item o encontra, e um item
não sabe quem depende dele.

**A regra, e ela é uma só:** fato que outro item usa como apoio vira
linha aqui. Quem mudar o valor de uma linha **atualiza a linha e relê os
itens da última coluna, no mesmo commit**. Não é preciso consertá-los ali
— é preciso olhar e dizer se ainda valem.

Vale escrever por que não é uma "data de revisão por item", que era o
outro desenho possível: data de revisão avisa que algo está *velho*, e
velho não é o mesmo que *falso*. O item 11 tem medição de 02/09 que
provavelmente continua exata, e o item 3 tinha uma que era mentira em
24 horas. O que envelhece não é o item — é o fato embaixo dele, e é o
fato que precisa de dono.

| premissa | valor | medido em | como reconferir | quem se apoia nela |
|---|---|---|---|---|
| `pg_cron` instalado e ativo | **sim**, com três jobs ativos: `em-alta-de-hora-em-hora` (`7 * * * *`), `interno-limites-faxina` (`41 4 * * *`) e `interno-catalogo-faxina` (`47 4 * * *`). Nenhum comando com `Bearer` nem chamada HTTP. **Não** existe `erros-faxina-diaria`. Em 03/09/2026 era só o primeiro | 22/10/2026 | `select jobname, schedule, active, command from cron.job;` | 3, 4, 19 |
| alguém inscrito para receber aviso | **não** — `push_inscricoes` com 0 linhas | 02/09/2026 | `select count(*) from public.push_inscricoes;` | 3 |
| tamanho do acervo | 50 perfis, 1.050 obras; a maior estante tem 736; o banco inteiro tem 19 MB. Em 02/09/2026 eram 28 perfis e 886 obras | 22/10/2026 | `select count(*) from public.perfis;` e `from public.obras;` | 6, 10, 11, 12.1 |
| quantas tabelas há em `public` | **26 — e não fecha**, ver o item 10 | 02/09/2026 | `select count(*) from information_schema.tables where table_schema='public';` | 10, 13.1 |
| obras ligadas ao catálogo | 130 de 886, em 87 mídias | 03/09/2026 | `select count(*) from public.obras where midia_id is not null;` | 6, 12.1, 12.3 |
| `denunciante_id` aceita nulo | **sim** — o `denuncias-denunciante-anulavel.sql` rodou. Em 03/09/2026 era `not null` | 22/10/2026 | `\d public.denuncias` | 5 |
| os seis segredos da sonda | **faltam os seis** — anotação "A sonda de RLS NÃO rodou" no CI da `main`, run 38649663595 (commit `cfdfc25`). Em 07/10/2026, a mesma coisa na run 37646695828 | 14/10/2026, lido em 22/10/2026 | a anotação do job `Sonda de RLS` na última execução do CI na `main` | 13 |
| nada impede o React 19 | nenhuma dependência direta exige o 18 | 10/09/2026 | `npm ls react` e os `peerDependencies` de `motion`, `zustand` e `@testing-library/react` | 16 |
| quantas linhas há em `erros`, e de quantos erros | **27 linhas, 21 mensagens distintas**; a mais antiga de 08/08/2026, a mais recente de 01/10/2026, nenhuma fora dos 90 dias (a primeira passa em 06/11/2026). Até 22/10 a resposta era "desconhecido, nunca medido" | 22/10/2026 | a seção 0 do `supabase/erros-retencao.sql` | 19 |
| a ENTRADA cabe no teto do `orcamento.json` | **sim, por 0,5 kB** — 251,5 kB contra um teto de 252,0 (`teto_entrada_gzip_bytes: 258000`), com o build feito com as variáveis de mentira do CI. Sem elas, o mesmo código mede 252,1 e reprova. Em 16/09/2026 eram 239,1 contra 246,1 | 21/10/2026, reconferido em 22/10/2026 | `cd app-react && VITE_SUPABASE_URL=https://ci.invalid VITE_SUPABASE_ANON_KEY=chave-de-ci npm run build && npm run orcamento` — é a primeira linha do relatório | 25, 28, 46 |
| quanto código existe ao todo | 436,9 kB em 81 arquivos. **Não é cobrado por teto nenhum** — a diferença para a entrada é pedaço adiado, e isso foi escolha registrada no `orcamento.json`. Em 16/09/2026 eram 334,5 kB em 53 | 22/10/2026 | o mesmo comando da linha de cima — é a segunda linha do relatório | 28 |
| o CI consegue alugar runner | **sim** — `Testes e build`, `Sonda de RLS` e `Tipos das Edge Functions` concluídos com sucesso na `main`, run 38649663595 (commit `cfdfc25`); e os checks do PR #345 rodaram verdes em 19/10/2026 | 14/10/2026, lido em 22/10/2026 | abrir a última execução em Actions e olhar os steps e a conclusão de cada job | 26, e toda linha deste arquivo que diga "verificado no CI" |
| proteção contra senha vazada | **desligada** — o advisor de segurança acusa `auth_leaked_password_protection` | 21/10/2026 | o advisor de segurança do painel, ou o `get_advisors` do conector do Supabase com o tipo `security` | 7 |
| políticas que avaliam `auth.uid()` por linha | **5**, todas de `depoimentos` (advisor `auth_rls_initplan`) — instaladas depois da última execução do `rls-uma-vez-por-consulta.sql` | 21/10/2026 | o `get_advisors` do conector do Supabase com o tipo `performance` | 39, 44 |
| o que está no ar em estanty.com.br | o `main` em `cfdfc25` (PR #349): o CSS publicado é byte a byte o do build local do `main`. Os commits `50c5d98` e `0fe3378` desta branch NÃO estão lá | 21/10/2026 | comparar o CSS servido pelo site com o do `npm run build` do `main` | 42, 45 |
| a CSP deixa o Web Analytics da Cloudflare carregar | **não** — dois "Refused to load the script" no console em toda visita | 21/10/2026 | abrir https://estanty.com.br com o console do navegador aberto | 43 |
| quanto dura o HSTS | `max-age=2592000` (30 dias), sem `includeSubDomains` nem `preload` | 21/10/2026 | `curl -sI https://estanty.com.br` e ler a linha `strict-transport-security` | 47 |

**Três dessas oito são conferíveis sem o banco** (as duas últimas e a
contagem de tabelas do repositório), e foram reconferidas em 10/09. As
outras cinco carregam a data em que foram medidas, e essa data é parte da
afirmação — não um enfeite.

---

## 1. ~~Publicar a `buscar-mangadex`~~ — FEITO em 02/09/2026

Publicada pelo MCP do Supabase: versão 5, `verify_jwt: true`, com a lista
fechada de rotas, limite de 60/min e cache de 10 min.

**E aqui cabe uma correção.** Eu escrevi, aqui e no #208, que publicá-la
era pré-requisito do merge — que sem isso a busca de mangá pararia.
**Estava errado.** Ela já estava publicada desde antes (versão 4), e o
merge não quebraria nada. Repeti a afirmação várias vezes sem ter olhado.

O que o deploy resolveu de verdade é pior do que o que eu descrevia. A
versão que estava no ar:

- `verify_jwt: false` — qualquer um chamava, sem login;
- `Access-Control-Allow-Origin: *` — qualquer site da internet podia usá-la
  como proxy de MangaDex, gastando a cota de Edge Function do projeto;
- `path` livre, só exigindo começar com `/` — repassava qualquer rota da
  API, não as três que o app usa;
- sem limite de chamadas e sem cache;
- devolvia `detalhe: String(e)`, o erro cru.

O #208 continua aberto para revisão, mas **não está mais travado por isto**.

**Conferido em 02/09/2026**, pelos logs de borda do projeto: 9 POST com
status 200, nenhum 401, nenhum 400 e nenhum 429. Ou seja, o `verify_jwt`
não barrou ninguém, a lista fechada de rotas aceitou os caminhos que o
app manda de verdade, e o limite não disparou.

## 2. ~~Republicar as duas outras buscas, agora com JWT~~ — FEITO em 02/09/2026

`buscar-mangaupdates` (versão 6) e `buscar-tmdb` (versão 4), as duas com
`verify_jwt: true`, limite por chamador, cache, tamanho de corpo limitado
e erro sem entranhas.

As três funções de catálogo estão agora assim:

| função | versão | verify_jwt |
|---|---|---|
| `buscar-mangadex` | 5 | ✅ true |
| `buscar-mangaupdates` | 6 | ✅ true |
| `buscar-tmdb` | 4 | ✅ true |

Antes de publicar, conferi que as duas devolvem **exatamente as mesmas
chaves** que as versões que estavam no ar (`title`, `latest_chapter`,
`completed`, `status`, `image`, `year`, `type` na MangaUpdates; e a lista
inteira de campos do TMDB, `resultados` incluso), e que a `buscar-tmdb`
continua lendo o mesmo segredo `TMDB_KEY` — se o nome tivesse mudado, a
busca de série e filme pararia calada.

**Conferido em 02/09/2026**, com o app real e com os logs de borda:

| função | POST | status | tempo médio |
|---|---|---|---|
| `buscar-mangadex` | 9 | 200 | 1132 ms |
| `buscar-mangaupdates` | 4 | 200 | 2356 ms |
| `buscar-tmdb` | 5 | 200 | 884 ms |

Nenhum 401, 400 ou 429 em nenhuma das três, e os `OPTIONS` do preflight
também respondem 200.

Uma observação que sai daí: a `buscar-mangaupdates` leva **2,4 s** em
média, quase o triplo da `buscar-tmdb`. É esperado — ela faz duas
chamadas em sequência à API de fora (busca e depois detalhe, porque só o
detalhe traz `latest_chapter`). Não é defeito, mas é a fonte mais lenta
da lista de sugestões, e o cache de 30 min que entrou com esta versão
existe justamente para isso.

## 3. O aviso de capítulo novo — NÃO EXISTE, em nenhuma ponta

Conferido no projeto em 02/09/2026, e o resultado desmonta o que estava
escrito aqui antes:

| | estado |
|---|---|
| `avisar-capitulos` publicada | **não** — só as três de busca existem |
| `pg_cron` instalado | **não** — a tabela `cron.job` não existe |
| Segredos no Vault | **zero** |
| `push_inscricoes` | **0 linhas** — ninguém inscrito |

Ou seja: não há função, não há agendamento, não há segredo e não há
ninguém para avisar. O recurso não está degradado; ele nunca foi ligado.

**Recomendação de 02/09, com o argumento de 02/09:** não montar agora.
Instalar o `pg_cron`, guardar segredo e publicar a função entregaria uma
engrenagem girando no vácuo — e o `pg_cron` é uma extensão a mais rodando
no banco sem servir a ninguém.

### Atualização de 10/09/2026 — METADE dessa premissa caiu no dia seguinte

O argumento acima ficou seis dias de pé sobre um fato que deixou de ser
verdade em **03/09**: o item [12](#12-o-perfil-aberto-rodou-em-produção--e-o-que-sobrou)
registra que o `pg_cron` **ficou agendado** (`7 * * * *`, ativo), para o
`recalcular_em_alta`. Os dois textos conviveram lado a lado, cada um
dizendo o contrário do outro sobre a mesma extensão, e nada obrigou a
releitura do antigo. O argumento não foi rebatido — ele foi esquecido.

O que muda, linha por linha:

| a linha de 02/09 | em 10/09 |
|---|---|
| `pg_cron` instalado: **não** | **sim**, desde 03/09, e rodando de hora em hora |
| "extensão a mais no banco sem servir a ninguém" | **não existe mais** — ela já está lá, e serve ao "Em alta" |
| `avisar-capitulos` publicada: não | não dá para conferir daqui; a fonte existe em `supabase/functions/avisar-capitulos` |
| `push_inscricoes`: 0 linhas | não dá para conferir daqui — precisa do banco |

**A recomendação não muda: continua sendo não montar agora.** Mas o
motivo dela muda inteiro, e é o motivo que a próxima pessoa vai reusar.

Do argumento de 02/09 sobrava um custo (a extensão) e uma falta de
demanda (ninguém inscrito). O custo **evaporou**: quem hoje montasse o
aviso não estaria mais instalando extensão nenhuma. O que segura o item
de pé, sozinho, é a segunda metade — **não há para quem avisar**, e um
aviso sem inscrito é engrenagem no vácuo com ou sem `pg_cron`.

Isso também deixa o item mais barato do que ele parecia: a ordem, hoje,
é `CRON_SECRET` no Vault (só por `npx supabase secrets set` ou pelo
painel — não há ferramenta de segredo no MCP), depois publicar a função,
depois o `cron.schedule` do `supabase/README-push.md`. O
`create extension` saiu da lista.

**E o gatilho fica escrito, porque ele é a única coisa que ainda
segura:** o dia em que o app oferecer a inscrição de verdade e
`push_inscricoes` deixar de ser zero. Antes disso, montar é entregar
notificação para ninguém.

## 4. ~~Girar a service-role key~~ — o motivo que eu dei era falso

**Correção.** Eu escrevi aqui, no #208 e em várias mensagens que o
agendamento do cron colava a service-role key **em texto puro** na tabela
`cron.job`, e que por isso ela devia ser considerada exposta.

Isso não é verdade neste projeto: **não existe `cron.job`**, porque o
`pg_cron` não está instalado (ver item 3). Não há comando guardado com
chave nenhuma. Foi um achado da auditoria que eu repeti sem conferir — o
mesmo erro da `buscar-mangadex`.

### Atualização de 10/09/2026 — a correção estava certa e o motivo dela envelheceu

Este item se apoiava inteiro na premissa do item 3, e ela caiu junto:
**existe `cron.job` desde 03/09**, com o agendamento do "Em alta".

A conclusão sobrevive, e por um motivo diferente do que estava escrito.
O comando que foi agendado está no repositório, na seção 6 do
`supabase/em-alta.sql`, e é este:

```sql
select cron.schedule(
  'em-alta-de-hora-em-hora',
  '7 * * * *',
  $$ select public.recalcular_em_alta() $$
);
```

É uma chamada de função **local**: não sai do banco, não manda cabeçalho
e não carrega chave nenhuma. O próprio arquivo já dizia isso quando foi
escrito — *"ao contrário do `avisar-capitulos`, aqui não há segredo
nenhum a guardar no Vault"*. Então continua não havendo service-role key
em texto puro no `cron.job`; o que mudou é que agora isso é uma
**afirmação sobre o conteúdo de uma tabela que existe**, e não sobre uma
tabela ausente.

E isso tem consequência prática, porque a diferença entre as duas coisas
é conferível — e o que era vazio por construção passou a ser vazio por
conferência:

```sql
select jobname, schedule, command from cron.job;
```

Um único `jobname` esperado (`em-alta-de-hora-em-hora`), com o comando
acima. **Qualquer outra linha, e principalmente qualquer `command` com
`Bearer` dentro, é a chave exposta** — é exatamente o que o bloco antigo
do `README-push.md` produzia, e o próprio README manda girar a chave
quem tiver agendado por ele. Não dá para rodar isso daqui.

O que **não** dá para descartar daqui, e continua valendo: se um cron
com a chave já existiu e foi removido, ela pode ter estado exposta em
algum momento. Não há como saber pelo estado atual.

Girar a chave continua sendo boa higiene, e é decisão sua. É pelo
painel: **Settings → API**; não há ferramenta para isso.

## 5. ~~Duas decisões de produto~~ — TOMADAS em 03/09/2026

As duas da seção 4 do `supabase/EXCLUSAO-DE-CONTA.md`, decididas e
escritas lá:

- **A capa que um amigo copiou:** aceita-se a imagem quebrada, e a capa
  vira `null` na obra dele. A obra continua inteira — sai só a capa, e
  ela volta com um toque em "buscar capa". Fica registrado que isso
  significa **gravar na estante de outra pessoa** por um ato de um
  terceiro: é deliberado, não é efeito colateral.
- **A denúncia de quem apagou a conta:** ela fica, e o `denunciante_id`
  vira nulo (idem `alvo_dono_id` nas denúncias contra ela). O registro de
  moderação sobrevive, a ligação com a pessoa não.
  **Atenção:** `denunciante_id` é `not null` hoje — conferido no banco.
  Do jeito que está, o `update` estoura. O primeiro passo da
  implementação é um `alter ... drop not null`, que está escrito no
  documento e **não foi rodado**.

  *Conferido em 10/09/2026:* `supabase/denuncias.sql:52` continua
  declarando `denunciante_id uuid not null`, e desde 04/09 o `alter`
  deixou de morar só na prosa do documento — ele tem arquivo próprio,
  `supabase/denuncias-denunciante-anulavel.sql`. **Se ele já rodou em
  produção, não dá para saber daqui** (`\d denuncias` no banco
  responde). O arquivo existir não é o mesmo que ele ter rodado, e esta
  linha já errou uma vez por confundir as duas coisas.

  *Conferido em 22/10/2026, no banco de produção:* rodou —
  `denuncias.denunciante_id` aceita nulo (`is_nullable = YES`). E a
  função `apagar-conta` está publicada desde 06/09/2026 (v1, com
  `verify_jwt`).

Com isso o plano de exclusão de conta deixa de depender de decisão e
passa a depender só de trabalho.

## 6. A Trilha — NÃO é decisão, e a medição explica

Eu tinha registrado aqui uma escolha: casar as obras da Trilha **por nome
normalizado** ou **por `midia_id`**. Fui medir antes de pedir a decisão, e
ela se dissolveu:

```
obras no total                886
com midia_id                   90   (10%)
sem vínculo com o catálogo    796
```

Casar por `midia_id` deixaria **90% do acervo fora da Trilha**. A opção
que eu apresentei como "exata, sem adivinhação" é hoje inutilizável — eu
ofereci uma escolha sem ter olhado se as duas pontas existiam.

Sobra o nome normalizado, que é exatamente o que o código já faz em JS.

**E levar isso para o banco também não se justifica agora.** São 28
perfis e 34 obras por pessoa em média: a consulta que "não escala" move
algumas centenas de linhas. O defeito é real na forma — cresce com o
tamanho das estantes dos outros, que ninguém controla — e pequeno hoje.

Isto muda sozinho: toda obra adicionada pela busca do catálogo já nasce
com `midia_id`. Quando a cobertura subir, a comparação por identidade
passa a valer, e aí sim vale mover para o banco.

**Atualização de 03/09/2026.** O `catalogo-retroativo.sql` rodou em
produção e a cobertura subiu de 90 para **130 obras ligadas**, em 87
mídias distintas. Ainda não é o bastante para a Trilha trocar de régua —
continua sendo a minoria do acervo —, mas deixou de ser 10%. Ver o
item 12 para o que sobrou de fora e por quê.

## 7. Ligar a proteção contra senha vazada

Painel → Authentication. O Supabase confere a senha contra a base do
HaveIBeenPwned e recusa a que já apareceu em vazamento. Está desligada —
apontado pelo advisor de segurança do próprio painel.

É um botão, não muda dado nenhum, e só vale para senha NOVA: quem já tem
conta não é obrigado a trocar.

**Reconferido em 21/10/2026:** continua desligada (o advisor de segurança
ainda acusa `auth_leaked_password_protection`).

## 8. ~~Um defeito conhecido~~ — CORRIGIDO em 02/09/2026 (#219)

A comparação de notas com os amigos **nunca aparecia**. O `NotasCard` faz
`mediaEDesvio(obrasAmigos)`, que lê `o.rating` — e o `obrasDeVarios` não
pedia a coluna. Dava `media: null`, o `contraAmigos` devolvia `null` e a
linha nunca era desenhada.

Eu tinha escrito aqui que não corrigiria porque "pedir mais uma coluna
anda na direção contrária do item 6". Esse argumento caiu junto com o
item 6: as estantes descem de qualquer forma, e nesta escala uma coluna
`numeric` a mais não é o problema. Servir pelo `resumo_dos_amigos` seria
um segundo caminho para um dado que já está no navegador.

`rating` entrou na consulta, e não abre nada novo — ele já está em
`COLUNAS_VISIVEIS`, ou seja, a nota do amigo já aparecia ao abrir a
estante dele.

## 9. Duas coisas que os advisors mostraram e NÃO são defeito

- **As duas tabelas de backup com RLS ligada e zero políticas**
  (`leituras_invalidas_backup`, `obras_capitulo_invalido_backup`) estão
  exatamente como devem: RLS ligada sem política nenhuma significa que
  ninguém além do `service_role` lê. Era o objetivo ao guardá-las.
  Em 21/10/2026 continuam lá, com 85 e 1 linhas, e são as duas que o
  advisor de desempenho aponta sem chave primária. Quando ninguém mais
  precisar delas, `drop table` nas duas fecha os dois avisos.
- **A extensão `unaccent` no schema `public`** é aviso de organização, não
  de segurança. Ela interessa por outro motivo: **existe**, o que abre a
  porta de casar nomes de obra no banco — que é justamente a decisão da
  Trilha, no item 6.


## 11. Os índices das chaves estrangeiras — de propósito NÃO criados

O advisor de desempenho aponta **8 chaves estrangeiras sem índice**:

> Em 21/10/2026 são **11** (`interno.catalogo_log`, `interno.catalogo_votos`,
> três na `atividades`, `comentarios`, `curtidas`, `grupo_mensagens`,
> `grupos`, `obras.compartilhada_de` e `obras_notas`). O raciocínio abaixo
> não mudou: nenhuma dessas tabelas tem tamanho que peça índice ainda.

| tabela | chave | linhas hoje |
|---|---|---|
| `atividades` | `colecao`, `midia_id`, `obra_id` | 87 |
| `comentarios` | `user_id` | 4 |
| `curtidas` | `user_id` | — |
| `grupo_mensagens` | `de` | 0 |
| `grupos` | `dono` | — |
| `obras` | `compartilhada_de` | 886 |

**Não foram criados, e a razão está medida.** Nessas contagens o
planejador prefere varredura sequencial; um índice novo seria custo de
escrita e disco sem uso. E há prova de que o projeto já indexa demais
para o próprio tamanho: o mesmo advisor lista **15 índices que nunca
foram usados**, incluindo o `obras_user_updated_idx`, na maior tabela.
Criar mais oito faria 23.

**Quando isso muda:** no dia em que a exclusão de conta existir. Apagar
o usuário do Auth cascateia por `curtidas_user_id_fkey`,
`comentarios_user_id_fkey`, `grupo_mensagens_de_fkey` e
`grupos_dono_fkey` — e cascata sem índice é varredura completa em cada
tabela. Aí eles deixam de ser otimização e viram requisito. Está
anotado aqui, e não numa migração, porque a hora é junto da função de
exclusão.

Os 15 índices sem uso também **não** foram removidos: apagar índice é
destrutivo, e "sem uso" é medido desde a última reinicialização das
estatísticas — pode estar dizendo menos do que parece.

---

## 10. Números do projeto, para calibrar o resto

Medido em 02/09/2026: **28 perfis, 886 obras, 26 tabelas.**

> **Conferido em 10/09/2026, e a contagem de tabelas não fecha.** A
> `bloqueios` foi criada em 09/09, DEPOIS desta medição — então ou eram
> 25 em 02/09, ou são 27 hoje. E a lista da sonda
> ([13.1](#131-o-que-a-sonda-não-cobre--ampliada-em-09092026)) tem
> exatamente 26 nomes **com a `bloqueios` dentro**, o que só bate se em
> 02/09 fossem 25. Isso não é preciosismo de número: se o banco tiver 27,
> há uma tabela que a sonda não empurra, e tabela sem sonda é a única que
> pode estar aberta sem ninguém saber. Uma linha resolve, e ela precisa
> do banco:
>
> ```sql
> select table_name from information_schema.tables
>  where table_schema = 'public' order by 1;
> ```
>
> Os 28 perfis e as 886 obras não foram reconferidos — também precisam do
> banco.

Vale contra o que escrevi nos blocos de escala. Quando o comentário do
`socialService.js` diz "30 amigos de 200 obras dão 6.000 linhas", isso é
projeção — não medição daqui. Os defeitos de escala são reais na forma
(a consulta cresce com o tamanho das estantes dos outros, que ninguém
controla), e hoje são pequenos. Consertar antes de doer continua certo;
tratá-los como incêndio, não.

---

## 12. O perfil aberto rodou em produção — e o que sobrou

Os seis SQL do ramo `claude/perfil-sugestao-em-alta-mwtbaa` foram
rodados em 03/09/2026. Todos os relatórios voltaram verdes, e as duas
linhas que mais importavam confirmaram o que a migração prometia:

| conferência | resultado |
|---|---|
| `distribuicao (ninguem deve sair de amigos)` | `amigos: 28` — as 28 contas onde estavam |
| `distribuicao` das coleções | `link: 1` — a única publicada continua por link |

Ou seja: **nenhuma conta mudou de privacidade**, que era a única
migração aceitável. O `pg_cron` ficou agendado (`7 * * * *`, ativo).

### 12.1 Os dois recursos novos estão vazios, e por motivos diferentes

Nenhum dos dois espera SQL. Vale não confundir os dois casos:

| | por que está vazio | o que destrava |
|---|---|---|
| Sugestões de perfil | `perfis elegiveis: 0` | alguém escolher os dois eixos em "Qualquer pessoa" |
| Em alta esta semana | `atividades na janela: 0` | alguém usar o app |

**As sugestões têm combustível.** Medido: 87 mídias ligadas, 30 delas em
duas ou mais estantes, 7 em três ou mais — e **8 duplas de pessoas já
têm 3 obras em comum**. O piso de 3 não é alto demais para este tamanho;
com 5 seria.

E o destravamento é mais barato do que parece: a função filtra a
visibilidade só de **quem é sugerido**, não de quem recebe. Uma pessoa
que abra os dois eixos passa a aparecer para todas com quem compartilha
três obras. Não é acordo entre duas pontas.

**O "Em alta" não tem defeito nenhum.** A gravação de eventos está
saudável — 118 atividades no total —, só que a última é de **20/08** e a
janela cobre os últimos 7 dias. Ninguém usou o app em duas semanas. O
cron roda de hora em hora e a tela enche sozinha.

### 12.2 Uma consequência do `feed_tipos` que vale saber

Os eventos gravados são só `iniciou` (88), `finalizou` (14), `postou`
(14) e `repostou` (2). Nenhum `adicionou`, nenhum `avaliou` — e isso é o
`feed_tipos` funcionando: o padrão é `['iniciou','finalizou']` e os
outros são opt-in.

Como dois dos quatro tipos que o "Em alta" conta quase nunca são
gravados, na prática a métrica é **"quem começou ou terminou a obra esta
semana"**. Continua honesta e o nome da tela continua descrevendo o
número — mas não espere que ligar `adicionou` nas Configurações mude
muito, porque quase ninguém liga.

### 12.3 Quatro obras que valem uma edição cada

O retroativo deixou de fora, com razão, as obras que **várias pessoas
compartilham** e que o catálogo só tem do lado errado:

| obra | pessoas | no catálogo |
|---|---|---|
| Demon Slayer | 4 | não está |
| Chainsaw Man | 3 | só como **anime** |
| Fire Force | 3 | só como **anime** |
| Nanatsu no Taizai | 3 | só como **anime** ("The Seven Deadly Sins") |

Elas estão como **mangá** nas estantes, e o retroativo exige que o tipo
bata. Isso é a regra funcionando: "Berserk" mangá (357 capítulos) e
"Berserk" anime (25 episódios) são obras diferentes, com progresso, capa
e nota da comunidade diferentes — ligar uma na outra sujaria a
`notas_da_comunidade`, que já lê `midia_id`.

**O conserto não é mexer na régua.** É encher o lado que falta, e o laço
já existe no app:

1. Editar a obra e usar "vincular ao catálogo" no formulário — cria a
   linha de mangá pela `vincular_midia`, com o tipo certo.
2. Rodar o `catalogo-retroativo.sql` de novo. Ele é idempotente e só
   mexe em `midia_id` nulo: as outras cópias da mesma obra ligam
   sozinhas, por título normalizado.

Quatro edições, uma vez cada. São justamente as de 3 e 4 pessoas, então
podem empurrar para cima da linha duplas que hoje têm só 2 em comum.

O catálogo tem cara de importação de lista de **anime** (uma cauda longa
de títulos com uma pessoa só), enquanto o que as pessoas compartilham é
mangá. É a assimetria a acompanhar.

### 12.4 ~~Bloqueio~~ — FEITO em 09/09/2026, rodado e conferido em produção

O app tinha denúncia (`DenunciarModal`) e não tinha bloqueio. Denunciar
resolve o *depois*; não tira a pessoa da sua frente.

**Está escrito e provado.** `supabase/bloqueio.sql` cria a tabela
`bloqueios`, três funções e costura 18 pontos que já existiam — 4
funções e 14 políticas. O app tem o botão (no "⋯" do perfil), o modal de
confirmação e a lista de bloqueados nas Configurações.

**As decisões são de produto, e foram CONFIRMADAS pelo dono do projeto
em 09/09/2026.** A distinção importa e por isso está escrita: elas foram
propostas por mim com o motivo de cada uma, apresentadas em tabela antes
de qualquer migração, e aprovadas como estão. Quem for revisitá-las
depois está mexendo numa escolha de produto tomada por uma pessoa, não
num padrão que um agente adotou sozinho — e a diferença muda o peso de
mudar de ideia.

O porquê completo de cada uma está no cabeçalho do `bloqueio.sql`. Em
resumo:

| decisão | escolha |
|---|---|
| simetria | **simétrico** — o assimétrico deixaria o bloqueado continuar **repostando** quem o bloqueou para o feed de terceiros |
| comentário, curtida, repost | **filtra na leitura, nunca apaga** — some para os dois, fica para quem não bloqueou ninguém |
| amizade e seguir | **desfeitos** nos dois sentidos, e não voltam ao desbloquear |
| grupo em comum | **ninguém é expulso** — corta a visão e deixa a participação, senão bloquear viraria um jeito de tirar gente de grupo alheio |
| conversa | **histórico fica**, mensagem nova é recusada |

**Rodado em produção em 09/09/2026**, na ordem:

```
supabase/bloqueio.sql          -- relatório de 11 linhas
supabase/provar-bloqueio.sql   -- 16 provas com três contas; rollback no fim
```

**O que voltou, e foi conferido linha a linha:**

| conferência | resultado |
|---|---|
| as 11 linhas do relatório | **todas `ok`** |
| as 16 provas, com três contas de verdade | **todas passaram** |
| `politicas_costuradas` / `funcoes_costuradas` | 14 / 4 |
| `so_eu_preservado` | 2 — o furo do 12.6.1 está fechado |
| `oraculo_fechado` | `sim` — o furo do 12.6.2 está fechado |
| sobras depois do rollback | `0 / 0 / 0 / 0` |

As duas metades importam e são coisas diferentes: o relatório confere
que as peças estão **escritas**; as provas empurram a porta com três
contas e conferem que elas **seguram**. Uma política pode existir,
aparecer no relatório e ainda assim deixar passar.

**O banco ficou pronto antes do app, e essa era a ordem certa.** O
Cloudflare Pages acompanha a `main`, e enquanto a tela do bloqueio vivia
no ramo ninguém conseguia criar um bloqueio pelo app — sem que nada
quebrasse, porque as quatro funções foram reescritas com a mesma
assinatura e, sem nenhuma linha em `bloqueios`, a `ha_bloqueio` responde
`false` em todo lugar.

**Fechado em 09/09/2026, 17h06 UTC:** o PR #279 foi mergeado (item
[17](#17-o-pr-279--mergeado-em-09092026)), a `main` levou a tela ao
Cloudflare Pages, e a partir dali o botão existe sobre um banco que já
sabia o que fazer — em vez do inverso, que seria uma tela prometendo o
que o banco não cumpre.

### 12.5 O que o bloqueio NÃO alcança

Escrito aqui para não virar descoberta depois:

- **O link público (`?share=`) e a lista por link.** Quem abre um link
  não tem conta, então não há quem bloquear. Quem quer fechar o link
  desliga o link.
- **O `nick_disponivel`.** Ele responde "ocupado" para o @nick de quem
  bloqueou você — é a função do cadastro, e ela precisa dizer a verdade
  sobre o que está livre. Então "some da busca" quer dizer *some da
  busca*, e não *deixa de existir*.
- **Conta nova.** Bloqueio é por `user_id`. Nenhum app resolve isso.
- **O bloqueado descobre o próprio bloqueio.** Depois de bloquear, o
  perfil some, o @nick não acha e os posts desaparecem — a ausência já
  conta a história, e a função `ha_bloqueio(eu, quem-me-bloqueou)`
  confirma. Ela **tem** de confirmar: é essa resposta que faz a simetria
  valer do lado dele. Isso não é reparável aqui nem em app nenhum.
  O que **foi** fechado, e era o furo de verdade, está logo abaixo.
- **A contagem passa a depender de quem pergunta.** Um post com 8
  curtidas mostra 7 para quem bloqueou um dos que curtiram. É o certo — a
  contagem descreve o que a pessoa pode ver — e assusta quem for depurar
  sem saber.

---

### 12.6 Dois furos que a revisão de segurança achou — e os dois eram meus

Achados em 09/09/2026, revisando o próprio B2 antes de você rodar o SQL.
Os dois já estão corrigidos, com prova e conferência.

#### 12.6.1 O "Só eu" da estante tinha parado de valer — o pior dos dois

A seção 5.9 do `bloqueio.sql` reescreve as duas políticas de `obras` que
o `estante-visivel.sql` tinha criado. **Eu escrevi a reescrita a partir
do `politicas-atuais.sql`** — que é um RETRATO datado de 01/08/2026 — em
vez do `estante-visivel.sql`, que veio depois. O retrato não tinha a
condição que o arquivo novo acrescentara, e ela sumiu:

```sql
and coalesce((select p.estante_visivel from public.perfis p
               where p.user_id = obras.user_id), 'amigos') <> 'privado'
```

Efeito: quem pôs a estante em **"Só eu"** voltava a ser lido por todo
amigo aceito e todo colega de grupo — e pela leitura CRUA da tabela, que
devolve a linha inteira, com as colunas que a lista branca do
`estante_do_perfil` deixa de fora de propósito: `resenha`,
`resenha_spoiler`, `link`, `serie`. O app chega à tabela por esse caminho
no `obrasDeVarios` e no `resumo_dos_amigos`.

Medido, num banco montado do zero, com a Ana em `privado` e o Beto amigo:

```
select public.pode_ver_estante('<ana>');                  -->  f
select resenha from public.obras where user_id='<ana>';   -->  'RESENHA PRIVADA DA ANA'
```

A função dizia não e a tabela dizia sim.

**A lição, que vale além deste arquivo:** `politicas-atuais.sql` é uma
foto do banco num dia, não a fonte da verdade. Quem reescreve política a
partir dele herda o banco daquele dia — e o que veio depois some sem
quebrar nada.

**Por que ninguém pegou:** o `estante-visivel.sql` TEM um relatório que
confere exatamente isso, mas ele não roda de novo depois do
`bloqueio.sql`. Agora a conferência 11 e a prova 16 rodam.

#### 12.6.2 A `ha_bloqueio` era um oráculo do grafo de bloqueios

**O que estava errado.** A seção 2 do `bloqueio.sql` esconde a linha do
bloqueado com uma política, e escreve por quê: *"se o bloqueado pudesse
consultar a tabela, o bloqueio viraria uma notificação"*. Só que a
função `ha_bloqueio` — que existe justamente para atravessar aquela
política — respondia a mesma pergunta, sobre **qualquer par de
pessoas**, para qualquer um logado.

Medido, num banco com A tendo bloqueado B, entrando como B:

```
select count(*) from public.bloqueios;        -->  0    (a política segura)
select public.ha_bloqueio('<B>', '<A>');      -->  t    (a função entrega)
```

E o PostgREST publica como RPC toda função com `EXECUTE`, então isso era
um `POST /rest/v1/rpc/ha_bloqueio` com a chave `anon`, que está no
bundle. Qualquer pessoa logada varria o grafo inteiro de quem bloqueou
quem — **inclusive entre terceiros**, que é informação que ninguém
consegue inferir olhando a própria tela.

**Por que a correção não foi tirar o GRANT.** Foi a primeira tentativa e
derruba tudo: expressão de política de RLS é avaliada com os privilégios
de quem consulta, então sem o `EXECUTE` as 14 políticas caem com
`permission denied for function ha_bloqueio`. Toda função usada dentro
de política é obrigatoriamente chamável por RPC — não dá para esconder o
endpoint, dá para estreitar a pergunta.

**O conserto** é uma linha dentro da função: ela só responde sobre um par
de que quem pergunta faz parte. As 14 políticas passam `auth.uid()` de um
dos lados, então nenhuma mudou de comportamento; a consulta entre dois
estranhos passou a ser sempre `false`.

**Guardado por três coisas**, porque uma linha some fácil: a prova 15 do
`provar-bloqueio.sql` (com os dois lados — que o terceiro não consulta E
que quem é parte continua recebendo `true`, senão alguém "conserta"
devolvendo `false` sempre e mata a simetria), a conferência 9 do
relatório, e um teste no `bloquear-modal.test.jsx`.

#### O que os dois dizem sobre o resto

O B2 tinha 14 provas verdes, relatório verde e 18 testes verdes, e mesmo
assim os dois furos passaram — porque todas essas conferências foram
escritas por quem escreveu o código, contra o modelo mental de quem
escreveu o código. Uma bateria de provas só cobre o que o autor pensou
em perguntar.

E os dois furos são de tipos diferentes, o que também vale registrar: o
12.6.2 eu achei relendo o meu próprio arquivo com olhar de atacante; o
12.6.1 — o mais grave — **eu não achei**, e ele saiu de uma revisão
independente, que comparou cada uma das 14 políticas reescritas contra o
arquivo original correspondente. Foi exatamente a comparação que eu não
fiz, porque eu já "sabia" de onde tinha copiado.

Hoje são 11 conferências no relatório e 16 provas. Um recurso de
privacidade merece isso.

**E antes dele, quatro outros — todos pegos rodando.** Os dois arquivos
rodaram num Postgres 16 local montado do zero pelo
`instalacao/instalar.sh` — o banco inteiro do repositório, não um
esboço. Isso pegou, ainda na escrita do B2, **quatro defeitos** que a
leitura não pegaria:

1. a primeira versão recriava a política `"atividade publica e publica"`,
   que o `feed-desligado.sql` tinha derrubado **de propósito** — um
   arquivo de bloqueio que reabria um buraco de leitura;
2. a coluna do autor em `grupo_mensagens` é `de`, não `user_id`;
3. o relatório acusava `CONFERIR A MAO` num banco correto, porque
   `like '%bloqueado%'` casa dentro de `"bloqueador"`;
4. a primeira versão da prova falhava dizendo que o comentário do
   bloqueado sumira para o terceiro — sumira, mas pela RLS de
   `atividades`, e não pelo bloqueio; o cenário é que estava errado.

As provas também foram conferidas ao contrário: sabotando a
`ha_bloqueio` para um sentido só, e tirando o bloqueio da política de
grupo. As duas sabotagens caem na prova certa.

**Se ficar como está:** nada quebra, e o bloqueio não existe para o
usuário — que é onde estávamos, com a diferença de que agora são dois
comandos.

## 13. A sonda de RLS está ligada no CI e espera seis segredos

O `supabase/sondar-rls.mjs` existia desde sempre e **nada o executava**.
A prova era uma linha: `grep -rn "sondar-rls" .github
app-react/package.json` não devolvia nada. Lint, formatação, cobertura,
auditoria de dependência e tamanho de bundle rodavam a cada push; a
camada que impede a estante de uma pessoa de aparecer para outra rodava
quando alguém lembrava. O item 1 desta lista é o retrato do que passa por
aí: uma Edge Function que ficou em produção com `verify_jwt: false` e
`Access-Control-Allow-Origin: *`, e que uma revisão humana deixou passar.

Agora existe o job `sondar-rls` no `ci.yml`. **Ele ainda não mede nada**,
porque a sonda entra com duas contas de verdade e senha não mora no
repositório. Enquanto os segredos não existirem, o job passa em verde com
um aviso amarelo na aba de Actions e um resumo dizendo o que falta — de
propósito, e não é o mesmo que estar guardando.

**Reconferido em 22/10/2026:** a última execução do CI na `main` (run
38649663595, commit `cfdfc25`, de 14/10) ainda anota que faltam os seis.

**O que trava: só quem tem o painel pode fazer.**

1. Criar **duas contas descartáveis** no app (`sonda-a@…` e `sonda-b@…`,
   senha qualquer). Precisam ser duas pessoas diferentes: a sonda sai com
   código 2 se os dois `sub` forem iguais.
2. Entrar no app com a **conta A** e abrir o perfil ao menos uma vez.
   Sem isso não existe linha em `perfis_share`, e o bloco do link público
   não mede — ele avisa e volta.
3. Cadastrar em Settings → Secrets and variables → Actions:

   | segredo | de onde sai |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | Project Settings → API → anon public |
   | `SONDA_A_EMAIL` / `SONDA_A_SENHA` | a conta A do passo 1 |
   | `SONDA_B_EMAIL` / `SONDA_B_SENHA` | a conta B do passo 1 |

Os dois primeiros não são segredo de verdade — já viajam dentro do bundle
que o Cloudflare publica. Entram no mesmo cadastro por serem do mesmo
assunto: quatro campos num lugar só se conferem melhor que dois aqui e
dois ali. As senhas, essas são senha.

**Se ficar como está:** o job fica amarelo para sempre e a RLS continua
sem ninguém empurrando a porta — que é exatamente onde estávamos, com a
diferença de que agora está escrito na tela.

**Reconferido em 10/09/2026, e este item continua inteiro de pé.** Não é
leitura: é a última execução do CI na `main`, a do merge do #279
([run 34380903029](https://github.com/PietroPasqual/minha-estante/actions/runs/34380903029)).
O passo "Sondar a RLS com duas contas" durou **zero segundo** e o log
traz, com os seis nomes:

```
##[warning]Faltam segredos: VITE_SUPABASE_URL VITE_SUPABASE_ANON_KEY
SONDA_A_EMAIL SONDA_A_SENHA SONDA_B_EMAIL SONDA_B_SENHA
```

Ou seja: as 42 medições nunca rodaram uma vez. O bloqueio do B2 subiu
para produção com 14 políticas costuradas **sem que a sonda tivesse
empurrado a porta nenhuma vez** — o relatório e as 16 provas do
`provar-bloqueio.sql` rodaram, e são outra coisa: rodam DENTRO do banco,
como superusuário do script, e não de fora com a chave `anon` que
qualquer pessoa tem.

**Reconferido em 07/10/2026.** O CI voltou a executar, conforme a
[atualização do item 26](#atualização-de-07102026--resolvido).
Na [execução da `main` após o merge do #334](https://github.com/PietroPasqual/minha-estante/actions/runs/37646695828),
o job `Sonda de RLS` terminou com sucesso, mas a anotação
**"A sonda de RLS NÃO rodou"** lista os mesmos seis segredos ausentes.
O impedimento continua sendo o cadastro dos segredos; o resultado verde
desse job não confirma as permissões do banco.

### 13.1 ~~O que a sonda NÃO cobre~~ — AMPLIADA em 09/09/2026

A sonda passou de **29 para 42 medições**, e o bloco do visitante cobre
agora **as 26 tabelas**, não treze. `comentarios`, `obras_notas`,
`denuncias`, `atividades`, `colecoes`, `metas`, `seguidores`,
`curtidas_atividade`, `conversas_lidas` e a `bloqueios` nova entraram.

**Todas esperam "nada", e isso foi MEDIDO, não suposto.** `midias`,
`buscas` e `em_alta` pareciam catálogo aberto e quase ficaram de fora por
dúvida. Num banco montado do zero, com as 26 tabelas semeadas e um
PostgREST de verdade na frente, o visitante recebeu lista vazia em todas
as vinte e seis — as três de catálogo têm política exigindo
`auth.uid() is not null`.

#### O que a execução real achou, e nenhuma leitura acharia

**A sonda estava quebrada.** Ela criava a obra-isca com `notes`, e essa
coluna saiu de `obras` quando as anotações foram para `obras_notas` (ver
`notas-em-tabela-propria.sql` e `notas-remover-de-obras.sql`). O
PostgREST recusa com `PGRST204`, a sonda sai com **código 2**, e o passo
que o B1 acabou de ligar ficaria **vermelho no primeiro dia** — dizendo
"a conta A não conseguiu criar a obra da sonda", que não é sobre porta
nenhuma.

Não havia como descobrir isso lendo: a sonda não tem teste, porque
testá-la com dublê seria medir o dublê. Por isso o
`supabase/sonda-local/` existe agora — Postgres do repositório,
PostgREST de verdade, só a emissão do token fingida. Cinco passos no
README de lá.

E a isca corrigida virou sonda nova: **"B lê a anotação privada de A"**,
sobre `obras_notas`. O dado mais sensível da estante estava sem sonda
desde que mudou de tabela.

#### Uma sonda sumia em silêncio

"B lê a conversa privada de A" nunca aparecia na saída. A isca é uma
mensagem de A para si mesma, e a política `"amigo pode enviar"` exige
amizade aceita — ninguém é amigo de si. O insert falhava, o `if` não
entrava, e o placar dizia "0 portas abertas" sobre uma porta que ninguém
empurrou.

Virar falha seria o alarme que mente ao contrário: dizer ABRE sobre algo
fechado. Então a sonda ganhou um **terceiro estado** — `pulou` —, que
aparece na saída, entra no resumo do fim e **não** muda o código de
saída. Medir essa de verdade pede uma terceira conta; fica registrado
aqui em vez de sumir.

#### As duas limitações registradas, consertadas

- **`try/finally`** em volta do liga-desliga do link: uma exceção no meio
  largava a conta A com o `share_enabled` errado, e a execução seguinte
  media por cima disso. Conferido rodando duas vezes seguidas.
- **Erro de rede** saía como pilha crua do Node. Agora diz o host, o
  código (`ENOTFOUND`) e o que conferir, com o código 2 que o resto do
  arquivo usa.

#### O que continua de fora

O bloco que prova **escrita** ainda ataca só `obras`. As outras 25
tabelas não recebem um `PATCH` de estranho — e agora que a leitura está
completa, é essa a próxima ampliação natural.

---

### 13.2 As duas limitações que ficam, para quem for ampliar

- A sonda **não tem `try/finally` em volta de tudo**, só do bloco do
  link. Um cancelamento do job mata o processo sem rodar nada — é por
  isso que o `cancel-in-progress: false` existe no `ci.yml`.
- Ela **deixa as duas contas no Auth**. Apagar usuário pede a chave
  `service_role`, e ela não entra aqui de propósito: uma sonda que
  carrega a chave de administrador não está empurrando a mesma porta que
  o estranho empurra.

---

## 14. ~~Os dois services que ficaram de fora do `@ts-check`~~ — FEITOS em 09/09/2026

Os dois entraram. **23 de 23 arquivos de `src/services/` estão com
`// @ts-check` e verdes**, e o `npm run typecheck` verifica o projeto
inteiro sem um erro.

| arquivo | erros ao ligar | o que eram |
|---|---|---|
| `feedService.js` | 34 | 33 de anotação + 1 `TS2339` que era o `original` **pendurado de propósito** na linha do feed, e que a consulta não traz |
| `capitulosService.js` | 105 | 90 de anotação; 15 `TS18047` num bloco só, e 7 `TS2339` do `doAniList(m) \|\| {}` |

**Os 15 `TS18047` não eram defeito, e valeu conferir um por um.** Ficam
todos entre as linhas 633 e 652 do `capitulosService`, em volta de `md` e
`al`. O código estava certo: depois das três guardas, `mdOk` e `alOk` são
os dois verdadeiros, e cada um só é verdadeiro com a fonte não nula. O
verificador é que não faz essa álgebra.

O conserto foi reescrever as três guardas numa forma equivalente que ele
acompanha — conferido nas quatro combinações da tabela-verdade, e com os
126 testes do arquivo passando. **Não foi espalhar `?.` em quinze
leituras**, que é o que teria acontecido se alguém tratasse o aviso como
defeito.

### 14.1 Três anotações minhas estavam erradas, e o verificador achou

Ligar o `@ts-check` nos dois grandes apontou três erros nas anotações
que EU tinha escrito no commit anterior — todas estreitas demais:

| onde | eu escrevi | é |
|---|---|---|
| `comCache` / `lerBusca` / `guardarBusca` | `limite: number` | `string \| number` — o `buscarCapitulos` passa `"capa"` |
| `conferirVarias` | `(feitas, total) => void` | recebe um terceiro: o nome da obra |
| `buscarCapasDe` | idem | idem |

Nenhuma quebrava nada em produção — JSDoc não roda. Mas as três estavam
**mentindo sobre o contrato**, e mentira em anotação é pior que anotação
nenhuma: a próxima pessoa confia nela.

Isso é o argumento do item inteiro em miniatura. Enquanto os arquivos
grandes ficavam de fora, ninguém conferia se as anotações dos pequenos
descreviam a verdade. Foi o arquivo que faltava que conferiu.

### 14.2 O que sobrou de fora, e por quê

Os importadores (`importers/anilist.js`, `importers/mal.js`) e o
`catalogo`/`tmdb`/`openlibrary`, que continuam sendo item próprio: falam
com APIs de FORA, e tipar o que vem de terceiro exige decidir o que fazer
quando a resposta não tem a forma prometida — trabalho de outro tipo.

Duas assinaturas de `lib/` foram anotadas sem ganhar `@ts-check`, pelo
mesmo motivo do `exportacao.js` no commit anterior: `chaveDeBusca` do
`lib/buscaCache.js` inferia `limite: number` e recusava o `"capa"` que o
service passa de verdade. Um service não se tipa sem que a dependência
imediata dele tenha assinatura sã.

---

### 14.3 De onde o item veio, em duas linhas

O `npm run typecheck` verificava **zero**. Era reproduzível em três
linhas, e a saída era `0`:

```
cd app-react
printf 'const n = 1;\nexport const x = n.naoExisteEsseMetodo();\n' > src/lib/__sonda.js
npx tsc -p jsconfig.json --noEmit; echo "saída=$?"
rm src/lib/__sonda.js
```

Ligar o `@ts-check` nos 23 arquivos de uma vez deu **250 erros**. Desses,
195 eram `TS7006`/`TS7031` — parâmetro sem `@param`, que não é defeito.
Sobravam 15 `TS18047` ("possibly null") e 11 `TS2339` ("propriedade que
não existe"), as duas classes capazes de esconder achado real.

**Conferidas uma a uma, nenhuma das 26 era defeito de comportamento.**
Todas eram limitação de inferência, e cada uma está comentada no lugar
onde mora. O que o item entregou não foi conserto de bug: foi um portão
que passa a pegar o próximo.

---

## 15. `estanteSlice.js` — declarado, e NÃO para fazer agora

Está aqui para não ser redescoberto como novidade daqui a três meses.

**Medido em 09/09/2026:** 1584 linhas, **40 ações** e 13 campos de
estado. Para comparar, o `colecoesSlice.js` tem 157.

**A dívida já estava anotada, e a anotação tinha envelhecido.** O
cabeçalho do `useStore.js` dizia *"o estanteSlice já tem 766 linhas e é
dívida anotada"*. Dobrou desde que a frase foi escrita, e ninguém
reparou — que é exatamente como uma dívida deixa de ser vista. O número
saiu de lá e veio para cá, porque comentário com número dentro envelhece
calado e lista de pendência é para ser relida.

**Não faça agora.** A hora dele é quando um item de produto precisar
mexer no slice e a navegação atrapalhar de fato. Cortar por cortar mexe
em 40 ações cobertas por teste para não entregar nada ao usuário.

**Quando a hora chegar, o padrão é o do `colecoesSlice`:**

1. sai um eixo coerente inteiro, e não "as 400 linhas de baixo";
2. a API pública de `useStore` não muda uma vírgula;
3. os cinco testes de contrato de performance passam **sem serem
   tocados**: `lib/referencias.test.js`,
   `components/__tests__/memo.test.jsx`, `store/cache-vivo.test.jsx`,
   `store/sincronizar.test.jsx` e o quinto listado no `useStore.js`.

Se algum dos cinco precisar de edição, o corte está errado — não o teste.

---

## 16. React 18.3.1 — nada bloqueia o 19, e a decisão não está escrita

O resto do projeto está na ponta (Vite 8, Vitest 4, TypeScript 7) e o
React está no 18.3.1. A pergunta é se isso é fixação deliberada.

**O que dá para medir, e foi medido em 09/09/2026:** nenhuma dependência
direta exige o 18. Todas aceitam o 19.

| pacote | versão | pede |
|---|---|---|
| `motion` | 13.1.1 | `^18.0.0 \|\| ^19.0.0` |
| `zustand` | 5.0.15 | `>=18.0.0` |
| `@testing-library/react` | 16.3.3 | `^18.0.0 \|\| ^19.0.0` |
| `react-dom` | 18.3.1 | `^18.3.1` (é o par, sobe junto) |

E o `vite.config.js` já menciona o React 19 num comentário — a divisão de
pedaços por caminho, e não por nome de pacote, foi escrita para funcionar
"também sob o React 19". Ou seja: alguém já esteve lá.

**O que eu NÃO sei:** por que ele voltou, ou por que não subiu. Não há
nada escrito no repositório, e adivinhar seria pior que perguntar.

**Se a fixação for deliberada,** escreva o motivo aqui — é a única coisa
que impede o próximo a reparar de gastar a mesma meia hora.

**Se não for,** é item próprio, com o `orcamento.json` medido antes e
depois. O React é o segundo maior pedaço do bundle (42,0 kB de 320,7 kB
gzip, no `vendor`), e o teto atual deixa 3,5 kB de folga — então a
medição não é formalidade: pode ser ela que decide.

---

## 17. ~~O PR #279~~ — MERGEADO em 09/09/2026

https://github.com/PietroPasqual/minha-estante/pull/279 — os seis itens
da auditoria (B1 a B6), a revisão de segurança que veio depois, e os dois
consertos que a primeira execução do CI exigiu. 15 commits, 57 arquivos.

**Mergeado em 09/09/2026 às 17h06 UTC**, por merge commit e não squash. A
`main` ficou em `f761d0b`, e a execução do CI que veio dele
([run 34380903029](https://github.com/PietroPasqual/minha-estante/actions/runs/34380903029))
passou nos três jobs. Conferido em 10/09/2026 pela API do GitHub:
`merged: true`, `merged_at: 2026-09-09T17:06:40Z`.

**O que o merge mudou:** só o bloqueio, que passou a existir para quem
usa o app. O resto do PR é portão de CI, tipagem e teste.

*Este item ficou seis dias dizendo "está verde e esperando merge", e o
merge tinha acontecido vinte e um minutos depois do retrato que ele
citava.* É o mesmo defeito do item 3, num item que não custava nada
conferir — e é por isso que a
[varredura](#18-a-varredura-de-10092026-o-que-foi-conferido-e-o-que-não-deu)
existe.

### 17.1 Os dois defeitos que só a primeira execução real do CI achou

Valem registro porque a causa é a mesma nos dois, e ela vai se repetir:
**o ambiente onde eu meço não é o ambiente onde o CI roda.**

**`NODE_PATH` não vale para `import()` de ESM.** O fluxo do E2E apontava
`NODE_PATH` para o `node_modules` do `app-react`; o `import()` de ESM
ignora essa variável (só o `require` do CommonJS a lê). O `varredura.mjs`
nunca dependeu disso — ele recebe o CAMINHO DO ARQUIVO em
`PLAYWRIGHT_MODULE`, e agora o E2E também.

E a primeira tentativa de reproduzir aqui **passou**, o que quase levou à
conclusão errada: existe um Playwright global nesta máquina, e ele
salvava a importação pelo terceiro caminho da lista. No runner não
existe.

**O `deno check` e o `esm.sh`.** A rede deste ambiente barra o `esm.sh`,
então a medição local resolvia o `web-push` pelo npm — onde o Deno aplica
interop de CJS sozinho. Pelo `esm.sh` os tipos vêm do `@types/web-push`,
que descreve o pacote CommonJS com `export =` (sem exportação padrão), e
o `import webpush from …` do `avisar-capitulos` vira `TS1192`.

Quem está errado não é o código nem o `esm.sh`: é a declaração, que
descreve o pacote no npm e não o que aquele endereço devolve — o `esm.sh`
converte para ESM e serve, sim, um padrão.

### 17.2 A restrição que fica no `avisar-capitulos`

**Se você mexer no import do `web-push`, mexa também no `.d.ts` ao lado.**

`supabase/functions/_compartilhado/web-push.d.ts` descreve os dois
membros que a função usa, e o import é precedido por um
`// @deno-types` apontando para ele. Isso é **type-only**: `@deno-types`
é comentário, nenhum empacotador o segue, e o que é publicado não mudou
uma vírgula.

Foi essa a saída escolhida em vez de trocar para `npm:web-push` ou
`import * as`, que consertam o tipo e **mudam o que vai para o ar numa
função que manda notificação**. Sem poder testar contra o `esm.sh` de
verdade, seria trocar um erro de tipo por um risco de push parar de sair
calado.

Se um dia der para testar contra o `esm.sh`, o import direto é mais
limpo que a declaração — e aí o `.d.ts` sai.


---

## 18. A varredura de 10/09/2026: o que foi conferido e o que não deu

O item 3 foi achado por leitura, não por sorte: ele contradiz o item 12 na
mesma página. A pergunta que ele levanta é quantos outros existem — e a
resposta só sai varrendo. Toda afirmação com data ou medição deste
arquivo foi conferida contra o estado de hoje, e o que não deu para
conferir está dito como não conferido, e não como "provavelmente ainda
vale".

**Onde a régua está:** este ambiente tem o repositório, o `git`, o `npm`
e a API do GitHub. **Não tem o banco de produção nem o painel do
Supabase.** Toda linha da tabela que fala de linhas de tabela, extensão
instalada ou Edge Function publicada é, por construção, não conferível
daqui — e nenhuma delas foi adivinhada.

| item | o que afirma | vale? | como conferi |
|---|---|---|---|
| 1 | `buscar-mangadex` v5, `verify_jwt: true`; 9 POST 200 em 02/09 | **não dá para conferir** | precisa do painel; a fonte existe em `supabase/functions/buscar-mangadex` |
| 2 | `buscar-mangaupdates` v6 e `buscar-tmdb` v4, com tempos | **não dá para conferir** | idem |
| 3 | `pg_cron` **não** instalado, e a recomendação que sai daí | **NÃO — caiu em 03/09** | o item 12 do próprio arquivo diz o contrário; corrigido neste commit |
| 4 | não existe `cron.job`, logo não há chave em texto puro | **premissa NÃO, conclusão sim** | o comando agendado está em `supabase/em-alta.sql` §6 e é chamada local, sem segredo; corrigido |
| 5 | `denunciante_id` é `not null`; o `alter` "está no documento e não foi rodado" | **parcialmente velho** | `supabase/denuncias.sql:52` confirma o `not null` no esquema escrito; desde 04/09 o `alter` tem arquivo próprio. Se rodou, não dá para saber daqui |
| 6 | 886 obras, 90 com `midia_id`, depois 130 | **não dá para conferir** | precisa do banco |
| 7 | proteção contra senha vazada desligada | **não dá para conferir** | precisa do painel |
| 8 | `rating` entrou na consulta (#219) | **vale** | `rating` está em `obrasDeVarios`, no `socialService.js` |
| 9 | duas tabelas de backup com RLS e zero políticas; `unaccent` existe | **não dá para conferir** | precisa dos advisors do painel |
| 10 | 28 perfis, 886 obras, **26 tabelas** | **a contagem de tabelas não fecha** | a `bloqueios` nasceu em 09/09, depois desta medição, e a lista da sonda tem 26 nomes *com ela dentro*. Anotado no item |
| 11 | 8 chaves estrangeiras sem índice, 15 índices sem uso | **não dá para conferir** | precisa dos advisors |
| 12 | os seis SQL rodaram; `pg_cron` agendado `7 * * * *` | **vale, e é ele que derruba o 3** | é a afirmação mais nova das duas, e casa com o `em-alta.sql` §6 |
| 12.1–12.3 | contagens de mídias, duplas e as quatro obras | **não dá para conferir** | precisa do banco |
| 12.4 | bloqueio rodou em produção; *"o app ainda não"* | **a última frase venceu** | o PR #279 foi mergeado em 09/09 17h06 UTC; corrigido |
| 12.5, 12.6 | o que o bloqueio não alcança e os dois furos | **vale** | é registro de raciocínio, não medição datada; o código citado está no ramo já mergeado |
| 13 | a sonda espera seis segredos e não mede nada | **VALE, e agora com prova** | o log do job na última execução da `main` lista os seis como ausentes, e o passo durou zero segundo |
| 13.1 | a sonda foi de 29 para 42 medições, 26 tabelas | **vale** | `TABELAS` em `supabase/sondar-rls.mjs:195` tem 26 nomes, `bloqueios` incluída |
| 14 | 23 de 23 services com `@ts-check`, `typecheck` sem erro | **vale** | `ls src/services/*.js \| grep -v test \| wc -l` dá 23; `grep -l '@ts-check'` dá 23; `npm run typecheck` limpo |
| 15 | `estanteSlice.js` com 1584 linhas, 40 ações; `colecoesSlice` com 157 | **vale, exato** | `wc -l` dá 1584 e 157; a contagem de ações dá 40 |
| 16 | React 18.3.1, e nenhuma dependência exige o 18 | **vale, exato** | os `peerDependencies` instalados: `motion` e `@testing-library/react` aceitam `^18 \|\| ^19`, `zustand` aceita `>=18` |
| 17 | "está verde e esperando merge" | **NÃO — mergeado em 09/09** | API do GitHub: `merged: true`, `merged_at: 2026-09-09T17:06:40Z`. Corrigido |

**Três afirmações estavam falsas** (3, 4 e 17), **uma não fecha** (a
contagem de tabelas do 10) e **uma envelheceu pela metade** (o ponteiro
do 5). As três falsas têm a mesma forma: nenhuma estava errada quando foi
escrita, e nenhuma foi rebatida — as três foram **deixadas para trás por
um fato mais novo que não sabia que elas existiam**. É esse buraco que a
seção de [premissas](#premissas--os-fatos-em-que-os-outros-itens-se-apoiam)
fecha, e é ele que o `pendente-conferivel.test.js` guarda.

**Nove itens não deram para conferir daqui, e todos pelo mesmo motivo:**
falam do banco ou do painel. Eles não foram marcados como válidos por
comodidade — estão na coluna dizendo que não sei. A diferença entre "não
vale" e "não conferi" é a diferença entre este arquivo servir e não
servir.


---

## 19. A retenção da tabela `erros` está escrita e espera uma execução

`supabase/erros-retencao.sql`, novo. Só o dono roda: a tabela `erros`
não tem política de SELECT — de propósito, e o `erros.sql` explica —,
então ela só se lê pelo editor SQL do painel, que roda como dono.

**O que trava:** rodar o arquivo. Ele é idempotente e tem três seções.

| seção | o que faz | precisa de decisão? |
|---|---|---|
| 0 | conta as linhas e os erros distintos | não, mas o resultado decide o resto |
| 1 | agenda a faxina dos 90 dias no `pg_cron` (`23 4 * * *`) | não |
| 2 | cria a view `erros_resumo` | não |
| 3 | um teto de escrita por hora, **NÃO aplicado** | sim, e depende do número da seção 0 |

A seção 1 é a que fecha o defeito de verdade: a faxina existia só como
comentário no `erros.sql`, e comando que alguém precisa lembrar de rodar
é comando que não roda. Até 03/09 não havia alternativa — não havia
agendador. Agora há (ver a
[premissa do `pg_cron`](#premissas--os-fatos-em-que-os-outros-itens-se-apoiam)).

**O que fica aberto de propósito:** a escrita continua sem teto de
linhas. A política é `for insert with check (true)`, sem login, e isso é
a decisão certa — erro na estante pública acontece com quem não tem
conta. O limite de 20 é do cliente (`observadorService.js:23`), que é
justamente quem um script ignora: cada LINHA é limitada pelo
`erros_tamanho_check`, a CONTAGEM não é limitada por nada, e retenção de
90 dias não fecha isso.

O gatilho que fecharia está escrito na seção 3 e foi rodado num Postgres
descartável (ele para em 500 na janela de uma hora, descartando em
silêncio). **Não foi aplicado** por dois motivos: não há medição que o
justifique enquanto a seção 0 não rodar, e ele silencia o relator
exatamente quando ele mais serve — um defeito novo em produção gera
muitos erros ao mesmo tempo, e isso é indistinguível de um flood pela
contagem.

**Se ficar como está:** a tabela cresce sem faxina e sem ninguém
olhando, que é onde estávamos — com a diferença de que agora o arquivo
existe e a faxina é uma execução, não um lembrete.

### 19.1 A seção 0 foi medida em 22/10/2026, e o resto não rodou

```
linhas | erros_distintos | mais_antigo | mais_recente | fora_da_retencao
27     | 21              | 08/08/2026  | 01/10/2026  | 0
```

Vinte e sete linhas. Com esse número, o teto da seção 3 continua sem
justificativa — é o caso "se devolver algo como quatro linhas, NÃO rode"
que o próprio arquivo descreve. A faxina ainda não tem o que apagar: a
primeira linha passa dos 90 dias em 06/11/2026.

As seções 1 e 2 **não estão aplicadas**: em produção não existe o job
`erros-faxina-diaria` nem a view `erros_resumo`. O assistente tentou
aplicá-las em 22/10/2026 pelo conector do Supabase e a tentativa parou no
modo de permissão da sessão dele — não no banco. Falta colar as duas
seções no editor SQL do painel (ou liberar a escrita para a sessão).

---

## 20. ~~O número da meta não diz de quê~~ — DECIDIDO e FEITO em 10/09/2026

O `functions/previa.js` recusa somar capítulos no cartão do link, e
escreve o motivo: *"o total de capítulos misturaria capítulo, episódio e
minuto num número só — é o mesmo defeito que o ranking.js carrega e tem
anotado. Um número que mente não fica melhor por estar num cartão
bonito."*

O princípio está escrito. Isto é o levantamento de onde ele vale e onde
não vale, e o que a decisão fez com cada superfície.

**Decidido pelo dono em 10/09/2026: C onde o tipo está na mão, A onde não
está** — a recomendação da 20.3. A opção B (normalizar por peso) foi
recusada, e o levantamento inteiro fica abaixo porque é o argumento dela.

| superfície | o que ficou |
|---|---|
| quadro "Cap. lidos" | **C** — virou "Lidos", e mostra `210 cap. · 130 ep.` |
| 5 conquistas | **A** — só a frase, e o motivo está na 20.4 |
| meta semanal | **A** — 5 strings, o número não mudou |
| gráfico por semana | **A** — virou "Progresso por semana" |

### 20.1 Todas as superfícies que somam entre tipos

Nove, e só quatro têm o defeito. As outras cinco já estão certas, e vale
saber quais para não "consertar" o que já foi consertado.

| | superfície | onde | de onde vem o número | o tipo está disponível ali? |
|---|---|---|---|---|
| 1 | **Meta semanal** — `12 / 30`, "faltam N capítulos", o toast e os `aria-label` | `features/estante/MetaBar.jsx`, `lib/meta.js`, tabela `metas` | soma crua de `delta` | **não** — `registrarLeitura(qtd)` recebe só a quantidade. O `ajustarLeitura(obraId, delta)` tem o id, então o tipo é alcançável no store, mas hoje não é passado |
| 2 | **Conquistas** — 5 delas, "100/500/1000/2500/5000 capítulos lidos" | `lib/conquistas.js:361` (`totalCaps`) | `obras.reduce((s, it) => s + it.chapter)` | **sim, ali mesmo** — a soma é sobre `obras`, e cada obra tem `.tipo` |
| 3 | **Estatísticas**, o quadro "Cap. lidos" | `features/stats/StatsModal.jsx:65` | o mesmo `totalCaps` | **sim** — mesma origem |
| 4 | **Estatísticas**, o gráfico "Capítulos lidos por semana" | `StatsModal.jsx:78`, `leiturasPorSemana()` | soma de `leituras.delta` | **não** — `leituras` é `{obra_id, delta, created_at}`; o tipo só sai de uma junção com `obras.tipo` |
| 5 | Ranking dos amigos, a **ordenação** | `lib/ranking.js:17` (`caps`) | soma crua | sim, mas é DE PROPÓSITO: ela ordena e não é exibida, e já está anotado no arquivo |
| 6 | Ranking dos amigos, a **coluna exibida** | `lib/ranking.js:18` (`totalLido`) | separado por unidade | ✅ já resolvido |
| 7 | Prévia do link compartilhado | `functions/previa.js` | conta obras e "lendo", nunca capítulos | ✅ recusou de propósito |
| 8 | Estante pública, lista pública e o total da pasta | `EstantePublica.jsx:114`, `ListaPublica.jsx:101`, `Estante.jsx:246` | `totalLido` | ✅ já separado por unidade |
| 9 | Marcos e sequência | `lib/marcos.js` | **dias consecutivos** | ✅ não mistura nada — ver abaixo |

**O enunciado do item errou num ponto, e a medição é esta.** Ele diz que
"o `marcos.js` também não distingue". O `marcos.js` não tem o que
distinguir: as três funções dele (`marcoDe`, `nivelDe`,
`progressoDoMarco`) recebem `dias`, e quem as alimenta é
`calcularStreak(leituras).atual` (`estanteSlice.js:874`) — dias
consecutivos em que houve leitura. Um dia em que se viu um episódio e um
dia em que se leu um capítulo são os dois um DIA; a unidade é a mesma e
não há mistura. Ele fica fora deste item.

**E metade do trabalho já está feita e escondida.** `lib/helpers.js` tem
`somaPorUnidade`, `totalLido` e `totalLidoDeTipos`, que agrupam por
`TIPOS[tipo].unidade` e devolvem "210 cap. · 130 ep.". Foram escritos
para a pasta, a estante pública e o ranking, com o mesmo argumento deste
item. Eles já vão no bundle.

### 20.2 As opções, com o preço de cada uma

**A — assumir a mistura no rótulo.** "30 por semana" em vez de "30
capítulos por semana"; "5000 itens lidos"; o quadro vira "Lidos".

- *Bundle:* zero. São strings, e nenhuma nova.
- *Migração:* nenhuma. Nenhum dado muda.
- *O que muda para quem já usa:* nada, além da palavra. O número na tela
  é o mesmo amanhã.
- *O que conserta:* o número para de mentir sobre O QUE conta.
- *O que não conserta:* um filme de duas horas continua valendo 1, igual
  a um capítulo.
- *Onde dói:* na meta são 5 strings no `MetaBar.jsx`; nas conquistas são
  5 `desc`, e mexer em texto de conquista mexe no que alguém já
  desbloqueou.

**B — normalizar por peso.** Um filme vale N capítulos, um episódio vale
M, e tudo vira uma moeda só.

- *Bundle:* pequeno, uma tabela de pesos.
- *Migração:* a pior das três. `metas.lidos` e `leituras.delta` estão
  gravados em unidade CRUA, então toda semana passada teria de ser
  recalculada — e não dá para todas: `leituras` cascateia com a obra
  (`leituras_obra_id_fkey ... on delete cascade`), então o que foi
  apagado levou o histórico junto, e `obra_id` é anulável.
- *O que muda para quem já usa:* **o placar dela**. Uma pessoa que vê
  4.800 hoje pode ver 9.000 ou 2.100 amanhã, e conquista desbloqueada
  pode passar a caber ou deixar de caber.
- *E o peso é arbitrário.* Quantos capítulos vale um filme? Não há
  resposta medível, e uma escolha sem medição vira número que mente com
  mais convicção — que é o oposto do princípio deste item.

**C — contar por tipo e mostrar separado.** "18 cap. · 12 ep.", como o
ranking e a pasta já fazem.

- *Bundle:* quase zero — `somaPorUnidade` e `totalLidoDeTipos` já vão no
  bundle e fazem exatamente isto.
- *Nas superfícies 2 e 3, o custo é quase nulo:* a soma é sobre `obras`,
  o `.tipo` está ali, e a função de formatar existe. Sem migração
  nenhuma.
- *Na superfície 1 (a meta), o custo é real:* o `ajustarLeitura` teria de
  receber o tipo, o `meta:progresso` do `localStorage` viraria por
  unidade, e a tabela `metas` (hoje `{user_id, alvo, semana, lidos}`,
  um escalar) precisaria de colunas — migração. E abre uma pergunta de
  produto que não existia: se o progresso é por unidade, o ALVO também
  é? "30 capítulos e 10 episódios por semana" é mais honesto e bem mais
  chato de configurar do que "30".
- *Na superfície 4 (o gráfico), o custo é o histórico:* o tipo só sai de
  uma junção com `obras.tipo`, e ela tem três buracos — linha com
  `obra_id` nulo nunca tipa; obra apagada levou as leituras dela; e obra
  RETIPADA (mangá que virou anime) retipa todo o passado dela de uma vez.

### 20.3 O que eu recomendaria, se a decisão fosse minha

**C onde o tipo já está na mão, A onde ele não está.** Ou seja:

- conquistas e o quadro "Cap. lidos" (2 e 3) passam a "18 cap. · 12 ep."
  — custo perto de zero, sem migração, e é a forma que o app já usa em
  quatro telas;
- meta e gráfico (1 e 4) trocam só o rótulo — nada de migração, nada de
  placar mudando.

Isso fecha a distância entre o princípio escrito e a prática em duas das
quatro superfícies pelo preço de strings, e nas outras duas troca uma
mentira por uma imprecisão declarada. **B fica fora**, e não por preço:
ele é a única opção que muda o número que a pessoa já viu, e o peso que
ele exigiria não tem como ser medido.

### 20.4 O que a implementação achou, e que muda uma das quatro

**As conquistas ficaram em A, e não em C, embora o tipo esteja na mão
delas.** Isso contraria o critério da 20.3, e o motivo é que ele não
cabe num limiar.

As cinco testam `totalCaps >= N`. Passar esse `test` a contar por unidade
**trancaria de volta conquista que alguém já abriu** — quem chegou aos
500 com episódio de anime perderia a medalha. É exatamente o estrago
pelo qual a opção B foi recusada, entrando por outra porta. Uma conquista
aberta não fecha.

Então nelas o `test` não mudou uma linha, e o que mudou foi a frase.
Guardado por teste: um acervo só de anime continua destravando as de 100
e 500, e nenhuma das cinco pode voltar a dizer "N capítulos lidos".

**E o pior caso não era o episódio, era o MINUTO.** `TIPOS.filme` conta
em minuto, e `totalCaps` soma `chapter` cru — então **um filme de duas
horas valia 120** no quadro de estatísticas e nas conquistas, mais que a
maioria dos mangás inteiros de uma estante. O levantamento tinha tratado
a mistura como capítulo-versus-episódio, que é uma distorção de escala
pequena; a de minuto é de outra ordem. Há teste cobrando que 12 + 120
nunca mais vire 132.

**O que NÃO mudou, e é o ponto:** nenhum número que alguém já viu na tela
mudou de valor. A meta continua no mesmo lugar, as conquistas abertas
continuam abertas, e o quadro só passou a dizer de quê.


---

## 21. As obras já marcadas como Finalizado que ficaram no meio

`supabase/finalizadas-no-fim.sql`, novo. Só o dono roda, no editor SQL
do painel.

**O defeito.** Até o `completarProgresso` existir, marcar uma obra como
Finalizado gravava só o status — o número ficava onde a pessoa parou de
clicar no `+`. Relato do dono, nas palavras dele: "fica no capítulo 1 ou
minuto 1". Este arquivo é para as que já existem.

**Correção de 10/09/2026:** esta seção dizia "o app novo não cria mais
essas linhas" quando o formulário ainda criava — ele sempre manda
`chapter` junto, e a guarda 2 do `completarProgresso` lia isso como
decisão da pessoa. Uma revisão adversarial pegou, e os três caminhos
estão cobertos agora: card e lote saltam com Desfazer, o formulário
preenche o campo à vista no clique do chip.

**Por que não é cosmético:** várias telas leem o NÚMERO e não o status —
a soma da estante, o quadro "Lidos", o ranking dos amigos e a prévia do
link. Uma obra terminada valendo 1 capítulo puxa todas elas para baixo,
para a pessoa e para quem vê o ranking dela.

**A regra, e as três condições precisam valer juntas:**

| condição | por quê |
|---|---|
| `status = 'finalizado'` | a pessoa JÁ afirmou que terminou; o arquivo não decide isso por ninguém |
| `last_chapter > 0` | sem total não existe "o fim" — manhwa em lançamento fica como está |
| `chapter < last_chapter` | quem está em 210 de 206 não é rebaixado; o total vem de API que atrasa |

**Isto muda dado de outras contas, e vale dizer em voz alta.** É a mesma
linha que o item 20 não atravessou, onde a normalização por peso foi
recusada por mudar o placar de alguém. A diferença que sustenta este
arquivo: lá o app inventaria uma conversão que ninguém pediu; aqui a
pessoa já disse "terminei", e o número é que contradizia a afirmação
dela.

**O que ele NÃO faz:** não escreve em `leituras` nem em `metas`. Uma
linha por capítulo somado jogaria o acervo de todo mundo na meta desta
semana e no gráfico "Progresso por semana". Terminar de catalogar não é
ler agora — mesma decisão do lado do app, e lá presa por teste.

**Rodado num Postgres 16 montado do zero** pelo `instalacao/instalar.sh`,
com as seis situações semeadas. O resultado, linha a linha:

| obra semeada | de | para |
|---|---|---|
| capítulo 1 de 357 | 1 | **357** |
| filme no minuto 1 de 128 | 1 | **128** |
| manhwa sem total, em 88 | 88 | 88 (intocada) |
| anime em 210 de 206 | 210 | 210 (não rebaixa) |
| já em 150 de 150 | 150 | 150 |
| em "lendo", 3 de 300 | 3 | 3 (não é finalizado) |

Segunda execução: `UPDATE 0` — idempotente por construção. `leituras` e
`metas` continuaram vazias.

**Se ficar como está:** o app novo para de criar o problema, e as linhas
antigas seguem contando errado nas quatro telas acima.

## 22. ~~"Sair de todos os outros aparelhos"~~ — APROVADO e FEITO em 15/09/2026

Veio com a reorganização da aba Configurações (índice + seis painéis,
na organização da tela do X). O X tem "Aplicativos e sessões"; o
espelho aqui seria um botão no painel **Segurança**: "Sair de todos os
outros aparelhos", com `supabase.auth.signOut({ scope: "others" })`
numa função nova do `perfilService.js`, confirmação pelo `Modal.jsx` e
toast de resultado.

**Aprovado pelo dono do projeto em 15/09/2026, no mesmo dia, e
implementado.** O que entrou:

| peça | onde |
|---|---|
| `sairDosOutrosAparelhos()` — `signOut({ scope: "others" })` | `services/perfilService.js`, com teste do escopo e do erro |
| botão "Sair de todos os outros aparelhos", abaixo da senha | `features/perfil/config/PainelSeguranca.jsx` |
| confirmação pelo `Modal.jsx`, com o custo escrito nela | idem — o texto diz que o que ficou sem internet nos outros só entra depois de entrar de novo lá, e que este aparelho continua |
| toast com o prazo ("em até uma hora") e o erro traduzido por `lib/erroAuth.js` | idem |
| termo de busca ("aparelhos", "sessões", "dispositivos"…) | `features/perfil/config/termos.js` |
| a fila sobrevive à sessão derrubada e sai no login seguinte | `lib/fila-sessao-revogada.test.js` |
| a tela: nada sai sem confirmar, erro não vira "feito" | `features/perfil/__tests__/config-outros-aparelhos.test.jsx` |

Dos três itens "que precisariam ir junto", listados abaixo no texto
original, o **1** e o **3** entraram. O **2** — o `setUser` distinguir
"sessão revogada de fora" de "token venceu" — **não entrou, e não é
esquecimento**: o Supabase entrega os dois casos como o mesmo evento
`SIGNED_OUT`, sem motivo, e o app não tem de onde tirar a diferença. A
tela de entrada continua sem dizer por que a pessoa caiu nela. O que
sobra desse item é a confirmação dizendo o custo ANTES, que é o 1.

Uma imprecisão do texto original, corrigida aqui: ele dizia que o
outro aparelho "vai tentar enviar quando voltar, receber 401". A ordem
é outra — o access token dele continua valendo até vencer (uma hora,
no máximo); é a **renovação** que falha, e aí vem o `SIGNED_OUT`. Por
isso o toast diz "em até uma hora", e não "agora".

**Se ficar como está:** o botão existe e faz o que promete. O custo
descrito abaixo continua verdadeiro — é o custo aceito, não um custo
removido.

---

O texto de 15/09, antes da decisão, fica como estava (regra deste
arquivo):

**Não foi implementado, de propósito.** O desenho mandava parar e
descrever o impacto antes — e o impacto não é cosmético:

- **A fila offline dos outros aparelhos perde a sessão.** O `lib/fila.js`
  guarda, por conta, as escritas feitas sem internet e as envia quando a
  rede volta — com o token daquele aparelho. Um `signOut` de escopo
  `others` revoga esses tokens no servidor: o aparelho que estava
  offline com três capítulos marcados vai tentar enviar quando voltar,
  receber 401, e o `setUser` de lá vai tratar como sessão expirada. A
  fila é DA CONTA (não do aparelho), então ela não some — mas fica
  esperando um login que a pessoa não sabe que precisa fazer, e até lá
  aquelas escritas não existem no banco.
- **Nenhum aviso chega ao outro aparelho.** O app não tem canal para
  dizer "sua sessão foi encerrada de outro lugar"; a pessoa descobre
  quando a tela de entrada aparece.
- **É o único lugar do app que mexe em OUTRA sessão.** Sair da conta
  hoje é sempre local (`sairComSeguranca`), e é ele que esvazia a fila
  antes — ver o cabeçalho do `lib/fila.js`. O escopo `others` não passa
  por esse caminho em aparelho nenhum.

**O que precisaria ir junto, se a decisão for sim:**

1. a confirmação dizer, com todas as letras, que o que estava sem rede
   nos outros aparelhos só entra depois de entrar de novo lá;
2. o `setUser` (authSlice) distinguir "sessão revogada de fora" de
   "token venceu", para a tela de entrada dizer o motivo certo;
3. um teste no `fila-*.test.js` cobrindo a fila que sobrevive a um 401
   e é enviada depois do login seguinte.

**Se ficar como está:** nada quebra. Quem precisa derrubar uma sessão
esquecida num computador emprestado troca a senha em Segurança — o
Supabase invalida os refresh tokens dos outros aparelhos na troca, o que
já é, na prática, o mesmo efeito com um passo a mais.

**Argumento considerado e descartado (15/09/2026):** implementar "só o
botão" e deixar os três itens acima para depois. Caiu porque o botão
sozinho é o caso ruim inteiro: revoga a sessão de quem está offline sem
dizer nada a ninguém.

---

## 23. ~~A anotação escolhida aparece no perfil~~ — RODADO, e o "33" é esperado

`supabase/notas-no-perfil.sql`, novo. **Só o dono roda**, no editor SQL
do painel. Aditivo, idempotente, sem `update` em linha nenhuma.

**O que o app já tem, e o que falta.** O código está publicado: o
formulário da obra mostra "Mostrar esta anotação no meu perfil" embaixo
do campo de Anotações, e a estante do amigo desenha o texto que chegar.
O que falta é o banco saber da marca — até rodar o SQL, a coluna
`obras_notas.publica` não existe e a `estante_do_perfil` não devolve a
anotação.

**Enquanto não rodar, nada quebra**, e isso foi construído de propósito:
a leitura cai para "texto sim, marca não" e a gravação tenta de novo sem
a coluna (`colunaPublicaAusente`, no `estanteService.js`). O sintoma é a
marca não grudar — some ao reabrir a obra —, e nenhuma anotação aparece
para ninguém. Sem o tratamento, o PostgREST recusaria a consulta inteira
(42703) e a estante abriria sem NENHUMA anotação, que é bem pior.

**O que o arquivo faz, e o que recusa fazer:**

| faz | não faz |
|---|---|
| acrescenta `publica boolean not null default false` à `obras_notas` | não abre a tabela: as quatro políticas continuam sendo só do dono |
| reescreve a `estante_do_perfil` com uma coluna `nota`, vinda de um join filtrado por `publica` | não toca na `estante_publica` — o link `?share=` anônimo segue sem anotação |
| devolve os grants fechando para o `anon` | não roda `update` nenhum: nenhuma anotação existente é publicada |

**A decisão de desenho, e ela é de privacidade.** A marca é POR OBRA, e
não uma chave da conta. Toda anotação que já está no banco foi escrita
sob a promessa de que ninguém mais leria — o cabeçalho do
`notas-em-tabela-propria.sql` diz o que costuma haver ali. Uma chave
única transformaria um toque em publicação retroativa de tudo, e um
toque por engano não teria desfazer que valesse: o que foi lido, foi
lido. Com a marca por obra, publicar é sempre um ato sobre um texto que
a pessoa está olhando na hora.

**Ordem:** depois do `estante-visivel.sql`, e isso não é preferência.
Aquele arquivo CRIA a `estante_do_perfil`; este a reescreve. Rodar fora
de ordem faria a versão de lá entrar por cima, e a anotação marcada
nunca sairia do banco — sem erro nenhum, que é o pior jeito de falhar.
Já registrado no `instalacao/ordem.txt`, no passo 8.6.1.

**Rodado, e a linha 4 saiu 33 — leia isto antes de estranhar o número.**

O relatório do arquivo dizia que a linha 4 ("anotacoes publicadas neste
banco") "tem de sair zero", partindo da premissa de que esta seria a
PRIMEIRA vez que a coluna nasce neste banco. A premissa estava errada:
a coluna e a função já existiam antes desta execução, criadas por uma
sessão anterior (a que fez os PRs #292–#294, o botão "Mostrar esta
anotação no meu perfil" e o "marcar todas de uma vez"). O `add column
if not exists` desta rodada foi um no-op, e o 33 é o uso real acumulado
desde que o recurso ficou no ar — confirmado com o dono da conta.

**Por que dá para confiar nesse número, e não é sinal de vazamento.**
Os dois caminhos de escrita em `estanteService.js` — `salvarNota` (uma
por vez) e `marcarTodasAsNotas` (o botão de marcar todas) — detectam a
ausência da coluna (`colunaPublicaAusente`, pelo erro 42703) e os DOIS
se recusam a persistir `publica: true` sem ela: um descarta o campo e
grava só o texto, o outro nem tenta e lança `ColunaPublicaAusente`. Não
existe caminho no código que grave a marca com a coluna ausente — então
as 33 só puderam ter sido escritas depois de a coluna já existir, o que
prova que ela é anterior a esta execução, e não um efeito colateral
dela.

**As outras seis linhas do relatório vieram `ok`**, inclusive
`obras_notas continua so do dono` e `estante_do_perfil fechada para
anon`: a marca é pública só para quem já podia ver a estante, e o link
`?share=` continua sem a anotação. Nada muda essas duas.

**Não há reversão a fazer.** `update ... set publica = false` só cabe
se alguém tivesse marcado por engano — não é o caso aqui.

---

## 24. ~~A personalização da estante espera o `aparencia-perfil.sql`~~ — RODADO em 16/09/2026

**Rodado por você no painel, em 16/09/2026.** O relatório do fim veio com
as quatro linhas verdes: `cor_destaque` e `destaques` criadas, o título
preso à lista de conquistas, e o `anon` podendo chamar a
`aparencia_publica`. Nenhum título foi apagado — `ja_escolheram_cor` e
`ja_montaram_vitrine` vieram 0, que é o esperado enquanto o app novo não
está no ar.

**O banco está pronto e o app antigo continua funcionando.** As três
colunas são anuláveis e nulo quer dizer "como era antes": quem abrir o
site hoje, com o código que está em produção, não vê diferença nenhuma.
A personalização aparece quando o ramo
`claude/estante-personalizacao-fase-1-omjnc6` for publicado.

**O que continua aberto** é só o parágrafo da conquista desbloqueada, e
ele não depende de execução nenhuma — está logo abaixo, no texto
original do item, que fica como registro.

---

<details>
<summary>O item como estava antes de ser rodado</summary>


`supabase/aparencia-perfil.sql`, novo. Só você roda, no editor SQL do
painel. **Leia o resultado do primeiro `select` antes de seguir** — o
passo 1.2 apaga dado.

**O comando, e são DUAS coladas.** O editor do painel mostra o resultado
do último comando e só dele (está escrito no `previa-do-link.sql`, que
pagou para descobrir), então colar o arquivo inteiro de uma vez faria o
`select` que conta os títulos a apagar sumir atrás do relatório do fim —
o aviso chegaria depois do estrago.

```
1ª  Painel › SQL Editor › cole SÓ o bloco entre as linhas
    `=== CORTE ===` da seção 1.1 › Run › leia o número
2ª  Painel › SQL Editor › cole o arquivo inteiro › Run
```

Quem colar tudo de uma vez mesmo assim não fica sem a informação: a
seção 1.2 avisa por `raise notice` quantas linhas zerou. Ela só chega
depois, e é por isso que a primeira colada existe.

Ou, do terminal, com a URL do banco:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/aparencia-perfil.sql
```

**O que ele faz, em três partes:**

| parte | o que muda |
|---|---|
| 1 | `perfis.titulo` passa a aceitar só nome de conquista (ou nulo), com um CHECK |
| 2–3 | nascem `perfis.cor_destaque` e `perfis.destaques`, anuláveis, com as travas de cada regra |
| 5 | nasce a `aparencia_publica(share uuid)`, que o link `?share=` chama |

**A parte 1 MUDA DADO, e é a única que muda.** Título fora da lista de
conquistas vira nulo — que é o padrão, "Leitor". O passo 1.1 conta e
LISTA quantos perfis serão afetados **antes** de o 1.2 gravar, no estilo
do passo 1 do `finalizadas-no-fim.sql`, justamente para você poder
desistir. Num banco onde ninguém escreveu na API à mão isso é zero
linha: o app só oferece nome de conquista.

**Por que a trava do título entrou agora, e não é adiável.** Até esta
entrega o título só aparecia para o próprio dono, e validar a lista no
navegador (`lib/titulos.js`) bastava. Agora ele aparece **em cada card do
feed de outras pessoas** — e `perfis` aceita update de quem tem a
sessão, com a chave anon que está no bundle. Sem o CHECK, qualquer um
grava o texto que quiser e o exibe na tela de quem nunca pediu para ver.

**Se ficar como está:** o app **não quebra**, e isso foi testado nos dois
sentidos.

- A tela de configuração mostra "A personalização precisa da migração do
  banco (supabase/aparencia-perfil.sql)" em vez de "erro ao salvar" —
  mesmo caminho que o `TituloCard` já usava.
- O feed, a lista de amigos e o perfil abrem normalmente, sem selo e sem
  cor: o `nomesDe` reconhece o 42703 e desiste **da coluna que o banco
  nomeou**, mantendo as outras.
- A estante pública abre igual à de hoje: a `aparencia_publica` não
  existe, o serviço devolve nulo, e a tela desenha o de sempre.

**O que continua aberto depois de rodar,** e é decisão consciente: o
banco confere que o título é o nome de uma conquista que EXISTE, e não
que a pessoa a DESBLOQUEOU. Conferir isso exigiria reescrever em SQL as
43 regras de `lib/conquistas.js` (sequência, hora da leitura, grupos,
amigos, metas) — uma segunda implementação das estatísticas, que vai
divergir da primeira. O risco que sobra: dá para se atribuir um título
não ganho, sempre dentro da lista fechada. O que **não** dá mais é
escrever texto livre no nome de quem quer que seja, que era o furo de
verdade. Do lado do dono nada muda: o `tituloEmUso` recalcula a cada
desenho e cai no padrão quando o título não vale mais.

**Efeito colateral que vale registrar:** quem VISITA um perfil não tem
como recalcular as estatísticas de outra pessoa, então o selo que ele vê
é o valor guardado. Um título que deixou de valer continua aparecendo
para os outros até o dono abrir o próprio app — onde o recálculo o
derruba. A alternativa seria recalcular no banco, que é o parágrafo
acima.

**Conferido num Postgres 16 descartável** montado pelo
`instalacao/instalar.sh` desta mesma árvore: o arquivo roda limpo, roda
duas vezes sem reclamar, e as quatro travas recusam o que devem (cor
fora da paleta, cinco destaques, destaque repetido, título inventado)
aceitando o que devem. O `instalacao/provas.sql` ganhou esses casos mais
a prova de que a conta B não pinta o perfil de A — e passa.

</details>

---

## 25. ~~O orçamento do bundle está vermelho~~ — FECHADO em 16/09/2026: teto subido e a régua ganhou o segundo número

**Resolvido pela metade, em 16/09/2026.** O teto subiu de 332.000 para
348.000 bytes, a seu pedido e depois da investigação abaixo — o
`orcamento.json` carrega o `por_que_subiu_para_348000` com as três
medições. `npm run orcamento` está verde, com 7,4 kB de folga.

**E a segunda metade foi fechada no mesmo dia.** O `orcamento.js` passou
a medir e imprimir também o que o navegador baixa ao ABRIR — os
`/assets/*.js` e `*.css` que o `index.html` referencia. O relatório
agora sai assim:

```
Bundle em 334,2 kB (gzip -9); teto de 339,8 kB, sobram 5,6 kB.
Destes, 238,4 kB é o que o navegador baixa ao ABRIR (9 arquivos); o resto é pedaço adiado.
```

**O segundo número NÃO reprova nada, e isso é decisão.** Um segundo teto
seria uma segunda decisão, e ela não foi tomada — escolher o valor é
seu. Ele informa; quem decide é gente. E por não travar, ele ganhou
teste próprio (`scripts/orcamento.test.js`): número que não reprova é
número que ninguém percebe quando quebra, e uma extração que parasse de
achar os arquivos o zeraria em silêncio, com o relatório passando a
dizer que o app não baixa nada.

**O que continua aberto, se você quiser:** pôr um teto sobre a entrada
também. Aí a trava passaria a cobrar a coisa que mais importa, e não só
a que é mais fácil de somar.

O texto abaixo é o do item como estava, e fica: a decisão foi tomada
sobre ele.

---

`npm run orcamento` falhava na `main` e nesta entrega. Era decisão sua:
subir o teto, ou cortar peso. Eu não subi por conta própria — o
`app-react/orcamento.json` diz, no próprio corpo, que subir o teto "tem
de ser uma linha visível no diff, com o motivo no commit que a sobe", e
o motivo principal não era meu.

**As medições, todas com `npm run build && npm run orcamento` nesta
árvore, gzip nível 9:**

| commit | bundle | teto | situação |
|---|---|---|---|
| `7422889` (PR #285) | 323,4 kB | 324,2 kB | ✅ passava, com 0,8 kB de folga |
| `d59c284` (PR #290) | 328,1 kB | 324,2 kB | ❌ estourou em 3,9 kB |
| `6cb5303` (PR #291, a `main` de hoje) | 328,3 kB | 324,2 kB | ❌ estourou em 4,1 kB |
| esta entrega | 332,5 kB | 324,2 kB | ❌ estourava em 8,3 kB |
| **o teto novo, de 16/09** | 332,5 kB | **339,8 kB** | ✅ passa, com 7,4 kB de folga |

Ou seja: **o teto foi rompido pelo PR #290** ("Reorganiza Configurações
em índice e painéis"), que gastou 4,7 kB, e ninguém reparou. A
personalização acrescenta outros 4.534 bytes (4,4 kB) por cima.

**Por que carregar o painel de forma adiada não resolve.** Foi a
primeira coisa que tentei, e a régua não mede isso: o `orcamento.js`
soma **toda** a pasta `dist/assets`, pedaço adiado incluído — o
cabeçalho dele explica por quê ("ninguém baixa os 29 arquivos de uma
vez" é dito como ressalva, não como desconto). O painel já viaja no
pedaço do Perfil, que já era adiado.

### O que o #290 engordou, medido (16/09/2026)

Não há duplicação nem acidente: são 4,8 kB de código de recurso, e quase
tudo num pedaço ADIADO.

| pedaço | antes | depois | diferença |
|---|---|---|---|
| `Perfil.js` | 21,8 kB | 24,9 kB | **+3,1 kB** |
| `useStore.js` | 32,7 | 33,1 | +0,4 |
| `index.css` | 22,1 | 22,6 | +0,4 |
| `perfil.css` | 3,1 | 3,5 | +0,4 |
| `index.js` | 39,1 | 39,5 | +0,4 |

São os seis painéis, o índice, o `termos.js` (171 linhas de índice de
busca) e o `useSalvarConta.js`. É uma tela de Configurações inteira
reorganizada — o preço parece caro porque a régua o cobra por inteiro,
e não porque alguém foi descuidado.

### E a medição que muda a conversa

O `dist/assets` inteiro não é o que alguém baixa. Medindo só o que o
`index.html` pede antes de qualquer navegação — o script de entrada,
os `modulepreload` e as folhas —, com a mesma régua de gzip nível 9:

| commit | o que o navegador baixa ao abrir | a pasta inteira (o que o teto mede) |
|---|---|---|
| `7422889` (antes do #290) | 235,2 kB | 323,4 kB |
| `d59c284` (com o #290) | **236,4 kB** (+1,2) | 328,1 kB (+4,7) |
| a personalização | **237,4 kB** (+1,0) | 332,5 kB (+4,4) |

**O app ficou 2,2 kB mais pesado para quem abre o site; o teto está
cobrando 9,1 kB.** A diferença é toda pedaço adiado — a tela de
Configurações e a do Perfil, que só descem para quem as abre.

Isso expõe um defeito do próprio desenho da trava, e ele é o contrário
do que se quer: **dividir o código em pedaços não melhora o número em
nada**. Mover peso para um pedaço adiado — que é exatamente o conselho
que o repositório dá a si mesmo em outros lugares — deixa a régua
parada. Uma trava que não recompensa a coisa certa vira uma trava que
todo mundo aprende a ignorar, que é o cenário 3 abaixo.

**Como reconferir esta medição:**

```bash
cd app-react && npm run build
# a pasta inteira (o que o teto mede hoje)
npm run orcamento
# o que o navegador baixa ao abrir: some os arquivos que o
# dist/index.html referencia em <script src> e <link href>
```

**O que os 4,4 kB desta entrega compraram:** a paleta de 12 cores com as
duas variações, a vitrine de destaques (componente, regra de resolução e
CSS), o selo de título em seis telas, o painel de configuração com
reordenação por teclado e prévia, e a leitura de aparência por pessoa.
O próprio `orcamento.json` chama 6,8 kB de "a ordem de uma feature média
deste app".

**As três saídas, e o que cada uma custa:**

1. **Subir o teto** — uma linha no `orcamento.json` mais o motivo. É o
   que o arquivo já fez duas vezes, com o registro de cada uma.
   **← ESCOLHIDA em 16/09/2026**, com um número corrigido: eu tinha dito
   "~340.000", e estava errado — o bundle já estava em 340.467, então
   340.000 continuaria vermelho por 467 bytes. O valor que entrou foi
   348.000, que devolve 7.533.
2. **Investigar o PR #290** — 4,7 kB para reorganizar uma tela em
   painéis é bastante, e pode haver duplicação ali. Devolve o teto ao
   verde sem mexer em nada desta entrega.
3. **Deixar vermelho** — o CI continua falhando em toda PR, e a trava
   deixa de ser trava: quando todo mundo aprende a ignorá-la, ela não
   avisa mais nada. É a pior das três, e é a que está valendo agora.

**A recomendação mudou depois de eu medir, e vale dizer o que ela era.**
Antes das medições acima ela era "olhar o #290 antes de subir o teto",
porque 4,7 kB para reorganizar uma tela cheirava a duplicação. Olhei: não
é. São seis painéis, um índice de busca e um hook de salvamento, num
pedaço adiado.

**A recomendação agora é a 1, com um acréscimo:** subir o teto para
~340.000 E acrescentar ao `orcamento.js` um segundo número, o da
ENTRADA, que é o que uma pessoa baixa ao abrir o site. Não para
substituir o primeiro — o total ainda diz "quanto código existe", e isso
importa — mas para a trava parar de tratar como iguais um kilobyte que
todo mundo baixa e um que só quem abre Configurações baixa.

Sem esse segundo número, a próxima feature adiada vai bater no teto
outra vez, e a resposta certa vai continuar sendo "sobe o teto" — que é
uma trava dizendo sempre sim.

---

## 26. O CI não roda há três dias, e ninguém fora das mensagens de merge sabe disso

**Resolvido na conferência de 07/10/2026; o relato de 16/09 abaixo fica
como histórico.** A atualização ao fim do item registra a execução que
substitui a premissa antiga.

**O sintoma, medido em 16/09/2026.** Toda execução do `ci.yml` falha em
2 a 3 segundos, com `runner_id: 0`, **zero steps executados** e os logs
devolvendo 404. Nas últimas 30 execuções do repositório, **nenhuma** teve
sucesso. A falha mais antiga desta página é de 14/09; as mensagens de
merge dos PRs #290 a #294 registram a mesma assinatura desde **13/09**.

Não é um teste quebrado. É o runner que **nunca é alugado** — o job
falha antes do `actions/checkout`.

**Não é isto que está acontecendo:** um erro no código, no workflow ou
nos testes. O `ci.yml` não foi tocado desde antes de 13/09, e a `main`
falha exatamente igual.

**A causa mais provável, e o que olhar.** Este repositório é
**privado**, e repositório privado consome minutos da conta. A
combinação "run criado, runner não alugado, falha instantânea" é a
assinatura de minutos de Actions esgotados ou de limite de gasto
atingido. Os dois lugares:

```
GitHub › Settings › Billing and plans › Plans and usage  → minutos de Actions do mês
GitHub › Settings › Billing and plans › Spending limits  → limite em 0?
```

Se não for faturamento, o outro candidato é a conta com pagamento
pendente, que bloqueia Actions mesmo onde há minutos.

**Por que isto merece um item, e não uma linha num commit.** Porque é
exatamente o defeito que este arquivo existe para impedir. A informação
EXISTE — está escrita em quatro mensagens de merge, com medição e tudo —
mas mora onde só quem for ler o histórico daquele PR a encontra. Quatro
entregas seguidas foram mergeadas com o CI vermelho e uma frase
explicando por quê, e a quinta (esta) chegou sem ninguém saber que a
regra do repositório havia mudado na prática.

**O que isso custa enquanto durar.** Toda verificação vira palavra de
quem mandou o PR. A conferência local é boa neste projeto — 5.466 testes,
lint, typecheck, build e orçamento — mas ela roda na máquina de quem
escreveu, com o `node_modules` de quem escreveu, e é justamente contra
isso que o CI existe. Em particular ficam sem cobertura:

- a **instalação limpa do banco**, que no CI roda contra um Postgres de
  verdade e localmente só roda se alguém levantar um;
- a **sonda de RLS**, que já estava parada por outro motivo (item 13) e
  agora está parada por dois;
- os **tipos das Edge Functions**, que ninguém verifica de outra forma.

**Se ficar como está:** nada quebra hoje, e é esse o problema — o
vermelho deixa de significar alguma coisa. Quando os minutos voltarem,
a primeira execução verde vai ser a primeira verificação real desde
13/09, sobre tudo o que entrou no meio.

### Atualização de 07/10/2026 — RESOLVIDO

A premissa de 16/09 deixou de valer. A
[execução 37646695828](https://github.com/PietroPasqual/minha-estante/actions/runs/37646695828)
verificou a `main` no commit `4be4759b10d91cf5a6e3d04951636d2b6bab21ad`,
após o merge do #334. `Testes e build` e `Tipos das Edge Functions`
alocaram runners, executaram seus passos e terminaram com sucesso.
O [CI do próprio PR #334](https://github.com/PietroPasqual/minha-estante/actions/runs/37644510144)
também terminou com sucesso antes do merge.

Não foi necessário alterar o workflow. Não foi conferido o faturamento
nem quando os minutos voltaram; os resultados acima confirmam que o CI
está executando novamente. A ressalva do
[item 13](#13-a-sonda-de-rls-está-ligada-no-ci-e-espera-seis-segredos)
permanece: a sonda recebeu runner, mas não executou as medições por falta
dos seis segredos. A linha da premissa foi atualizada e esse impedimento
foi retirado do índice de pendências.


---

## 27. ~~A cor escolhida era assinatura, e o pedido era tema~~ — FEITO em 16/09/2026

**O que estava errado.** A Fase 1 entregou a cor como *assinatura*: ela
pintava o nome, o selo, o anel do avatar e a moldura das capas, e nada
mais. O pedido era outro — que ela virasse o padrão de cor secundária do
app da pessoa, e que entrar no perfil de alguém trouxesse a cor dessa
pessoa junto. A leitura errada foi minha: a regra "não muda o app do
visitante" virou "a cor é só assinatura", e não é a mesma coisa.

**O que segurava, e não era preguiça.** O `--red` fazia TRÊS trabalhos
no mesmo token:

| trabalho | exemplos | quantos seletores |
|---|---|---|
| identidade | barra de progresso, sequência, mapa de calor, anel de foco, `::selection`, aba ativa | 97 |
| status | chip "Lendo", `.card.st-lendo`, `.badge.behind`, `.trilha-disputa.atras` | 11 |
| perigo | apagar conta, sair da conta, erro de login, campo inválido | 27 |

Repintar o token inteiro deixaria quem escolhesse Floresta com o botão de
apagar conta em verde, e com o chip "Lendo" verde igual ao
`.badge.uptodate` que já é verde. Então a identidade saiu para um token
novo, `--acento`, e os outros dois ficaram.

**A fronteira está travada por teste**, e não por comentário:
`styles/__tests__/vermelho-semantico.test.js` prende os 38 seletores um a
um e ainda varre por NOME, para pegar a regra que alguém escrever amanhã.

**Dois casos que a classificação por palavra-chave errou**, e que só
olhar o CSS resolveu: `.feed-post.finalizou` e `.diario-item.terminou`
pareciam status, mas o status "Finalizado" é VERDE em
`.card.st-finalizado` — ali o vermelho era ênfase de marco, e foi para o
acento. E `.sessao-sair` parecia perigo, mas é a ação principal da tela
("um acento por tela, e é este", diz o próprio CSS); está nomeado como
exceção no teste.

**A paleta não precisou mudar.** Ela tinha sido calculada para um
trabalho só — texto colorido sobre fundo neutro. Como acento ela virou
também FUNDO, com texto por cima, que é outra conta. Medidas as 24
combinações com o `--sobre-acento`: a pior dá 5,18, e o piso é 4,5. As
doze cores servem para os dois papéis sem ajuste.

**Um defeito de contraste que isso desenterrou.** Seis regras do perfil
tinham `color: #fff` cravado em cima do acento. Já era defeito no tema
escuro com o vermelho — 3,09, medido e registrado no `index.css` —, e com
doze cores viraria doze. A foto do tema escuro mostrou "PERFIL" em branco
sobre o rosa do Ameixa, ilegível. Agora usam `--sobre-acento`, e um
segundo teste impede que alguém volte a escrever a tinta na mão.

**Custo:** 2.091 bytes gzip (342.558 contra o teto de 348.000, 5.442 de
folga). Nenhuma dependência, nenhuma consulta nova ao banco, nenhuma
migração — a coluna `cor_destaque` já existia e já chegava em quem
visita.

**O que as fotos provam.** O harness ganhou dois alvos. O `voltou`
fotografa a tela DEPOIS do "← Voltar" e é o único que mostra a cor
saindo — ele ainda lê o `--acento` resolvido no `#app-view` e falha se a
cor tiver colado. O `estante` mostra a fronteira funcionando: barra de
progresso e "+ Nova obra" na cor escolhida, chip "Lendo" e "Faltam 326"
em vermelho.

**O que NÃO mudou, de propósito:** o `--blue`, o `--green` e o `--gold`,
que são a outra metade do sistema de significado (Começar, Finalizado,
destaque dourado). Mexer neles não foi pedido e não foi feito.

---

## 28. ~~A régua do bundle cobrava o número errado~~ — TROCADA em 16/09/2026

**O defeito, que já estava medido.** O teto somava `dist/assets` inteira,
pedaço adiado incluído. Entre duas entregas o total subiu 9,1 kB
enquanto o que o navegador baixa ao ABRIR subiu 2,2 — a trava tratava
como iguais um kilobyte que todo mundo paga e um que quase ninguém paga.

O efeito era o oposto do desejado: adiar uma tela com `lazy()` — o
conselho que este repositório dá a si mesmo em vários lugares — não
movia o número, então a resposta certa para toda feature adiada
continuava sendo "sobe o teto". Uma trava que diz sempre sim.

**O que mudou.** Quem passa ou não passa agora é a **entrada**: os
`/assets/*.js` e `*.css` que o `index.html` referencia. A soma da pasta
continua medida e impressa em todo relatório, porque ela responde
"quanto código existe" e isso não deixou de importar — só deixou de ser
o que a trava cobra.

```
Entrada em 239,1 kB (gzip -9); teto de 246,1 kB, sobram 7,0 kB.
A pasta inteira soma 334,5 kB em 53 arquivos; a diferença é pedaço
adiado, que o teto não cobra.
```

**O teto de 252.000** sai de 244.797 medidos, com 7.203 de folga — a
mesma ordem das subidas anteriores (7.533 na de 348.000, ~6.800 na de
332.000) e pelo mesmo motivo escrito lá: teto colado no valor de hoje
quebra na primeira correção de bug.

**O campo mudou de NOME junto com o significado**
(`teto_gzip_bytes` → `teto_entrada_gzip_bytes`), e não foi economia de
digitação. Um `orcamento.json` de antes tem um número ~40% maior; lido
como teto de entrada, ele afrouxaria a trava em quase 100 kB **e
passaria**, porque o número é válido. Com o nome novo o arquivo velho
estoura no `lerTeto`, que é o jeito certo de um esquecimento virar erro.
Tem teste próprio.

**O que isto abre mão, e é consciente:** um pedaço adiado pode crescer
sem limite sem a trava dizer nada. Foi a escolha — UM teto, sobre o
número que descreve o custo de abrir o site. Dois tetos seriam duas
decisões, e a segunda não foi tomada. O que mantém o crescimento
visível é o relatório, que imprime os dois lado a lado toda vez.

**Um caso que não existia antes:** build sem `index.html`. O
`medirEntrada` devolve nulo, e aí não há o que cobrar. O comando **sai
1** e diz "não foi conferido" — cair no total seria conferir a coisa
errada contra um teto que não é dela, e sair 0 seria dizer "passou"
sobre uma conferência que não aconteceu.

**A composição de hoje**, de referência: dos 244.797 da entrada, 136,1 kB
(57%) são biblioteca de terceiros — `supabase` 52,2, `vendor` 42,0,
`motion` 41,9. O código deste app na entrada é 103,0 kB: `index` 39,7,
`useStore` 32,9, `css` 22,9, `socialService` 4,1, `helpers` 3,0,
`colecaoService` 0,4.

---

## 29. ~~A Fase 2 da personalização espera o `perfil-fase-2.sql`~~ — RODADO em 16/09/2026

**Rodado por você no painel, em 16/09/2026.** O relatório veio com tudo
no lugar: `10 de 10` colunas, `11 travas`, `3 de 3` chaves estrangeiras,
`5 de 5` funções, e os três contadores de uso em zero — que é o esperado
enquanto o app que usa estas colunas não está no ar.

**O banco está pronto e o app atual continua igual.** As dez colunas são
anuláveis e nulo quer dizer "como era antes". Quem abrir o site hoje não
vê diferença nenhuma.

<details>
<summary>O que ele criou, e o que fazer se precisar rodar de novo</summary>

**Uma colada só.** Ao contrário do `aparencia-perfil.sql`, este **não
apaga dado nenhum**, então não precisa do corte em dois.

```
Painel › SQL Editor › cole o arquivo inteiro › Run › leia o relatório
```

Ou, do terminal:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/perfil-fase-2.sql
```

**As dez colunas, todas em `perfis` e todas anuláveis:**

| coluna | trava no banco |
|---|---|
| `banner_url` | ≤ 500 caracteres e só URL do bucket `banners` deste projeto |
| `moldura` | id dentro da lista fechada de 8 |
| `insignias` | `text[]`, ≤ 3, sem repetidos, cada um id de conquista válido |
| `status_emoji` | 1 a 48 bytes, sem letra, número ou espaço |
| `status_texto` | 1 a 60 caracteres, sem quebra de linha |
| `status_expira_em` | obrigatório se houver texto ou emoji; ≤ 7 dias à frente |
| `lendo_agora` | FK para `obras(id)` `on delete set null` |
| `obra_da_vez` | idem |
| `lista_destaque` | FK para `colecoes(share_id)` `on delete set null` |
| `ordem_modulos` | `text[]`, sem repetidos, cada id na lista fechada de 14 |

**Nenhuma política de RLS nova.** As colunas entram sob a política de
update que já existe (`auth.uid() = user_id`), e o `provas.sql` confere
que a conta B não personaliza o perfil de A.

**Três decisões que fugiram do enunciado, e o porquê:**

1. **FK em vez de gatilho** para "apagar a obra zera a coluna". O
   `on delete set null` faz isso nativamente, não custa por linha em
   `obras` (que é apagada em lote na importação) e ainda garante que o
   uuid aponta para obra existente — o que gatilho de exclusão nenhum
   garantiria.
2. **Emoji com teto de 48 bytes, e não 16.** O enunciado pedia 16; o
   Postgres descartável recusou 👨‍👩‍👧, que tem 18. Medido: 📖 = 4,
   👍🏾 = 8, 🏳️‍🌈 = 14, 👨‍👩‍👧 = 18, 👨‍👩‍👧‍👦 = 25,
   👩🏻‍❤️‍💋‍👨🏿 = 35. Com 16 o campo recusaria emoji legítimo.
   "Exatamente um grafema" **não existe em SQL** e fica no app, com
   `Intl.Segmenter`; o banco barra o abuso (letra, número, espaço, e 20
   emoji seguidos).
3. **`lista_destaque` precisa de filtro na LEITURA, e não só da trava.**
   A trava garante "era sua e era pública quando você escolheu".
   Despublicar depois não desfaz — a linha de `colecoes` continua viva
   de propósito, para o link antigo voltar a funcionar. Quem esconde é a
   leitura, na Etapa 1.3.

**Conferido num Postgres 16 descartável** montado pelo
`instalacao/instalar.sh` desta mesma árvore: o arquivo roda limpo, roda
duas vezes sem reclamar, as 15 travas recusam o que devem e aceitam o
que devem, apagar a obra não deixa uuid órfão, e a conta B não escreve
em A. O `instalacao/provas.sql` ganhou esses casos e passa numa
instalação limpa do zero.

</details>

---

## 30. ~~A leitura pública da Fase 2 espera o `perfil-fase-2-leitura.sql`~~ — RODADO em 16/09/2026

**Rodado por você no painel, em 16/09/2026, depois de a `main` do PR #301
estar publicada.** O relatório veio com os quatro valores certos:

```
aparencia_devolve | estatisticas             | anon_le_aparencia | anon_le_estatisticas
------------------+--------------------------+-------------------+---------------------
jsonb             | 1 função de estatísticas | t                 | f
```

O `anon_le_estatisticas` **falso** é o esperado, e não uma falha: quem
abre pelo link `?share=` não tem sessão, e a `pode_ver_estante` exige
uma. Decisão registrada na Etapa 0.

**Com isto o banco está completo para a Fase 2** — com duas emendas ao
`perfil-fase-2.sql`, vindas das Etapas 5 e 6 e já rodadas: item
[31](#31-o-perfil-fase-2sql-ganhou-duas-emendas-etapas-5-e-6--rodadas-em-16092026).
Depois delas, a próxima migração só aparece na Etapa 10 (depoimentos),
que é a única que cria tabela.

---

<details>
<summary>O item como estava antes de ser rodado</summary>

### A leitura pública da Fase 2 — a ORDEM importa

**Uma colada só, e não apaga dado nenhum.** Troca a `aparencia_publica`
de `returns table` para `returns jsonb` e cria a
`estatisticas_publicas`.

```
Painel › SQL Editor › cole o arquivo inteiro › Run › leia o relatório
```

**⚠️ O app novo tem de estar no ar ANTES deste arquivo.** O
`create or replace` do Postgres **não** muda o tipo de retorno de uma
função — é preciso `drop` e `create`, e entre os dois há uma janela de
segundos em que a estante pública de todo mundo responde erro.

O `publicaService.js` já aceita **os dois formatos** (o array de uma
linha da função velha e o objeto da nova), com teste próprio em
`aparencia-publica-dois-formatos.test.js`. Então:

| ordem | o que acontece |
|---|---|
| app → SQL | ✅ só a janela de segundos do próprio `drop/create` |
| SQL → app | ❌ a estante pública quebra até alguém publicar o app |

**O relatório do fim** deve vir assim:

```
aparencia_devolve | estatisticas             | anon_le_aparencia | anon_le_estatisticas
------------------+--------------------------+-------------------+---------------------
jsonb             | 1 função de estatísticas | t                 | f
```

O `anon_le_estatisticas` **falso** é o certo: quem abre pelo `?share=`
não tem sessão, e a `pode_ver_estante` exige uma. Foi decisão sua na
Etapa 0 — abrir exceção para o link significaria uma segunda porta com
regra de visibilidade própria, e duas regras divergem.

**O que a `estatisticas_publicas` devolve:** `total_capitulos`,
`total_episodios`, `maior_maratona` e `maior_maratona_dia`. Números, e
nunca uma linha de `leituras` — que é histórico privado, com uma linha
por capítulo e hora, e continua fechada.

**O fuso é argumento, e não detalhe.** O app calcula o dia com
`diaLocal()`, que usa o relógio do navegador; agrupar por
`date(created_at)` daria UTC. Medido no Postgres descartável: as mesmas
leituras dão **10/03 em UTC e 09/03 em São Paulo**. Sem o argumento, a
conta do banco e a do app discordariam para todo mundo que lê à noite no
Brasil. Fuso inválido levanta exceção de propósito — um `coalesce` para
UTC devolveria número errado em silêncio.

**Duas coisas que a tabela real corrigiu no que eu tinha escrito:** a
coluna é `created_at` (eu tinha escrito `criado_em`), e `delta` já tem
`CHECK (delta > 0)` — então "delta negativo" não é caso de uso corrente,
e o `having` que sobrou é cinto de segurança para dado antigo, porque a
constraint é `NOT VALID` e nunca foi conferida contra o que já estava lá.

**Conferido num Postgres 16 descartável:** roda limpo, roda duas vezes,
o dono lê o próprio, estranho com estante pública lê, estranho com
estante privada recebe zero, e o `anon` é **recusado na porta**
("permission denied for function"). O `provas.sql` ganhou os casos e
passa numa instalação limpa do zero.

</details>

---

## 31. ~~O `perfil-fase-2.sql` ganhou duas emendas (Etapas 5 e 6)~~ — RODADAS em 16/09/2026

**Rodadas por você no painel, em 16/09/2026**, logo depois do merge do PR
#302. O relatório veio com os dois verdadeiros:

```
aceita_ocultos | tem_gatilho
---------------+-------------
t              | t
```

Com isso o "Não mostrar" de qualquer módulo grava, e as três colunas de
escolha (`lendo_agora`, `obra_da_vez`, `lista_destaque`) passaram a ter a
trava de posse que o arquivo prometia desde a Etapa 1.

**A próxima migração é a da Etapa 10** (depoimentos), que é a única que
cria tabela. A mudança do `criar_denuncia` (para o texto do status entrar
em `alvo_titulo`) e, se você decidir por ela, a função estreita do item
32 vão junto — assim você roda SQL uma vez só.

---

<details>
<summary>O item como estava antes de ser rodado</summary>

### O `perfil-fase-2.sql` ganhou duas emendas (Etapas 5 e 6)

**O que mudou.** Duas coisas, e nenhuma delas cria coluna, tabela ou
toca dado:

1. **(Etapa 5)** um id a mais na lista fechada da função
   `modulo_valido`: `'ocultos'`;
2. **(Etapa 6)** o gatilho `perfis_escolhas_sao_suas`, que a seção 6 do
   arquivo já prometia por escrito e que não existia.

**Por que ele existe.** A Etapa 5 trouxe o primeiro "Não mostrar" (o do
módulo "Lendo agora"), e a Etapa 6 traz os das vitrines. Escondido
precisava caber em algum lugar, e o lugar é a `ordem_modulos` que já
existe: `'ocultos'` é a **divisa** do array — o que vem depois dele está
desligado.

```
{destaques,streak,ocultos,no-ar}
 └── aparecem, nesta ordem ──┘  └ desligado ┘
```

A alternativa sem migração seria "escondido é o que não está na lista", e
ela está errada: um módulo que NASCE depois de alguém salvar a ordem
também não está na lista, e ele tem de aparecer — senão todo recurso novo
nasceria escondido justamente para quem mais usou a personalização.
Ausente quer dizer "sem opinião", não "não quero".

### O gatilho que faltava

A seção 6 do arquivo diz, sobre as obras escolhidas: *"o que a FK NÃO
garante é que a obra seja DO DONO do perfil — disso cuida o gatilho da
seção 7"*. O gatilho **não existia**. A frase foi escrita na Etapa 1 e
lida como se fosse a trava; a Etapa 6 foi conferir e achou o buraco.

Sem ele, um PATCH à mão punha no seu perfil a obra ou a lista de
qualquer outra pessoa — e `perfis` é gravável pela API REST com a chave
anon, que viaja no bundle. Na TELA nada vazava (o app resolve o uuid
contra a estante de quem é dono do perfil, então um id alheio
simplesmente não desenha), mas "não vaza porque a tela não sabe ler" não
é uma trava.

O gatilho confere as três colunas: `lendo_agora` e `obra_da_vez` têm de
apontar para obra sua, e `lista_destaque` para uma pasta sua **e**
publicada por link. Fica registrado porque é o tipo de furo que só
aparece quando alguém vai conferir: um comentário afirmando uma trava é
lido como a trava.

**O que fazer.**

```
Painel › SQL Editor › cole o supabase/perfil-fase-2.sql inteiro › Run
```

É o **mesmo arquivo** que você rodou em 16/09. Ele foi escrito para rodar
duas vezes sem reclamar: todo `add column` é `if not exists`, todo
`add constraint` vem depois de um `drop constraint if exists`, e as
funções são `create or replace`. Não apaga dado nenhum.

**O relatório ganhou uma coluna**, e é ela que responde se a emenda
entrou:

```
colunas_criadas | checks    | funcoes | gatilho | aceita_ocultos
----------------+-----------+---------+---------+---------------
10 de 10        | 11 travas | 5 de 5  | 1 de 1  | t
```

**O que acontece enquanto não roda.** O app inteiro continua
funcionando: os módulos aparecem, escolhem sozinhos quando têm regra
automática e aceitam a escolha manual. O que falha é o **"Não mostrar"**
de qualquer módulo, em Configurações › Aparência: o CHECK recusa a
gravação com `23514`, e a tela diz, em português, que falta rodar o
`supabase/perfil-fase-2.sql`. O gatilho é só uma trava a MAIS — sem ele
nada quebra, só fica destravado. Nada some, nada fica pela metade.

</details>

---

## 32. A "Obra da vez" mostra a resenha só para o dono, e isso é uma pergunta

**Onde isto está.** A Etapa 6 pedia, para a vitrine da obra escolhida,
*"card grande com capa, nota e trecho da resenha respeitando
`resenha_spoiler`"*. Foi entregue assim para o **dono**. Para quem
**visita**, saem a capa e a nota — a resenha não desce.

**Por que não desce.** A `estante_do_perfil` recorta as colunas que o
amigo recebe, e `resenha` está deliberadamente fora, junto de `notes`,
`link` e `serie`. Não é esquecimento: há uma prova no próprio
`supabase/estante-visivel.sql` guardando isso —
`'estante_do_perfil() nao devolve resenha nem link'` — e outra em
`app-react/src/services/estante-do-perfil.test.js`. Duas travas escritas
de propósito, em dois lugares.

E a regra que você escreveu para esta fase diz: **"Nada novo abre dado
que hoje está fechado."** Abrir a resenha para quem visita é abrir dado
fechado. Por isso parei e trouxe aqui, em vez de decidir sozinho.

**As duas saídas, com o custo de cada uma.**

| | o que muda | o que custa |
|---|---|---|
| **A — fica como está** | quem visita vê capa e nota | a vitrine diz menos do que o enunciado pedia |
| **B — abre, e só ela** | uma função estreita, `obra_da_vez_publica(dono)`, que devolve UMA linha (a obra escolhida) com `resenha` e `resenha_spoiler`, atrás da mesma `pode_ver_estante` | uma migração a mais e uma porta nova para manter |

**B não afrouxa a `estante_do_perfil`** — ela continua sem a coluna, e as
duas provas continuam valendo. O que B cria é outra porta, estreita, para
a obra que a pessoa **escolheu publicar**. O argumento a favor é esse: a
resenha da obra da vez não é um dado que escapou, é um dado que o dono
pôs na vitrine. O argumento contra é que "estreita" hoje é o que vira
"mais uma exceção" daqui a seis meses.

**Se for B**, o `SpoilerBlur` entra no lado de quem visita (ele já existe
e já é usado na resenha de outra pessoa), e a migração vai junto da
Etapa 10, que é a próxima a mexer no banco — assim você roda SQL uma vez
só.

**Enquanto não houver resposta, vale A**, que é o que está no ar. O dono
vê o trecho e, quando marcou spoiler, um aviso em vez de um borrão —
borrar para quem escreveu seria teatro.

---

## 33. ~~As molduras novas, a cor delas e o status eterno~~ — RODADO em 16/09/2026

**Rodado por você no painel, em 16/09/2026.** O relatório veio com os
quatro verdadeiros:

```
status_pode_ser_eterno | molduras_novas | tem_cor_da_moldura | leitura_atualizada
-----------------------+----------------+--------------------+-------------------
t                      | t              | t                  | t
```

**O que ele levou, numa colada só:**

| | o quê |
|---|---|
| **status "para sempre"** | caiu o `perfis_status_tem_prazo`. Prazo nulo passou a querer dizer "não expira" |
| **duas molduras** | `orelhas` e `sombra` na lista fechada do `moldura_valida` |
| **cor da moldura** | coluna `moldura_cor`, anulável, com a mesma lista das doze cores medidas |
| **leitura pública** | a `aparencia_publica` aprendeu as três |

**As duas metades silenciosas da leitura pública**, que é onde este tipo
de mudança costuma quebrar sem avisar:

- `is null or` no prazo do status. Em SQL, `null > now()` **não é
  falso, é NULO** — sem essa metade, escolher "para sempre" faria o
  status sumir para todo mundo menos para o dono, que é o oposto do que
  o botão promete;
- `moldura_cor` na saída, senão o link `?share=` mostraria a moldura na
  cor do perfil e não na que a pessoa escolheu para ela.

**Com isto o banco está completo para a Fase 2 até a Etapa 6.** A próxima
migração é a da Etapa 10 (depoimentos), que é a única que cria tabela — e
é com ela que vão junto a mudança do `criar_denuncia` (para o texto do
status entrar em `alvo_titulo`) e, se você decidir por ela, a função
estreita do item [32](#32-a-obra-da-vez-mostra-a-resenha-só-para-o-dono-e-isso-é-uma-pergunta).

## 34. A moldura só era desenhada certo em duas telas, e a rolagem que você sentiu não reproduziu

**Fechado em parte, e aberto em parte.** São duas coisas dentro do mesmo
relato, e elas têm respostas diferentes.

### 34.1 O defeito que existia mesmo: a regra morava na folha errada

`.moldura-arte` — a regra que faz a arte da moldura ficar **em volta** do
avatar em vez de dentro dele — nasceu no `features/perfil/perfil.css`. O
Vite entrega esse arquivo como pedaço adiado, e só **duas** portas o
pedem: `Perfil.jsx` e `PerfilAmigo.jsx`.

Mas a moldura é desenhada em **todo** avatar do app. O feed, as
sugestões, a lista de conversas e a barra de amigos pedem a mesma arte, e
nenhuma dessas telas carrega o `perfil.css`. Nelas o `<svg>` ficava sem
posição nenhuma e entrava **no fluxo**, por cima da foto:

| | `position` | tamanho do `<svg>` |
|---|---|---|
| antes, num `feed-avatar` de 36px | `static` | 36 → 32×32, dentro da foto |
| depois | `absolute` | 48×48, em volta dela |

A correção foi mover a regra para o `styles/index.css`, que é a folha
base e viaja com o app inteiro. Junto foi a outra metade do mesmo pedido:
`border-color: transparent` e `box-shadow: none` em quem tem moldura, que
é o que tira o contorno escuro de fábrica de baixo da arte.

### 34.2 O que eu NÃO consegui reproduzir: a rolagem para o lado

Você descreveu "a tela está um pouco para o lado tendo um gap que não
deveria existir". Isso é rolagem horizontal, e eu procurei por ela com
medida, não com o olho:

- `scrollWidth - clientWidth` em **dez telas** (perfil do dono, perfil de
  amigo, a volta, estante, estante pública, Aparência, Lendo agora, Obra
  da vez, vitrines, Social), em **três larguras** (320, 360, 412) e nos
  **dois temas** — 60 medidas;
- as **dez molduras**, uma a uma;
- e os **oito tamanhos de avatar** do app, com e sem moldura, para ver se
  algum deles CRESCIA quando a arte entrava.

Deu **zero sobra em todas**, no `main` de hoje e no corrigido. Nenhum
avatar cresce: todos têm largura fixa.

Ou seja: a correção de cima é real e valia, mas **não posso afirmar que
ela é a causa do que você viu**, e não vou afirmar. Falta a informação
que só você tem: **em que tela** o vão aparece (Estante, Social, Perfil,
Configurações?) e **de que lado**.

### 34.3 O que passou a ser medido para isto não escapar de novo

O que deixou o defeito de 34.1 passar não foi falta de cuidado: foi que
**nenhuma captura abria o Social**. O `capturar-aparencia.mjs` fotografa
o perfil de nove ângulos, e os nove carregam o `perfil.css`.

Três coisas entraram nele:

1. **a largura de 320px**, que é onde um pixel a mais vira barra de
   rolagem;
2. **a seção Social** como alvo, com clique por DOM (a barra de baixo
   divide o canto com o botão "+", e o Playwright desistia em silêncio —
   a primeira versão fotografou a Estante achando que fotografava o
   Social);
3. **a medida da rolagem** antes de cada foto, que nomeia quem passa da
   borda. Uma foto é tirada com a página no começo da rolagem, então ela
   nunca mostraria esse defeito por conta própria.

A conferência da folha usa um avatar **postiço** de propósito: um avatar
de verdade dependeria de a semente resolver o perfil do amigo, e
conferência que depende de dado de semente cala quando a semente muda —
que é exatamente como esta regra escapou por duas entregas.

## 35. ~~A Etapa 7 (nível do leitor) espera o `perfil-fase-2-nivel.sql`~~ — RODADO em 17/09/2026

**Rodado por você no painel, em 17/09/2026.** O relatório veio com os
três verdadeiros:

```
tem_mostrar_nivel | quatro_totais | leitura_atualizada
------------------+---------------+--------------------
t                 | t             | t
```

**Com isto o banco está completo para a Fase 2 até a Etapa 8** — a 8 não
pediu migração nenhuma (ver o item 36). A próxima é a da Etapa 10
(depoimentos), que é a única que cria tabela.

O que está escrito abaixo fica como registro do porquê.

### 35.1 O que o arquivo leva

| | o quê |
|---|---|
| **quatro totais** | a `estatisticas_publicas` passa a separar página de capítulo e minuto de episódio |
| **`mostrar_nivel`** | coluna nova em `perfis`, `not null default true` |
| **leitura pública** | a `aparencia_publica` devolve o interruptor |

Rodar no editor SQL do painel, uma colada só:
`supabase/perfil-fase-2-nivel.sql`. Ele não apaga dado nenhum e roda
duas vezes sem reclamar.

O relatório no fim tem de sair com os três verdadeiros:

```
tem_mostrar_nivel | quatro_totais | leitura_atualizada
------------------+---------------+--------------------
t                 | t             | t
```

### 35.2 Por que a RPC precisava mudar, e por que o nível some sem ela

A `estatisticas_publicas` de hoje devolve **dois** totais, e eles juntam
mídias que se contam em unidades diferentes:

- `total_capitulos` = mangá **+ livro** (capítulo + página)
- `total_episodios` = anime, série, dorama **+ filme** (episódio + minuto)

Para a maratona isso nunca importou — ela pergunta "quanto" e não "de
quê". Para o nível é fatal: a fórmula divide páginas por 20 e minutos por
12 justamente porque uma página de livro não vale o mesmo que um capítulo
de mangá. Somando como estava, **quem lê livro apareceria com dez vezes o
nível de quem lê mangá**, e um livro de 300 páginas valeria mais que
Berserk inteiro.

Daí a escolha no app: enquanto as quatro colunas não chegarem,
`estatisticasDe` devolve `totais: null` e a barra não desenha. Um número
errado é pior que número nenhum — no errado a pessoa acredita.

### 35.3 A escala, que é uma decisão de produto e não uma medição

A régua é o **tempo**, porque é a única coisa que as quatro unidades têm
em comum. O capítulo de mangá é o 1 de referência (~10 min):

| unidade | vale | por quê |
|---|---|---|
| capítulo | 1 XP | a referência |
| episódio | 2 XP | ~24 min, dois capítulos |
| 20 páginas | 1 XP | ~10 min de texto corrido |
| 12 minutos | 1 XP | sai do episódio, não de uma segunda opinião |

E a curva é `xp_para_nivel(n) = 25 × (n−1)^1,5`:

| nível | XP | quem chega lá |
|---|---|---|
| 2 | 25 | a primeira semana |
| 10 | 675 | um ano tranquilo |
| 20 | 2.070 | quem lê muito, há anos |
| 35 | 5.000 | acervo de anos |

**Os números são escolha, e dá para mudá-los** — mas mudar depois de a
Etapa 7 estar no ar faz o nível de todo mundo saltar ou cair sem
explicação. Se algum deles parecer errado, é agora que sai barato.

### 35.4 Duas coisas que eu fiz diferente do pedido

**A barra não ficou no `StatsCard`.** Ele é desenhado **duas** vezes na
mesma tela (um para "Anime, séries & filmes", outro para "Mangá &
livros"), e o nível é um número só da conta inteira. A mesma barra
apareceria duas vezes dizendo a mesma coisa, e quem visse os dois
cartões lado a lado teria motivo para achar que são níveis por mídia.
Ela ficou no Hero, junto do número — entre a bio e as quatro caixinhas.

**O "Mostrar nível" é discrição, não segredo.** O interruptor está no
`PainelPrivacidade`, como pedido, e tira o número da tela. O que ele
**não** faz é esconder o dado: a `estatisticas_publicas` já entrega os
mesmos totais a quem pode ver a estante, e quem quisesse o número faria a
conta. O texto embaixo do botão diz isso com todas as letras, porque um
painel de privacidade que promete segredo onde só há discrição é pior que
um que não oferece nada.

Fechá-lo de verdade exigiria uma função estreita no banco — a mesma
conversa do item [32](#32-a-obra-da-vez-mostra-a-resenha-só-para-o-dono-e-isso-é-uma-pergunta),
e que vale a pena resolver de uma vez só para os dois.

### 35.5 A armadilha que ficou guardada por um teste

Os quatro baldes existem dos dois lados, mas de formas diferentes: no
JavaScript são **derivados** (o `nivel.js` lê a `unidade` de cada mídia no
`TIPOS`), e no SQL são **escritos por extenso**. Acrescentar uma sétima
mídia faria o JS ganhar o balde novo sozinho e em silêncio, enquanto o SQL
continuaria sem ele — o dono veria um nível e quem visita veria outro, sem
erro em lugar nenhum.

O `baldes-e-sql.test.js` lê o `.sql` como texto e cobra a paridade.
Conferido de propósito: acrescentando um "podcast" ao `TIPOS`, ele falha
nomeando a mídia que faltou.

## 36. Etapa 8 (ordem das seções) — sem SQL novo, e uma armadilha a menos

**Fechada, e não precisa de migração.** `ordem_modulos` já existe desde o
`perfil-fase-2.sql` (Etapa 5), com o CHECK de id conhecido e de item
repetido. A Etapa 8 é só o app aprendendo a usar a coluna que já estava
lá.

### 36.1 A regra que quase nasceu errada

`ordem_modulos` responde DUAS perguntas com um array só, e o marcador
`ocultos` é a divisa:

```
['destaques', 'streak', 'ocultos', 'no-ar']
 └─ aparecem, nesta ordem ─┘        └ escondido ┘
```

A especificação pede que "módulos novos que não estão na lista entrem no
fim". Tomado ao pé da letra — fim do **array** — um módulo novo nasceria
**depois do marcador**, ou seja, **desligado**, e justamente para quem
mais mexeu na personalização. É o oposto do que a etapa promete.

Então "fim" aqui é fim dos **visíveis**: o `modulosVisiveis` corta o
array no marcador antes de qualquer outra coisa. Tem teste com esse nome.

### 36.2 O defeito que o teste do modal pegou

A primeira versão do `definirOrdem` recebia só os visíveis e deduzia o
resto. Parecia mais limpo e estava errado: as duas coisas que "não estão
nos visíveis" não são a mesma.

| situação | o que tem de acontecer |
|---|---|
| a pessoa **desligou** o bloco | vai para depois do marcador |
| a pessoa **nunca posicionou** o bloco | fica ausente — ausente é "sem opinião" |

Deduzindo, **esconder um bloco no modal simplesmente não gravava nada**:
ele saía dos visíveis, ninguém o punha nos escondidos, e ele reaparecia
no desenho seguinte. A função passou a receber as duas listas.

### 36.3 Três decisões que não são as do pedido

**Não há arraste.** A especificação o chamou de "opcional e só como
atalho", e é exatamente isso que ele seria: uma segunda forma de fazer o
que os botões já fazem, com o triplo do código e um caminho de teclado
para manter em pé de qualquer jeito. Os botões vieram inteiros; o arraste
cabe depois, por cima, sem tirar nada.

**`MODULOS_DO_PERFIL` não ganhou o campo `componente`.** O `modulos.js` é
lido por um teste que roda em **node** (`listas-e-sql.test.js`, que
compara a lista com o `.sql`). Importar componentes React ali puxaria a
árvore inteira para dentro desse teste. O mapa id → bloco mora em cada
tela, ao lado das props — que são diferentes para cada bloco e não
caberiam numa interface comum sem obrigar todos a receber tudo.

**`podeEsconder` é `true` nos catorze.** Um campo que nunca é falso
apodrece, e este está aqui assim mesmo: sem ele, o modal escreveria
"todos podem" dentro de si, e no dia da primeira exceção a regra estaria
na tela em vez de estar na lista. O primeiro candidato a `false` é o
`depoimentos` da Etapa 10 — texto que outra pessoa escreveu.

### 36.4 O que ficou medido

- `data-modulo` no `Modulo.jsx`: sem ele, conferir ordem só daria por
  texto de cabeçalho, que é prosa e muda por motivo de redação — um teste
  de ORDEM não pode quebrar numa troca de palavra;
- a zona "Acervo" some inteira quando não sobra bloco: um cabeçalho
  sozinho, seguido de nada, é a tela anunciando uma seção que não existe;
- recolher continua no `localStorage` (é do aparelho) e a ordem vai para o
  banco (é do perfil) — o modal não toca na chave `perfil:modulo:*`.

## 37. Etapa 9 (mini-perfil) — e a descoberta de que o Feed está desligado

**Fechada, sem SQL novo.** Uma coluna a mais desce na leitura
(`visibilidade`), mas ela já existia — ver 37.2.

### 37.1 O que ele é, e o que ele NÃO reescreveu

O cartão que abre num toque no avatar: banner (ou faixa na cor da
pessoa), avatar com moldura, nome, @nick, título, insígnias, status,
nível e as ações. Ele é uma **`Camada`**, a peça que já existia para os
filtros e a busca — folha no celular, popover ancorado no PC.

Foco preso, Escape, clique fora e retorno do foco a quem abriu **não
foram escritos aqui**: vêm do `useFocoPreso`, que a `Camada` e o `Modal`
já compartilhavam. Esta etapa não escreveu nenhuma das quatro.

### 37.2 A coluna que faltava para o portão funcionar

O cartão decide o que mostrar pelo `podeVerPerfil`, e essa função
pergunta a **visibilidade da pessoa**. Nem o `nomesDe` nem o
`aparenciaDe` traziam a coluna, então ela caía sempre no padrão
`amigos` — e um perfil que a pessoa deixou **público** aparecia fechado
para estranhos. A tela sendo mais restritiva que a escolha de quem é dono
dela.

`visibilidade` entrou no `APARENCIA_OPCIONAIS`. Não abre nada: quem lê
aquela linha já passou pela RLS de `perfis`, e o valor é justamente a
regra que ele vai obedecer.

### 37.3 O Feed está desligado, e a especificação não sabia

O item 6 pede que o cartão abra "a partir do `Avatar` no FeedCard,
Amigos, ranking e trilha". Ao ligar, encontrei:

| onde | situação |
|---|---|
| **FeedCard** | **não é desenhado em lugar nenhum** — a seção "feed" saiu da navegação por segurança, antes desta fase (ver `uiSlice.js`) |
| **tela de comentários** | só abre a partir do FeedCard, então também não é alcançável |
| **ranking** | não tem avatar nenhum onde pendurar o cartão |
| **AmigosBar** | o botão dela quer dizer "ver a estante", que é outra intenção — mexer nele tiraria um caminho que as pessoas usam |
| **sugestões** | ✅ a única porta alcançável hoje, e agora abre o mini-perfil |

A fiação do `FeedPostCorpo` e da tela de comentários **está escrita e
testada** — ela liga no dia em que o Feed voltar. O que não dá é
fotografar uma porta fechada, então a captura do harness entra pelo
cartão de sugestões.

**Isto é uma pergunta para você:** o Feed volta? Ele saiu porque a linha
do tempo alcançava gente que nunca escolheu aparecer para estranhos, e o
comentário no `uiSlice.js` diz que o que fecha o buraco de verdade é a
política do banco, não a navegação.

### 37.4 Duas coisas diferentes do pedido, e por quê

**Não há "Lendo agora".** O `aparenciaDe` devolve `lendoAgora` como UUID
da obra, e virar isso em nome exige **a estante da pessoa** — que é
exatamente o que o item 4 da mesma especificação proíbe baixar aqui. Das
duas promessas, a de não baixar a estante é a que protege alguém. O nome
continua no perfil inteiro, a um toque no "Ver perfil".

**Bloquear LEVA ao perfil em vez de bloquear ali.** É a única ação da
lista que não se desfaz num toque, e a confirmação dela mora no perfil
inteiro. Bloquear de dentro de um popover, sem confirmar, é irreversível
demais para um gesto que começou em "quem é essa pessoa?".

### 37.5 O que a captura pegou, e os testes não

Duas vezes seguidas, e as duas de layout:

1. a margem negativa que levantava o avatar levantava **a linha inteira**,
   e o nome terminava dentro da faixa colorida, ilegível sobre ela. Trocada
   por `position: relative` + `top`, que tira o avatar do lugar sem tirá-lo
   do fluxo;
2. trocar o tamanho do avatar de 32 para 52px deixou a **inicial fora da
   caixa** — o `perfil-avatar-sm` centra a letra com medidas do tamanho
   dele. `grid` + `place-items: center` centra em qualquer tamanho.

Nenhum teste de unidade repara em nenhuma das duas.

## 38. O que o dono viu na foto do mini-perfil, e eu não tinha visto

Quatro defeitos, todos de tela, numa mensagem só: "os ícones são redondos
porém não foram adequados às molduras", "os títulos tão com design
antigo", "tá quadrado demais essa tela", e depois "essa mancha gigante" e
"tudo colado na parte de cima".

Nenhum deles seria pego por teste de unidade, e a captura do harness não
pegou dois: eu olhei as fotos e não vi. **A foto do aparelho dele pegou
os quatro.**

### 38.1 Círculo por dentro, quadrado por fora

O SVG da moldura desenha um QUADRADO de canto 12 sobre 100
(`MolduraArte.jsx`). Quatro superfícies de avatar tinham `border-radius:
50%`: `.feed-avatar`, `.perfil-avatar-circle`, `.rail-avatar` e
`.sugestao-avatar`. Em todo lugar onde alguém escolhesse uma moldura,
era círculo por dentro e quadrado por fora.

Os dois lados estavam certos sozinhos, e é por isso que nenhum teste
reparava: faltava alguém comparar os dois. **Ele escolheu** que os ícones
acompanhassem a moldura — que é também a única saída que preserva as
artes pedidas 1 para 1: as orelhas de gato se penduram nos cantos de
cima, os losangos da Joia nos quatro cantos, a fita da Medalha na base.

O `molduras-desenho.test.jsx` passou a cobrar a paridade, e foi conferido
devolvendo um raio a 50%: ele falha nomeando o arquivo e o seletor.

**E a guarda `declaracao-morta` pegou meu primeiro atalho.** Eu ia
escrever uma regra só na folha base cobrindo as quatro; ela acusou que
`.rail-avatar` mora dentro de um `@media` e que a regra base, escrita
depois, mataria a de lá em silêncio. Cada raio foi trocado ONDE mora.

### 38.2 O selo era o do feed

O app tem dois desenhos: a pílula fina (feed, onde o selo é um detalhe ao
lado de um nome de 13px) e a versão com peso, borda de tinta e sombra
dura (Hero). O mini-perfil pegou a fina — e o próprio CSS já tinha esse
parágrafo escrito sobre o Hero: "no meio de cartões que usam borda de
tinta e sombra dura, a pílula fina era o único elemento sem peso nenhum.
Lia como um resto de outra tela."

### 38.3 A faixa era uma mancha

`height: 60px` de `--acento` cheio. Duas tentativas minhas erraram o
alvo — arredondar o canto e pôr degradê mexem na FORMA do bloco, e o
problema era o bloco existir. Num cartão de 280px sobre papel claro, 60px
de cor saturada não são uma faixa; e a especificação pedia faixa.

Sem foto de banner, o que sobra é um filete de 6px. Com foto, aí a altura
vale — porque aí há o que olhar.

### 38.4 O respiro de cima, medido em vez de tentado

"Tudo colado na parte de cima." O texto não era o problema: o `<svg>` da
moldura tem `inset: -25%`, ou seja, sobe um quarto da altura do avatar
ACIMA dele. Medido: com `margin-top: 18px` sobravam 18px até a caixa do
avatar e **8px até o desenho** — e é o desenho que se vê. 24px dá os 14
reais.

### 38.5 Dois defeitos que a captura pegou pelo caminho

- o **popover nascia no canto da tela**, e não colado no avatar: a
  `Camada` lê `ancora.current.getBoundingClientRect()` e eu passei o NÓ,
  não um ref. `ancora.current` era `undefined`, a medida não acontecia e
  a posição saía nula. Só a captura de 1440 mostrou — no celular a folha
  sobe de baixo de qualquer jeito;
- e, junto dela, o cartão **não remontava ao trocar de pessoa**: a
  `Camada` mede uma vez, na montagem. Sem `key={miniPerfil.id}` no
  `App.jsx`, o segundo cartão nasceria colado no avatar do primeiro.

## 39. ~~A Etapa 10 (depoimentos) espera o `depoimentos.sql`~~ — EM PRODUÇÃO, conferido em 21/10/2026

**Resolvido, conferido em 21/10/2026 no banco de produção:** a tabela
`public.depoimentos` existe (2 linhas), com os quatro gatilhos
(`depoimentos_antes_de_inserir` e `depoimentos_antes_de_atualizar` nela,
`depoimentos_ao_desfazer_amizade` na `amizades`, `depoimentos_ao_bloquear`
na `bloqueios`), as funções `depoimentos_*` e as cinco políticas. O que
sobrou dele é desempenho, não funcionamento: as cinco políticas ainda
avaliam `auth.uid()` linha a linha — ver o item
[44](#44-as-cinco-políticas-dos-depoimentos-ainda-leem-authuid-linha-a-linha-em-produção).

O registro abaixo fica como estava antes de rodar.

**Uma migração nova, `supabase/depoimentos.sql`, e ela é a primeira
desta fase que cria TABELA.** Só você roda, no editor SQL do painel,
uma colada só:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/depoimentos.sql
```

Ele não apaga dado nenhum e roda duas vezes sem reclamar (conferido no
Postgres descartável: instalação limpa, segunda execução, e as provas
15 a 27 do `instalacao/provas.sql`). O relatório do fim tem de sair com
os sete `t` e as duas contagens em 0:

```
rls_ligada | cinco_politicas | quatro_gatilhos | anon_nao_le | pode_ver_perfil_fechada | denuncia_aceita_depoimento | denunciar_conhece_depoimento | depoimentos | pendentes
t          | t               | t               | t           | t                       | t                          | t                            | 0           | 0
```

### 39.1 O que o arquivo leva

| | o quê |
|---|---|
| **tabela `depoimentos`** | `autor_id`, `dono_id` (as duas com `on delete cascade` para `auth.users`), `texto` de 1 a 500, `status` em quatro estados |
| **um por par** | índice único parcial `(autor_id, dono_id) where status <> 'recusado'` — recusar libera a vaga, apagar também |
| **`pode_ver_perfil(uuid)`** | a função que espelha as três políticas de SELECT de `perfis` (bloqueio.sql 5.5) — é o portão do depoimento aprovado |
| **quatro gatilhos** | inserção (amigo aceito, sem bloqueio, `pendente` forçado, cinco por dia), atualização (dono só mexe no status; autor só no texto, e voltar a `pendente`), e os dois que escondem: `after delete` em `amizades` e `after insert` em `bloqueios` |
| **cinco políticas** | dono e autor veem os seus; aprovado aparece para quem vê o perfil e não tem bloqueio com o autor; insert só como autor; update e delete para dono e autor |
| **denúncia** | `denuncias_tipo_alvo_check` ganha `depoimento`, e a `denunciar()` é reescrita inteira com o ramo novo (o `alvo_dono_id` é o AUTOR, e o texto vai para `alvo_titulo`) |

### 39.2 Se ficar como está

O app **não quebra**, e isso foi testado nos dois sentidos:

- o bloco "Depoimentos" **não aparece** em perfil nenhum: a leitura
  recebe PGRST205/42P01 e devolve lista vazia, e o cartão some quando
  não há nada a mostrar;
- **escrever** (o botão só existe para amigo aceito) mostra
  "Os depoimentos precisam da migração do banco
  (supabase/depoimentos.sql)" dentro do modal, em vez de "erro ao
  salvar" — o mesmo caminho do `TituloCard`;
- o botão "Denunciar" de um depoimento nunca chega a existir, porque
  não há depoimento na tela para denunciar.

### 39.3 Cinco decisões que não são as do pedido, e por quê

**Aprovar de novo e reescrever exigem a amizade DE VOLTA.** O pedido diz
"desfazer amizade ou bloquear: viram `oculto`", e para. Sozinho isso
deixava um caminho aberto: o autor bloqueado edita o texto, o gatilho
devolve o status a `pendente`, e o depoimento reaparece na fila de
moderação de quem o bloqueou — exatamente a pessoa que pediu para não
vê-lo. O gatilho de atualização confere amizade aceita e ausência de
bloqueio nos dois gestos que PÕEM texto de volta (aprovar um não
aprovado, reescrever). Recusar e esconder continuam livres: só tiram de
vista. Está provado (provas 25 e 26).

**Recusado libera a vaga; oculto não.** "Único por par enquanto não
recusado" foi lido ao pé da letra. O `oculto` ocupa a vaga de propósito:
uma amizade refeita não deve nascer com um depoimento antigo pendurado
sem que ninguém o tenha reescrito, e o autor tem o "Apagar" para
liberar a vaga se quiser.

**O texto do depoimento É copiado para a denúncia.** O `denuncias.sql`
não copia o texto de mensagem porque conversa é privada. Depoimento
aprovado é público para quem vê o perfil — foi escrito para ser lido —,
e é justamente o texto que a moderação precisa ler. Vai para
`alvo_titulo`, cortado em 200 como os outros rótulos.

**Não há push, e o "aviso de pendente" mora no próprio bloco.** O
`PainelNotificacoes` tem um interruptor só (capítulo novo), e o
`AvisosCard` é ele. Pendurar "depoimento esperando você" ali seria um
segundo assunto num cartão que tem um. O aviso é a aba "Pendentes (n)"
no bloco do dono, que é onde a ação acontece — e o `avisar-capitulos`
continua sendo só de capítulo. Se um dia o push ganhar tipos, é o
lugar natural.

**`podeEsconder` continua `true` no `depoimentos`.** O item 36.3 o
apontava como primeiro candidato a `false`. Ficou `true` com motivo,
escrito no `modulos.js`: esconder o BLOCO não apaga nem esconde
depoimento nenhum (o dono continua moderando pela aba), só tira a
vitrine da página dele — a mesma pergunta de esconder "Amigos". O que
o dono não pode é editar o texto do outro, e isso mora no gatilho.

### 39.4 E o que a captura pegou

Dois alvos novos no `capturar-aparencia.mjs`: `depoimentos` (o perfil de
Ana visto por quem é amigo, com um aprovado e o do próprio visitante
pendente) e `moderar` (o dono na aba Pendentes). Sem erro de console e
sem rolagem horizontal em 320, 360 e 1440, nos dois temas. As oito fotos
estão em `docs/telas/aparencia-*-depoimentos-*.jpg` e
`aparencia-*-moderar-*.jpg`.

**Custo:** a entrada do bundle foi de 242,3 kB para 242,5 kB (gzip -9;
+0,2 kB, o que entrou no `App.jsx` e no `uiSlice`), com 3,6 kB de folga
até o teto. O cartão, o modal e o serviço são pedaço adiado — viajam com
o Perfil, que já era adiado.

### 39.5 O que fica para a Etapa 11 pensar

A `pode_ver_perfil` é a primeira função SQL com a regra "quem me vê"
inteira. As políticas de `perfis` continuam escritas à mão (bloqueio.sql
5.5), e as duas podem divergir. Não foram reescritas para chamar a
função porque isso mexeria num arquivo já rodado em produção — mas é o
mesmo tipo de duplicação que o `pode_ver_estante` fechou para a outra
pergunta, e vale uma migração própria no dia em que alguém tocar nessas
políticas de novo.

## 40. A Etapa 11 (retrospectiva) não espera migração nenhuma

Esta é a primeira etapa da Fase 2 que **não** acrescenta coluna, tabela
nem função ao banco, e por isso não tem entrada de instalação: nada
muda em `supabase/instalacao/ordem.txt`, nada entra em `provas.sql` e a
`EXCLUSAO-DE-CONTA.md` continua igual — não há dado novo para apagar
junto com a conta.

Ela lê o que já existe: `leituras` (RLS "só o dono"), a estante da loja,
e a `estatisticas_publicas` para o nível. A única linha nova de rede é o
`leiturasDesde` no `statsService`, que é o `leiturasRecentes` sem o teto
de 182 dias — a mesma tabela, a mesma política, outra data de corte.

### 40.1 Três decisões que não são as do pedido, e por quê

1. **A janela e a conta moram em arquivos separados.** O pedido falava
   de um `lib/retrospectiva.js`. Ele existe, mas `anosDisponiveis`,
   `inicioDoAno`, `MESES` e `diaPorExtenso` saíram para o
   `lib/anosDaRetrospectiva.js`, que não importa nada. O motivo é
   medido: a LOJA precisa saber que anos existem (para a URL
   `?modal=retrospectiva` numa aba fria abrir o mais novo), e a loja está
   no pedaço de entrada. Com a importação no arquivo grande, conquista,
   maratona, streak, releitura e nível entravam junto: **245,4 kB** de
   entrada contra um teto de 246,1. Separado, são **242,9 kB** — 0,4 kB
   acima da Etapa 10. O `retrospectiva.js` reexporta os quatro, então
   quem pensa neles como um arquivo só continua certo.

2. **As conquistas do ano são uma reconstrução, e a tela diz isso.** O
   app não guarda QUANDO cada conquista foi ganha. O que dá para fazer é
   refazer a estante de 1º de janeiro (obras registradas até a data, com
   os capítulos lidos depois dela descontados) e comparar com a do fim do
   ano. Favorito, nota e tag não têm data e entram como estão hoje. A
   tela escreve a ressalva em vez de fingir precisão.

3. **A capa que não carrega tem relógio.** `carregarImagem` põe
   `crossOrigin = "anonymous"` de propósito: sem isso uma capa de outro
   domínio DESENHA e suja o canvas, e o `toBlob` recusa com
   SecurityError — a pessoa clicaria em "Compartilhar" e nada sairia. Com
   isso, o servidor sem CORS faz a imagem falhar, que o desenho já trata
   como quadrado de recuo. E há um limite de 6s, porque `onerror` é uma
   promessa do navegador e não uma garantia: um servidor que aceita a
   conexão e não responde deixaria o botão preso em "Gerando…" para
   sempre.

### 40.2 O que a captura pegou

Duas fotos novas (`retrospectiva` e `retrospectiva-numeros`, nos dois
temas, em 360 e 1440), e a de 320 mediu zero de rolagem horizontal.
A primeira delas mostrou dois defeitos que teste nenhum pegaria:

1. **O modal saía no vermelho do app.** Ele nasce na raiz do `App`, fora
   da `.perfil-page` que declara `tem-acento` — a tela em que a cor da
   pessoa mais aparece era a única que não a tinha. O `estiloDeAcento`
   passou a ser declarado na própria caixa da retrospectiva.

2. **O avatar era um círculo branco vazio.** `retro-avatar` é uma
   superfície nova, e a inicial que o `Avatar.jsx` desenha quando não há
   foto precisa de fonte, cor e centro próprios. O fundo ficou em
   `--surface` e não no acento: a moldura é desenhada NA cor da pessoa, e
   sobre um disco da mesma cor ela não apareceria.

### 40.3 A passagem de aparência: nenhuma peça nova

A primeira versão desenhou a retrospectiva do zero — faixa de canto
macio, avatar redondo, texto centralizado sem moldura. Funcionava e não
parecia deste app. Esta base tem uma linguagem só, e ela é fechada:
borda de 2,5px em `--ink`, `box-shadow: Npx Npx 0 var(--ink)`, a alça
torta do `.perfil-handle`, micro-caps de 800 com `letter-spacing`, o
número em Anton com a `text-shadow` de acento do
`.perfil-section-title`, e a `.progress` da folha base para qualquer
barra. Nada disso é decoração: é o que faz uma tela nova ser reconhecida
como parte do mesmo produto.

Então a retrospectiva foi reescrita com as peças que já existiam:

- a faixa e cada tela são `.perfil-card` na escala do modal — borda de
  tinta e sombra dura;
- a faixa ganhou a alça torta com o ano, atravessando a borda de cima,
  que é como todo bloco deste app se apresenta;
- sem banner, ela usa a textura pontilhada da `.cover-ph`, num
  `::before` (o banner chega como `background-image` embutido, e uma foto
  em `cover` e pontinhos de 14px não cabem na mesma declaração);
- o avatar deixou de ser um círculo: virou o quadrado de canto redondo
  do `.perfil-avatar`, com borda de tinta e sombra, atravessando a borda
  de baixo da faixa. O app não tem avatar redondo em lugar nenhum;
- o número grande saiu do acento puro para tinta com a sombra de acento;
- as listas de apoio viraram fichas (`.perfil-pill`), a ressalva virou
  caixa tracejada (`.perfil-empty`), e o "Tela 3 de 9" virou a mesma
  peça do nível do perfil: rótulo, contagem e a `.progress`.

O cartão de compartilhar recebeu a mesma passagem, porque ele é a face
pública da coisa: papel, faixa recuada com moldura de tinta e sombra
dura, avatar quadrado atravessando a borda, números com sombra de acento
e capas com a borda da `.cover`. Três funções pequenas (`sombra`,
`borda`, `caixa`) em vez de uma, porque o avatar e as capas recortam a
imagem ENTRE a sombra e o traço.

Duas coisas que só a renderização mostrou:

1. **Com cinco linhas de número, a última caía em cima das capas.** O
   passo era fixo em 200px. Agora as linhas são montadas antes de serem
   escritas e o passo é o espaço disponível dividido por elas, com teto
   de 190 para duas linhas não ficarem perdidas no papel.
2. **A proporção da sombra de texto não sobe linearmente.** O
   `.perfil-section-title` usa 2px sobre 18px (~11%), e a 120px isso lê
   como um segundo número atrás do primeiro. A tela usa 4px sobre ~48px
   (~8%), e é essa a proporção que continua sendo sombra na escala do
   cartão — `SOMBRA_TEXTO = 9` sobre 112px.

---

## 41. ~~A moldura Soneca espera o `moldura-soneca.sql` e a cortesia~~ — RODADO em 25/09/2026

**Rodado por você no painel, em 25/09/2026**, os dois passos numa colada
só (a lista nova e a cortesia para a sua conta). A conferência veio com
as duas colunas verdadeiras:

```
soneca_aceita | alguem_tem
--------------+-----------
true          | true
```

No mesmo dia, a seu pedido, a cortesia foi cedida a **mais uma conta**
(pelo conector do Supabase, com o `insert` do passo 2). O e-mail não
entra neste arquivo: quem tem a Soneca se confere no painel, com
`select user_id from public.molduras_cedidas where moldura = 'soneca'`.
Quem tem a cortesia vê a Kuromi — no próprio avatar e no de quem mais
usar a Soneca.

O registro abaixo fica como estava antes de rodar.


**Uma moldura nova, a décima primeira, que só vem de presente.** Você
mandou a moldura de dormir do Points Shop do Steam (o céu de lua e
estrelas, com quem dorme no canto) e a Kuromi, e pediu ela dormindo
nela, no quentinho. Depois, por ser personagem registrada da Sanrio,
pediu que só você a visse. Ficou assim:

| | o quê |
|---|---|
| **id neutro** | `soneca` — é o que o banco guarda e o que a API devolve a quem visita; "kuromi" não aparece em lugar nenhum fora do seu aparelho |
| **só de presente** | não se ganha por conquista nem sequência; só aparece na grade, e só pode ser escolhida, por quem a recebeu em `molduras_cedidas` |
| **quem dorme depende de quem olha** | quem tem a cortesia vê a Kuromi; amigos, feed, link público e quem saiu da conta veem um diabrete original na mesma cama |
| **o desenho dela é baixado à parte** | `CabecaDePresente.jsx`, por `lazy()`: o navegador de quem não tem a cortesia nunca pede esse pedaço |

O desenho está em `MolduraArte.jsx` ("o quarto").

**Dois passos, os dois seus, no editor SQL do painel:**

1. a lista fechada da `moldura_valida`, com a Soneca:

   ```bash
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/moldura-soneca.sql
   ```

   É um `create or replace` da função: não apaga dado, roda duas vezes
   sem reclamar e mantém os grants.

2. a cortesia para a sua conta — o `insert` está no fim do mesmo
   arquivo, comentado, esperando o seu e-mail. Sem ele a Soneca não
   aparece para ninguém.

Para conferir, as duas colunas têm de sair `t`:

```sql
select public.moldura_valida('soneca') as soneca_aceita,
       exists (select 1 from public.molduras_cedidas
                where moldura = 'soneca') as alguem_tem;
```

### 41.1 Se ficar como está

O app **não quebra**. Sem a cortesia, ninguém vê a Soneca na grade. Com a
cortesia e sem a lista nova, escolhê-la mostra "Esta moldura precisa da
migração do banco (supabase/moldura-soneca.sql)" — o CHECK
`perfis_moldura_valida` recusa com 23514, e o `MolduraCard` reconhece o
nome dele — e a escolha volta ao que era.

### 41.2 O que isto não impede

O banco guarda a ESCOLHA e não confere a cortesia, como em todas as
outras molduras. Alguém que escreva `moldura = 'soneca'` direto pela API
não vê nada no próprio app (a Soneca não está liberada para ele), e quem
o visita vê o diabrete. Você, com a cortesia, veria a Kuromi em volta da
foto dessa pessoa — na sua tela, só. Travar isso no banco pediria um
gatilho que consulta `molduras_cedidas` a cada gravação, e o ganho não
paga o custo.


## 42. ~~O status Dropado e o ranking "Mangás/Manhwas" esperam o `status-dropado.sql`~~ — RODADO em 30/09/2026 e PUBLICADO, conferido em 21/10/2026

**Rodado por você no painel, em 30/09/2026**, na versão com as duas
mudanças de 27/09 (Dropado sem exigir progresso e o mínimo de 2 mangás
no ranking — ver 42.5). A conferência veio exatamente como o esperado:

```
regra_no_banco | CHECK ((status = ANY (ARRAY['lendo'::text, 'comecar'::text, 'finalizado'::text, 'em_pausa'::text, 'dropado'::text])))
dropado        | 0
funcao_criada  | true
definer        | false
anon_executa   | false
logado_executa | true
```

~~**O que falta é o passo 3: publicar o app** deste branch. Com o banco já
aceitando `dropado`, a janela da quarentena (ver abaixo) não existe mais:
o app pode subir quando você quiser.~~ **Publicado.** Em 21/10/2026 o site
no ar é o `main` (`cfdfc25`, PR #349) e a demonstração mostra a aba
DROPADOS.

O registro abaixo fica como estava antes de rodar.

**Dois pedidos num PR só, porque dividem o mesmo arquivo SQL.** O
primeiro é um quinto status: **Dropado** ("comecei e decidi parar"), e
o `comecar` passa a se chamar **Fila** na tela (o valor no banco não
muda). O segundo é um recorte do ranking entre amigos, **Mangás/Manhwas**,
que compara só capítulos de mangá lidos, ao lado do ranking de sempre
(que continua sendo o que abre, intacto).

| | o quê |
|---|---|
| **ordem** | Lendo, Fila, Em pausa, Dropado, Finalizado, nas abas, no `<select>`, nos chips do formulário e no lote |
| **Dropado continua na estante** | abas, cards, estante pública, estatísticas. Não é a `_arquivada`, e a `_arquivada` não mudou |
| **Dropado vale com ou sem progresso** | ~~exigia `chapter > 0`~~ — mudado a seu pedido em 27/09, ver 42.5. O `<select>`, o formulário e o lote aceitam Dropado no capítulo 0, sem mexer no número |
| **trocar de status não mexe em nada** | entre Fila, Lendo, Em pausa e Dropado, `chapter`, `releituras`, `finalizacoes` e tags ficam como estão. A ida para Finalizado continua pela porta única (`carimbarFim` + `completarProgresso`) e pela trava |
| **a cor** | `--medalha-3` (terracota), que já existia, com a versão do tema escuro. Nenhuma cor nova |
| **o ranking** | `ranking_mangas_dos_amigos(p_ids uuid[])`, INVOKER; sem ela o app soma no navegador com a mesma regra (`pontosDeManga`, em `lib/ranking.js`). Só entra quem tem **pelo menos 2 mangás** na estante (42.5) |

### A ordem, e por que ela não é opcional

1. **Rodar o SQL** no editor do painel:

   ```bash
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/status-dropado.sql
   ```

   O `CHECK` é trocado dentro de `begin`/`commit` (um `drop` que passa
   seguido de um `add` que falha deixaria a tabela sem CHECK nenhum), a
   função é derrubada e recriada (`drop function if exists` + `create`:
   a coluna `mangas` mudou o formato de saída, e `create or replace` não
   troca isso), e **nenhuma linha existente é alterada**. Roda duas
   vezes sem reclamar, e roda por cima da primeira versão da função —
   os dois casos testados.

2. **Conferir.** O último `select` do arquivo é a conferência; o
   esperado está escrito no próprio arquivo. O que importa:

   ```
   regra_no_banco | CHECK ((status = ANY (ARRAY['lendo'::text, 'comecar'::text, 'finalizado'::text, 'em_pausa'::text, 'dropado'::text])))
   dropado        | 0
   funcao_criada  | t
   definer        | f
   search_path    | search_path=""
   anon_executa   | f
   logado_executa | t
   ```

   O `supabase/conferir.sql` ganhou as duas linhas correspondentes.

3. **Só então publicar o app.**

O motivo de o SQL vir antes é a fila offline (`store/syncSlice.js` e
`lib/fila.js`). **O pedido dizia que ela ficaria tentando de novo, para
sempre, uma gravação recusada pelo CHECK antigo. O código diz outra
coisa**, e o que ele diz é pior: a recusa do CHECK é o código 23514, que
o `classeDoErro` classifica como `validacao` — erro PERMANENTE. A
operação vai para a **quarentena** na primeira recusa: não é
descartada, mas também não é tentada de novo (nem depois que o SQL
rodar), e nenhuma tela mostra a quarentena. A obra volta ao status
antigo no próximo carregamento, e a mudança fica presa no aparelho, em
silêncio. O `store/dropado.test.jsx` prende esse comportamento, para a
justificativa não voltar a ser escrita errada.

Se o app subir antes por engano: com rede, o `salvarOpcional` reverte a
obra e diz "Não foi possível salvar o status" — feio, mas visível; sem
rede, é o caso da quarentena acima. O ranking de mangás não quebra: sem
a função, o app soma no navegador.

**Uma pendência que fica aberta por causa disso:** a quarentena não tem
porta de saída na tela (o `sincronizar` recebe o número de `presas` e
não faz nada com ele). Não foi mexido aqui — é a fila inteira, e não
este status —, mas é o que transforma qualquer migração publicada fora
de ordem em perda silenciosa.

### 42.1 As decisões D1–D9, como ficaram

| | decisão | como ficou |
|---|---|---|
| D1 | Dropado vale para todas as mídias | **Aplicada.** `STATUS` é um objeto só; o rótulo "Dropado" é igual em todo tipo (só "Lendo" varia para "Vendo") |
| D2 | a Fila mantém "quer começar" | **Aplicada.** Mudou o rótulo, não a frase: "está na fila" leria como fila de banco. Dropado ganhou "dropou" (🛑) |
| D3 | dropar não gera evento de feed | **Aplicada, e estendida:** obra **criada** já em Dropado também não gera nada — nem `iniciou` (seria anunciar o contrário do que houve) nem `adicionou` (ele alimenta o "Em alta" como sinal de interesse). Dropado → Lendo não é `iniciou`. `atividades_tipo_check` intocado |
| D4 | DROPPED → `dropado`, sem arquivar; o que já foi importado fica | **Aplicada.** O `arquivar` saiu do `lib/importar.js` (nenhum status o usava mais). Ver 42.2 (b) para o DROPPED sem progresso |
| D5 | pontos pelo `chapter` cru | **Aplicada.** Sem descontar `first_chapter`, como o Geral |
| D6 | releitura vale `max(chapter, last_chapter)` | **Aplicada.** A condição é "tem pelo menos uma finalização" (`jsonb_array_length`, contado cru dos dois lados). `last_chapter` nulo é ignorado: `greatest` no SQL, `isFinite` no JS. Três finalizações não valem três vezes |
| D7 | `_arquivada` fora do recorte | **Aplicada**, nos pontos e na coluna de finalizados, no SQL e no JS |
| D8 | finalizada pela trava não vai para Dropado | **Aplicada** sem código novo: a `statusTravado` já barra qualquer status, e há teste para o Dropado |
| D9 | só amigos aceitos | **Aplicada, com uma ressalva que vale saber.** Os ids vêm de `amizades` com `status = 'aceita'`, como no Geral. Mas a exclusão de colega de grupo é do CLIENTE: a política "colegas de grupo veem obras" deixaria a função somar um colega se o id dele fosse passado. É o mesmo desenho da `resumo_dos_amigos`, e a função não pode ser mais estrita que a RLS sem virar `security definer` — o que o pedido proíbe |

### 42.2 O que o código pediu e o pedido não dizia

Cada uma está no comentário do lugar onde mora.

**(a) ~~Dropado exige progresso só na ENTRADA.~~** Caiu em 27/09 junto
com a exigência inteira — ver 42.5. O raciocínio fica: pela regra 5, o
`−` funciona numa obra dropada, então ela pode chegar a 0, e uma guarda
permanente a prenderia no formulário.

**(b) DROPPED sem progresso vira Dropado mesmo assim.** Na primeira
versão isto era uma exceção à regra do progresso; desde 27/09 é só a
regra. O capítulo não é inventado — fica 0.

**(c) O formulário aberto pela descoberta nasce em Fila e no capítulo 0.**
O padrão do campo era 1, e a obra entrava na Fila "no capítulo 1" — o
diário a contava como começada. O caminho direto do catálogo já gravava
0; este passou a nascer igual. O cadastro à mão comum continua em 1.

**(d) "＋ Começar" virou "＋ Fila".** O comentário do botão dizia que o
rótulo é o nome do status de destino; o status mudou de nome e o botão
foi junto. O mesmo na Roleta, no guia e na conquista "Fila cheia".

**(e) A cor.** Vermelho, azul, verde e roxo já são status; o dourado é
favorito; o verde-água é o "social" e o "em lançamento". A
`--medalha-3` é a única que sobra com versão própria para o tema escuro,
e o terracota lê como "parou" sem o alarme do vermelho de perigo. Ela
entrou nas seis famílias (aba, faixa do card, pílula, chip, lista
compacta, grade), na barra das estatísticas do perfil e no
`.acento-neutro` — onde a bolinha do Dropado é um **anel apagado**, a
quinta forma ao lado de cheia, anel, apagada e quadrada.

**(f) O backup passou a conferir o status.** Status desconhecido era
recusado pelo CHECK obra por obra, com a mensagem crua do PostgREST.
Agora vira linha inválida com motivo em português ("status desconhecido
(x)"), antes de qualquer gravação. O caso real: backup com obras
dropadas restaurado num app anterior a este.

**(g) Quem aparece no recorte de mangás.** ~~Quem tem ao menos uma obra
de mangá visível~~ — desde 27/09, quem tem **pelo menos 2**, ver 42.5.
Quem só tem Fila continua aparecendo com zero, se tiver as duas. O
cálculo local pede ao `estantesDe` o mesmo `tipo = 'manga'`, e é isso
que faz os dois caminhos listarem as mesmas pessoas.

**(h) A soma decimal.** O banco soma `numeric` exato (0.1 + 0.2 = 0.3) e
o JavaScript não. No ranking isso muda posição: dois empatados no banco
deixariam de empatar no navegador. A soma do JS é arredondada em seis
casas; há fixture que só empata se o arredondamento existir.

**(i) "No ar": a dropada vai para o fim.** Continua na lista (a obra
ainda está saindo), mas não fica à frente da que espera o próximo
capítulo.

**(j) O retrato (`esquema-atual.sql`) foi editado à mão numa linha.** O
cabeçalho dele pede para rodar o gerador, e o gerador lê produção — que
ainda não tem o `dropado`. A linha do CHECK foi escrita no formato exato
do `pg_get_constraintdef`, com `dropado` no fim (a ordem do
`status-dropado.sql`), para a próxima geração sair idêntica.

**(k) A matriz de privilégios conhece a função nova.** Ela entrou na lista
das INVOKER do `definer-privilegio-minimo.sql` e do
`pre-voo-revisao.sql`, e no `revisao-de-seguranca.test.js`. O próprio
`status-dropado.sql` revoga o `anon`, para não depender da ordem.

### 42.3 O que NÃO foi feito, de propósito

As obras que a importação trouxe como `em_pausa` + `_arquivada` (o
destino de DROPPED até aqui) **não foram migradas**: no banco não há
como distinguir "veio de um DROPPED" de "pausei e arquivei eu mesmo".
Para ver quantas são — só leitura:

```sql
select user_id, count(*) as pausadas_e_arquivadas
  from public.obras
 where status = 'em_pausa' and tags @> array['_arquivada']
 group by user_id order by 2 desc;
```

Quem quiser mover as suas faz pela tela: desarquivar e marcar Dropado.

### 42.4 Conferido localmente (o CI está parado, item 26)

Num Postgres 16 descartável, nunca em produção: a instalação limpa do
zero com o `status-dropado.sql` na ordem, o `provas.sql` (que ganhou as
provas 28–30: o CHECK, o ranking com as mesmas fixtures do JS, e a RLS
escondendo estranho, estante "Só eu" e bloqueado) e o
`provas-seguranca.sql`, duas vezes. Duas mutações foram pegas pelas
provas: um número esperado trocado, e a função virando `security
definer` (que passou a devolver as três estantes escondidas).

A paridade da regra tem três pernas: o `ranking-mangas.test.js` compara
`pontosDeManga` com uma reprodução da consulta SQL (nulos, `greatest`,
`numeric` exato), roda a função de verdade quando há
`DATABASE_URL_TESTE`, e confere que o `provas.sql` contém as mesmas
linhas de fixture, geradas de `src/lib/__fixtures__/ranking-mangas.js`.

### 42.5 Duas mudanças pedidas em 27/09, antes de o SQL rodar

**Dropado vale com ou sem progresso.** A exigência de progresso (regra 3
do pedido original) saiu inteira: o `<select>`, o formulário e o lote
aceitam Dropado no capítulo 0, e nenhum deles mexe no número. O que
ficou por causa disso:

- o **diário** (`lib/diario.js`) passou a tratar a dropada sem progresso
  como a Fila no zero: ela não ganha um "começou a ler", porque largar
  antes do primeiro capítulo não é ter começado. A dropada com progresso
  entra normalmente;
- o **lote** voltou a pular só a obra finalizada pela trava (D8), como
  antes do Dropado existir;
- o **ranking** não muda: Dropado já não dava pontos, com ou sem
  progresso.

**O ranking "Mangás/Manhwas" só lista quem tem pelo menos 2 mangás na
estante.** Um mangá só não é "quem lê mangá", e um único título de 800
capítulos punha a pessoa no topo. A régua:

- conta todo mangá na estante, **em qualquer status** — Fila e Dropado
  inclusos, porque foram adicionados —, fora o arquivado (arquivar é
  tirar da estante). Anime e os outros tipos não contam;
- vale para **todo mundo, você incluso**. Quem não chega a dois some da
  lista, e a sua própria linha também; quando é a sua, a tela diz
  "Você ainda não entra neste recorte: falta 1 mangá na sua estante";
- mora num lugar só de cada lado: `RECORTE_MANGAS.minimo` +
  `entraNoRecorte` no `lib/ranking.js`, e o `having … >= 2` na função.
  A função passou a devolver a coluna `mangas` (a contagem), que é o que
  deixa o app aplicar a mesma régua à sua linha e ao cálculo local.

As fixtures ganharam duas pessoas que só existem para ficar de fora
(Fabi, um mangá de 500 capítulos; Hugo, dois mangás com um arquivado,
mais um anime), e a prova 29 do `provas.sql` confere que o banco as
deixa de fora. Mutação conferida: com o `having` em `>= 1`, a prova
acusa as duas.

### 42.6 O ranking virou aba do Social (30/09), e não precisa de SQL

Pedido do dono depois do merge do #326: o ranking deixou de ser um modal
aberto pelo botão "Ver ranking" em cima da Trilha e virou a **terceira
aba do Social**, ao lado de Amigos e Trilha. O conteúdo é o mesmo (Geral
e Mangás/Manhwas, com as mesmas regras); o que mudou é onde ele mora.

| | antes | agora |
|---|---|---|
| **porta** | botão "Ver ranking" em cima da Trilha | a aba "Ranking" na fileira do Social (o botão saiu) |
| **endereço** | `?modal=ranking` | `?secao=social&aba=ranking` |
| **endereço antigo** | — | `?modal=ranking` continua levando ao ranking: o `lerRota` o traduz para a aba (só na leitura; nada escreve o formato velho) |
| **"Ver ranking" do Perfil** | abria o modal | a mesma ação `abrirRanking`, que agora leva à aba |
| **componente** | `RankingModal.jsx`, adiado no `App.jsx` | `Ranking.jsx`, que chega junto com o `Social.jsx` |

A aba não tem contagem ao lado do nome, ao contrário de Amigos e Trilha:
o número que caberia ali é a sua posição, e ela depende do recorte
escolhido lá dentro. A aba ativa tem o mesmo fundo `--social` das outras
duas (o `contraste-acento.test.js` cobra isso).

**Ajuste do mesmo dia, pela foto do dono no celular:** no celular a
fileira quebrava linha, e o Ranking ficava sozinho numa segunda linha.
Medido num Chromium com o CSS do build, de 320 a 412px: as três somavam
mais que a fileira em todas as larguras. Agora, até 559px, as três
dividem a linha (`flex: 1 1 auto`, `nowrap`), e abaixo de 380px os
ícones saem. Remedido: uma linha só de 320 a 800px, nenhum texto
cortado, nenhuma rolagem lateral. Uma quarta aba pede medir de novo — o
comentário no `index.css` diz por quê.


---

## 43. O Web Analytics da Cloudflare é bloqueado pela CSP em toda visita — decisão sua

**Medido em 21/10/2026, no navegador, em estanty.com.br.** A Cloudflare
Pages injeta o Web Analytics no HTML na borda, depois do build:

```html
<script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='…'></script>
```

O `script-src` da CSP só aceita `'self'` e os hashes dos três scripts
embutidos (ver o `app-react/public/_headers`), então o navegador recusa:
**dois "Refused to load the script" no console em toda visita**, em
todas as larguras e nos dois temas. E o Analytics não registra nada.

Ninguém decidiu isso — o painel ligou uma coisa e o arquivo de
cabeçalhos desligou outra, cada um sem saber do outro. Os dois caminhos:

| | o que fazer | o que muda |
|---|---|---|
| **desligar** | Painel da Cloudflare → Pages → o projeto → Web Analytics → desligar a injeção automática | os dois erros somem; nada é medido, como hoje |
| **liberar** | acrescentar `https://static.cloudflareinsights.com` ao `script-src` e `https://cloudflareinsights.com` ao `connect-src` do `_headers` | o Analytics passa a contar visitas; é ferramenta de medição em produção, e o `docs/PRIVACIDADE-RASCUNHO.md` precisa dizer isso |

O risco de liberar é pequeno — a Cloudflare já serve o site inteiro —,
mas é **uma decisão de privacidade**, e é sua.

**Se ficar como está:** o console de toda visita traz dois erros que não
são do app, e quem for depurar outra coisa vai tropeçar neles primeiro.

## 44. As cinco políticas dos depoimentos ainda leem `auth.uid()` linha a linha em produção

O advisor de desempenho (`0003_auth_rls_initplan`) acusou **cinco
políticas em 21/10/2026, todas da `depoimentos`**. Elas foram instaladas
depois da última execução do `supabase/rls-uma-vez-por-consulta.sql`, e
por isso escaparam da correção que todas as outras receberam.

Hoje são 2 linhas na tabela, então o custo é zero. Mas a correção é
de graça e o arquivo já existe:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/rls-uma-vez-por-consulta.sql
```

Ele é idempotente e lê o catálogo, então só mexe nas cinco. A conferência
do fim tem de sair com `por_linha = 0`.

**No repositório já está corrigido (22/10/2026):** o `supabase/depoimentos.sql`
escreve as cinco com `(select auth.uid())`, para que rodá-lo de novo não
traga a forma lenta de volta. A instalação do zero num Postgres 16 local
passou (`instalacao-limpa.test.js` com `DATABASE_URL_TESTE`, 114 testes),
com as cinco saindo como `( SELECT auth.uid() AS uid)`.

A tentativa de rodar em produção em 22/10/2026 parou no modo de permissão
da sessão do assistente, como a do item 19.

## 45. A varredura de layout falhou no `main` em 19/10, e o conserto espera merge

A execução agendada de 19/10/2026 (`.github/workflows/varredura.yml`)
falhou: quase todo caso deu `locator.click: Timeout 4000ms exceeded`,
mais um "CABEÇALHO PRESO" em 1920×1000.

**Não era defeito do app.** A estante passou a carregar em páginas
(`lerPaginas` no `estanteService.js`: 500 por vez, a seguinte pedindo
`id=gt.<último>`). O dublê de rede da varredura devolvia as mesmas 39
obras para a segunda página; o app acusava cursor parado e abortava a
carga — que é a trava certa. Com a estante vazia, o onboarding "Primeiros
passos" abria por cima de tudo, e nenhum clique chegava. O "cabeçalho
preso" era efeito disso. E o caso `em-alta` era pulado nas oito larguras,
porque o botão virou "For you".

**Consertado no commit `50c5d98` da branch `ccr-012c5581-1xv2p3`:** o
dublê devolve `[]` quando a URL traz `id=gt.`, e o caso aceita
`/^(Em alta|For you)$/i`. Medido local: 120 casos, "nada a relatar".

**O que trava:** o merge. Até lá, a varredura de toda segunda continua
vermelha no `main`.

## 46. O orçamento do bundle tem 0,5 kB de folga

Em 21/10/2026: **251,5 kB de entrada contra o teto de 252,0 kB** do
`app-react/orcamento.json`. Não é pendência de ninguém ainda — é o aviso
de que a próxima entrega que acrescentar código à entrada vai reprovar o
`npm run orcamento` no CI.

Quando acontecer, as duas saídas são as de sempre: adiar o pedaço novo
(import dinâmico) ou subir o teto numa linha visível do diff, com o
motivo no commit — como foi feito em 24/09.

## 47. Duas decisões pequenas: o HSTS de 30 dias e o vermelho do rodapé

- **HSTS.** O site responde `strict-transport-security: max-age=2592000`
  (30 dias), sem `includeSubDomains`. É configuração da Cloudflare
  (SSL/TLS → Edge Certificates), não do repositório. Seis a doze meses é
  o usual para um site que não vai voltar a servir HTTP.
- **Contraste do rodapé.** Os links vermelhos pequenos ("Ajuda",
  "Contato", "Sobre seus dados") e o "Reiniciar exemplos" da demonstração
  medem **4,24:1** (`#db392d` sobre `#fbf7ef`), abaixo dos 4,5:1 do WCAG
  AA para texto pequeno. No tema escuro passam. Escurecer um pouco o
  vermelho só nesse uso resolve.

## 48. O PR #345 está verde e tira o `high` do `vite` do `npm audit`

O Dependabot abriu o #345 (`vite` 8.2.2 → 8.3.4, `@vitejs/plugin-react`
6.1.2) e o CI passou em 19/10/2026. Em 21/10 o `npm audit` com as
dependências de desenvolvimento acusa 4 `high` e 3 `moderate` — **todos
de desenvolvimento**, nenhum no que vai para o navegador
(`npm audit --omit=dev` dá zero, e é essa trava que o CI aplica). O #345
resolve o do `vite` (8.2.0–8.2.2); os outros três (`undici`,
`brace-expansion`, `source-map-js`) são transitivos e não foram
conferidos contra a árvore dele.

**O que trava:** o merge. É o mais barato da lista.
