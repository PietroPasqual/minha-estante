# Continuar aqui — o estado do app-mobile em 02/10/2026

Este arquivo existe para outra sessão assumir o trabalho sem reler o
histórico. Ele diz o que está de pé, o que está medido, o que eu errei e
consertei, e o que falta — nessa ordem, porque é a ordem em que essas coisas
custam caro.

Companheiro: **`PROMPT-QUE-FALTA.md`**, que compara o prompt mestre original
(recuperado verbatim do transcript) com o que existe, e traz o texto literal
dos passos não tocados. Leia os dois.

Branch: `claude/estanty-native-master-prompt-1trv94` (o mesmo histórico
também está em `ccr-d8d2df78-10bwtl`, o branch da sessão de 30/09)
Base: **o `main` foi fundido em 01/10, até `02271cb`** — ver a seção 0.
Últimos passos fechados, todos em 01/10: **Passo 7, a estante desce** (seção
0.1, ADR 0023), **Passo 10, Ler** (seção 0.2, ADR 0024), **Passo 8, a
Pilha** (seção 0.3, ADR 0025), **Passo 15, o CI** (seção 0.4, ADR 0026) e
**Passo 9a, a Estante filtra como a web** (seção 0.5, ADR 0027), **Passo
9b, o fim e o recomeço** (seção 0.6, ADR 0028), **Passo 9c, a anotação e a
resenha** (seção 0.7, ADR 0029), **Passo 9d, pastas, volumes e seleção
múltipla** (seção 0.8, ADR 0030), **Passo 9e, a Descobrir e o vínculo com
o catálogo** (seção 0.9, ADR 0031), **Passo 9f, as novidades de
capítulo** (seção 0.10, ADR 0032), **Passo 9g, o "Para você"** (seção
0.11, ADR 0033), **Passo 9h, editar a obra por inteiro** (seção 0.12,
ADR 0034), **Passo 9i, importar a lista do AniList** (seção 0.13, ADR
0035), **Passo 9j, a estante pública pela folha do sistema** (seção 0.14,
ADR 0036) e, em 02/10, **Passo 12a, as Estatísticas** (seção 0.15, ADR
0037), **Passo 12b, as conquistas** (seção 0.16, ADR 0038), **Passo 12c,
o Perfil** (seção 0.17, ADR 0039), **Passo 12d, a Privacidade** (seção
0.18, ADR 0040), **Passo 12e, as anotações em lote** (seção 0.19, ADR
0041), **Passo 12f, exportar a estante** (seção 0.20, ADR 0042) e
**Passo 12g, importar um backup** (seção 0.21, ADR 0043) e, em 06/10,
**Passo 12h, exportar todos os dados** (seção 0.22, ADR 0044), **Passo
12i, a Aparência** (seção 0.23, ADR 0045), **Passo 12j, os Bloqueados**
(seção 0.24, ADR 0046), **Passo 12k, o "Sobre"** (seção 0.25, ADR 0047),
**Passo 14a, zero avisos de lint** (seção 0.26, ADR 0048), **Passo 14b,
a aba Ler testada** (seção 0.27, ADR 0049), **Passo 14c, Entrar testada**
(seção 0.28, ADR 0050), **Passo 14d, a Estante testada** (seção 0.29, ADR
0051), **Passo 14e, nomes acessíveis conferidos** (seção 0.30, ADR 0052) e
**Passo 14f, o contraste com transparência** (seção 0.31, ADR 0053) e
**Passo 14g, o movimento reduzido e o texto ampliado** (seção 0.32, ADR
0054), a **versão de teste** (seção 0.33, ADR 0055), o **Passo 16a, o
que o primeiro APK mostrou** (seção 0.34, ADR 0056) e, em 07/10, o
**Passo 16b, o desenho do site** (seção 0.35, ADR 0057), o **Passo 16c,
o vermelho com sentido** (seção 0.36, ADR 0058), o **Passo 16d, os
ícones do site** (seção 0.37, ADR 0059), o **Passo 16e, o Perfil do
site** (seção 0.38, ADR 0060) e, em 08/10, o **Passo 16f, o banco depois
da queda de rede** (seção 0.39, ADR 0061) e, em 03/12, o **Passo 16g, o
desenho do Steely** (seção 0.40, ADR 0062) e, em 04/12, o **Passo 16h,
a conexão única do banco** (seção 0.41, ADR 0063) e o **Passo 16i, a
conferência de ponta a ponta** (seção 0.42) e o **Passo 16j, o carimbo
do site** (seção 0.43, ADR 0064) e o **Passo 16k, os cantos curtos**
(ADR 0065) e o **Passo 16l, as bordas do site** (ADR 0066) e o
**Passo 16m, as molduras do site** (seção 0.46, ADR 0067) e o
**Passo 16n, as Configurações do site e o Perfil resumido** (seção 0.47,
ADR 0068) e o **Passo 16o, Personalizar e os detalhes da obra nova**
(seção 0.48, ADR 0069).
Projeto Supabase de produção: `minhaEstante` (o ref fica no painel do Supabase e nos segredos do GitHub, não aqui)

---

## 0. A sincronização de 30/09 (leia antes do resto)

A sessão que escreveu este arquivo trabalhou **20 dias sem receber o
`main`**: o branch saiu dele em 10/09 e tinha 22 commits próprios contra 189
do `main`. Os dois mecanismos anti-erro da seção 2 comparavam o app contra a
web e o SQL **daquele dia**. A sessão de 30/09 fundiu o `main` (`a13e119`,
e de novo `aa33518` com três commits que chegaram no meio) e achou, medindo:

- **A web ganhou um quinto status em 26/09, Dropado, e "Começar" virou
  "Fila".** Produção aceita o valor. O app agora tem os cinco (ADR 0022).
- **O oráculo SQL tinha um ponto cego:** lia os arquivos em ordem
  alfabética, e a última definição de uma restrição vencia. Um arquivo
  histórico de quatro status apagava o de cinco, e o teste continuava verde.
  Agora lê na ordem de `instalacao/ordem.txt`.
- **O rótulo que o card desenha vinha de `tokens.status`, que nenhum vetor
  conferia.** Agora um teste amarra as duas listas.
- **O `npm run conferir` só era verde no container onde alguém tinha gerado
  os vetores por último:** o lint reprovava numa cópia limpa (17 erros de
  import do `/tmp`). E o comando documentado em 7 dos 9 geradores gravava num
  caminho diferente do que o import lia. Os dois consertados, com teste.
- **O filtro de identidade que o branch pôs na web** (nome, @nick, bio,
  nome de grupo) nunca tinha chegado à produção. O conflito foi resolvido
  levando-o para `config/useSalvarConta.js`, com teste. Chega à produção
  quando este branch for fundido.
- **O `main` tem 15 colunas novas** em `perfis` e `obras_notas`, conferidas
  no banco e declaradas em `COLUNAS_DO_BANCO`.

**A regra que isso cria:** comece todo passo com `git fetch origin main &&
git merge origin/main`, rode os geradores pelo comando do cabeçalho e o
portão. A web andou ~9 commits por dia nesse período; cada passo sobre base
velha aumenta a conta.

**E o que a medição mostrou sobre o produto:** o app **nunca baixava
obras** — só subia. Isso foi o Passo 7, fechado em 01/10 (seção 0.1).

## 0.1 O Passo 7 (01/10): a estante desce, e a subida tinha quatro defeitos

Detalhe no ADR 0023. Em uma linha cada:

- **D1.** Toda leitura (+1) feita no app ia para a quarentena: o id não era
  UUID e `leituras.id` é `uuid` no banco (22P02 = permanente).
- **D2.** A obra criada no app ficava `tmp_` na estante depois de subir:
  alterações seguintes adiadas para sempre, exclusão pulada.
- **D3.** Um insert repetido duplicava a obra no servidor.
- **D4.** O dono das operações era o da montagem do app: `""` numa
  instalação nova, o da conta anterior depois de trocar.

Os quatro passavam porque o dublê de servidor aceitava qualquer coisa.
`src/testes/sync-do-app.test.ts` agora monta o sincronizador do app contra
um servidor de mentira que recusa o que o Postgres e a RLS recusariam — é o
teste a rodar primeiro quando mexer em sync.

A descida (`recursos/estante/descer.ts`) roda na trava da subida, depois
dela, espaçada em 5 min; a conciliação (`nucleo/conciliar.ts`) não pisa no
que ainda não subiu. Status desconhecido cai em "lendo" sem perder o valor
cru. A renovação no 401 de relógio atrasado foi portada da web, com 19
cenários gerados.

**O risco que ficou:** `banco.transacao` usa um contador global, e uma
chamada concorrente entra na transação de outra em vez de esperar (ADR
0023). Anterior a este passo; merece um passo próprio.

## 0.2 O Passo 10 (01/10): Ler

Detalhe no ADR 0024. A aba Ler tem a sessão de leitura: cronômetro de
leitura e de pausa, pausar a sessão, voltar da pausa, encerrar, e o `+1` da
obra com "nesta sessão: +N" derivado das leituras. A regra foi portada da
web por vetores que DIRIGEM o slice real da web (`gerar-cronometro.mjs`).
O tempo é derivado de instantes no SQLite; o fim é avisado por notificação
local agendada; som, vibração e tela acesa são preferências do aparelho.

**Decisão pendente do dono:** o `expo-notifications` traz o
`firebase-messaging` para o binário, mesmo sem push remoto. Recomendação:
aceitar (o Passo 13 o traria de qualquer jeito). Se não, troca-se a porta
por `avisosDesligados` e remove-se o pacote.

**Adiado:** Live Activity (iOS) e contagem viva na notificação (Android).

## 0.3 O Passo 8 (01/10): a Pilha fecha

Detalhe no ADR 0025. A Pilha ganhou o card da sessão ativa (um toque até o
Ler, com o tempo derivado — é o aceite "voltar a ler em dois toques"), o
primeiro uso, os últimos progressos (derivados das leituras, por obra e
dia local) e as lombadas em carrossel. O botão central Ler já existia; o
documento que dizia o contrário estava errado. As novidades de capítulo
ficaram com o catálogo: sem a conferida da web portada, não há o que
mostrar.

## 0.4 O Passo 15 (01/10): o app tem CI

Detalhe no ADR 0026. `.github/workflows/mobile.yml` roda o portão numa
cópia limpa, mais audit, versões do SDK, export com teto de tamanho
(`orcamento.json`) e um job que refaz os vetores a partir da web e reprova
se algum mudar. Medir o tamanho achou um defeito: o `_layout.tsx` levava 19
fontes ao binário para 5 desenhadas (1.753 KiB a mais por plataforma);
consertado. O `eslint-config-expo` foi alinhado ao SDK (10 → 57), e a regra
nova `set-state-in-effect` ficou como aviso com catraca de 5, igual à web.

**Fica com o dono:** build nativo e E2E (conta EAS), e tornar os dois jobs
checks obrigatórios. **Recomendado, sem depender dele:** remover o
`react-native-reanimated`, que nada importa (ver o ADR).

## 0.5 O Passo 9a (01/10): a Estante filtra como a web

Detalhe no ADR 0027. O bloco Estante do Passo 9: a regra de filtro, busca,
ordenação e arquivo da web foi portada (`nucleo/filtros.ts`) e é conferida
por vetor; o repositório filtra por ela (`todas` + `listar`), e não mais
no SQL. Favoritar pelo card, pela grade e pelo detalhe; folha de filtros;
três modos; lista virtualizada; ordem que não pula embaixo do dedo;
arquivar pelo detalhe. A coluna `serie` desce e entra no SQLite por
migração. As arquivadas saíram da Estante, da Pilha e do Ler.

Medido em produção antes de escrever: 19 de 43 contas usam favoritos (e
não havia como marcar), 3 contas têm 22 obras arquivadas que o app
mostrava, e a maior estante tem 736 obras — que o app montava inteiras.

**Fica com o dono:** a camada de filtros da WEB mostra um chip
`#_arquivada` (uma linha em `FiltrosCamada.jsx`; produção). **Só no
aparelho:** a ordem estável cair ao trocar de aba e não ao abrir o
detalhe.

## 0.6 O Passo 9b (01/10): o fim e o recomeço

Detalhe no ADR 0028. As regras de `lib/releitura.js` portadas e conferidas
por vetor, aplicadas no repositório — a porta única das quatro telas com
+: o + não passa do total, obra finalizada não mexe no capítulo, bater no
último capítulo finaliza com a data, marcar "Finalizado" carimba e leva o
capítulo ao total, quem acabou os capítulos não troca de status à mão, e
o Reler recomeça guardando a data. Desfazer no fim automático, no salto e
no Reler (este a web não tem). "Quantas vezes você já leu", selo "2ª vez",
editar nome e tags. Colunas `first_chapter`, `releituras`, `finalizacoes`
e `created_at` no aparelho.

Medido antes: 811 das 1.029 obras de produção estão finalizadas, e o app
gravava "Finalizado" sem data e sem levar o capítulo ao fim.

**O recorte mudou:** a anotação privada e a resenha foram para o 9c — a
anotação pede tabela nova no aparelho e um tipo novo na fila de sync.
**A folga do teto de tamanho caiu para ~44 KiB**: o 9c ou o 9d vão pedir a
decisão de subir o teto, com o número medido.

## 0.7 O Passo 9c (01/10): a anotação privada e a resenha

Detalhe no ADR 0029. A anotação viaja na fila como `notes`/`notes_publica`
dentro da obra, como na web, e a subida a grava em `obras_notas` (upsert
em `obra_id`, ou apaga quando o texto é vazio); a descida a lê em páginas
pelo `obra_id` e a junta às obras antes de conciliar. "Mostrar esta
anotação no meu perfil" nasce desmarcada e só aparece com texto. A resenha
(até 2.000, sem palavrão — `encontrarPalavrao` portado) é coluna de
`obras`. O logger passou a redigir `notes` e `texto` (regra 7).

Medido: 59 anotações em 12 contas, 34 públicas; zero resenhas.

**Folga do teto de tamanho: 27 KiB (iOS) e 29 KiB (Android).** O próximo
recorte com tela nova pede a decisão de subir o teto.

## 0.8 O Passo 9d (01/10): pastas, volumes e seleção múltipla

Detalhe no ADR 0030. Duas ou mais obras com a mesma pasta viram uma pilha
na lista e na grade (`agruparEmPastas` por vetor); abrir mostra só as
obras dela, de A a Z, obedecendo o arquivo; "Pasta / coleção" entrou no
editar do detalhe. `volumes` e `temporada` descem (só leitura) e viram o
selo "vol. N"/"TN" no card. Segurar um card (ou o botão "Selecionar")
entra na seleção múltipla; a barra move de status, favorita e arquiva, e
o repositório aplica no lote as regras de fim da obra única, numa
transação só (`mudarEmLote`, `arquivarEmLote`, `desfazerTodas`).

Medido: 9 pastas de verdade (a maior com 6), 44 obras com mapa de volumes
em 15 contas, 10 com temporada. Achado: a web estoura com uma pasta
chamada "constructor" (objeto literal); zero casos em produção; o app usa
um Map.

**O teto de tamanho subiu:** o 9d custou +27,3 KiB e o iOS passou do teto
por 782 bytes. A proposta (iOS 4.695.000, Android 5.962.000) foi aceita
pelo dono em 01/10, que pediu folga para o que vem — no início do 9f o
teto foi para o medido depois do 9e mais 256 KiB (iOS 4.890.000, Android
6.157.000), com a conta no `orcamento.json`.


## 0.9 O Passo 9e (01/10): a Descobrir e o vínculo com o catálogo

Detalhe no ADR 0031. A Descobrir tem a busca (leva à Nova obra), "Em alta
esta semana" e "Populares de sempre" (as funções do banco) e a ficha da
mídia (sinopse, gêneros em português, situação, total, a nota da
comunidade). Um botão em todo lugar: "＋ Fila" adiciona com o vínculo, ou
"Ver na estante" quando a mídia já está lá (por `midia_id`, ou pelo nome
junto do tipo — `lib/vinculoCatalogo.js` por vetor). O `midia_id` desce e
sobe. Na Nova obra, escolher uma sugestão pede o vínculo à
`catalogo-verificado` e não espera.

Medido: 260 das 1.029 obras vinculadas; "Em alta" vazio de verdade (5
pessoas ativas em 7 dias); 17 populares elegíveis.

**O 9e foi partido:** as novidades de capítulo viram o 9f (a conferida
diária, com três fontes cruzadas e `pub_status`) e o "Para você" o 9g.
**Custou +36,4 KiB**, dentro do teto que o dono aceitou.

## 0.10 O Passo 9f (01/10): as novidades de capítulo

Detalhe no ADR 0032. A conferida diária da web roda no app: uma vez por
dia, ao abrir, ao voltar para a frente e quando a estante desce; mangá e
anime lendo, e finalizados com a publicação em andamento. A contagem vem
do catálogo compartilhado (título conferido) ou da rede (MangaDex, AniList
e MangaUpdates cruzados no mangá; AniList no anime). `last_chapter` só
sobe e `pub_status` acompanha, pela fila. Selo "🆕 N novos" no card; o +
o apaga. O aviso do sistema ficou com o Passo 13 (decisão do dono).

Medido: 641 obras no recorte, em 22 contas — mediana de uma, a maior com
598. Por isso a rodada confere no máximo 100, as mais antigas primeiro, e
para quando o app sai da frente. Dois defeitos da web achados no porte: o
selo some ao recarregar, e obra sem total ganha o total inteiro como
novidade — no app, nenhum dos dois.

O teto de tamanho subiu no início do passo (aceito pelo dono, com folga):
o 9f custou +29,6 KiB e sobram 226.

## 0.11 O Passo 9g (01/10): o "Para você"

Detalhe no ADR 0033. O bloco "Recomendadas" da web entrou na Descobrir,
entre "Em alta" e "Populares": por gênero (AniList para mangá, anime e
livro; TMDB, pela Edge Function, para série, dorama e filme) e por obra
parecida, com a frase da regra; filtro por tipo, "Trocar", "Não tenho
interesse" com desfazer, e o convite com sete gêneros para quem não tem
base. Adicionar vincula ao catálogo antes. As regras vêm de
`lib/gostos.js`, da parte de gêneros de `lib/estatisticas.js` e da volta
dos gêneros em `lib/generos.js`, por vetor (19 geradores). As
preferências moram no aparelho, por conta, e saem ao apagar a conta.

Medido: das 43 contas com obras, 6 têm base de gênero e **37 veem o
convite**; 13 das 18 contas com uma obra boa e vinculada não têm gênero, e
na regra da web a semente sozinha não abre a seção — **decisão pendente do
dono** (recomendação no ADR: deixar a semente bastar, na web e no app
juntos). Custou +57,0 KiB; sobram 169 no teto.

## 0.12 O Passo 9h (01/10): editar a obra por inteiro

Detalhe no ADR 0034. "✎ Editar a obra", no detalhe, abre uma tela própria
(`app/obra/editar.tsx`) com tipo, nome, link, capa por endereço (https),
capítulo atual e inicial, total, situação, temporada, o mapa de volumes ou
temporadas, tags e pasta — e "Buscar total e capa" (TMDB em série, dorama
e filme; a contagem e a capa da sugestão confiável no resto), "Buscar
volumes" (MangaDex) e "Vincular ao catálogo". Só sobe o que mudou. O link
agora mora no aparelho, e o detalhe só ABRE o que for endereço.

Medido: 30 links (11 sem `http`, 9 de texto livre), 288 capas todas
https, 44 mapas (41 de temporada), 769 obras sem vínculo. Dois defeitos da
web achados: link sem esquema vira endereço relativo, e trocar o tipo não
desfaz o vínculo no servidor. Ficou de fora a capa pela câmera ou galeria
(dependência nova, decisão do dono). Custou +43,3 KiB; sobram 126.

## 0.13 O Passo 9i (01/10): importar a lista do AniList

Detalhe no ADR 0035. "Importar lista do AniList" (na Conta e no cartão de
primeiro uso) lê a lista pública pelo @, mostra a PRÉVIA — as novas,
marcadas, e as que já estão na estante — e grava em blocos, pela fila, com
andamento e resumo. As regras vêm de `lib/importar.js` por vetor (20
geradores), com uma diferença: o nome vale junto do tipo (o anime de
"Frieren" não é repetição do mangá). A prévia só roda depois de a estante
ter descido na sessão. MyAnimeList (arquivo, duas dependências novas) e
Trakt (sem chave, nem a web oferece) ficaram de fora.

Custou +29,3 KiB; sobram **96 KiB no Android e 97 no iOS** — o teto
precisa de nova conta antes do Passo 11.

## 0.14 O Passo 9j (01/10): a estante pública pela folha do sistema

Detalhe no ADR 0036. Conta → "Compartilhar" abre a **Estante pública**, o
`EstantePublicaCard` da web: o interruptor, o link selecionável,
"Compartilhar" pela folha do sistema (`Share` do React Native, sem
dependência nem permissão), "Gerar novo link" com confirmação (também com a
estante desligada) e o aviso do link antigo. Lê e grava só `perfis_share`,
sem fila e sem otimismo: a tela mostra o que o servidor respondeu, e relê
depois de toda falha. O token não chega ao log (o erro sobe sem `details`;
o logger redige `share` e `?share=`/`?lista=`). A pasta por link (zero em
produção, e na web ela anuncia no feed) e a obra avulsa (não há página
pública de obra) ficaram de fora.

Pende do dono: a `estante_publica` entrega o **link de leitura** de cada
obra a quem tem o token, e a página nem o usa.

Custou +22,6 KiB; sobram **74 KiB nas duas plataformas** — menos que um
passo de tela. O teto precisa de nova conta do dono antes do próximo.

## 0.15 O Passo 12a (02/10): as Estatísticas

Detalhe no ADR 0037. "Ver estatísticas →", na Pilha, abre o `StatsModal` da
web como tela: os números do topo, as oito semanas, os seis meses (mapa ou
colunas, a escolha no aparelho), como a pessoa dá nota, os gêneros, o ritmo
e o ano a ano. Tudo do aparelho (a estante e os 182 dias de leituras), sem
rede. As regras vêm por vetor (21 geradores; o `leiturasPorSemana` da web
roda de verdade no gerador, com o `fetch` respondendo). Os gráficos são
`View`, cada um acessível com os números por extenso. As conquistas, o
nível e o título ficaram para o 12b.

Custou +34,7 KiB. **O dono decidiu em 02/10**, depois do passo:

- o teto subiu pela regra do 9d — o medido mais 256 KiB (iOS 5.111.000,
  Android 6.378.000);
- o `npm audit` alto, vermelho desde 02/10 por um aviso novo no `node-forge`
  (ferramenta de build do Expo, sem versão corrigida), ganhou **uma exceção
  só para esse aviso, com data para rever (01/11)**: o CI roda `npm run
  audit` (`scripts/audit.js` + `audit-excecoes.json`), que barra todo outro
  aviso alto ou crítico e volta a barrar este quando a data passa.

## 0.16 O Passo 12b (02/10): as conquistas

Detalhe no ADR 0038. No fim das Estatísticas, "Conquistas · X/43", com o
ícone traçado da web (43, em `react-native-svg`), o que cada uma pede e a
barra do quanto falta. A lista e as regras vêm por vetor (22 geradores).
Amigos, grupos, obras trazidas de amigo e o alvo da meta vêm do servidor
(contagem só de cabeçalho, da própria conta), guardados para o offline;
antes de qualquer resposta, essas seis ficam "falta conferir", e não
trancadas. A Coruja tem marca para não fechar; a "Precavido" fica "pela
web" (o app ainda não faz backup). Dois defeitos saíram antes do código:
contagem nula virando zero e obra sem data virando 1970.

Custou +41,6 KiB; sobram **214 KiB** nas duas plataformas. Nível, título e
insígnias ficaram para o 12c, com a tela de Perfil.

## 0.17 O Passo 12c (02/10): o Perfil

Detalhe no ADR 0039. A Conta abre a tela **Perfil**, que mostra:

- o nome, o título guardado e as insígnias, como os outros os veem;
- a barra do nível;
- a escolha do título, numa folha;
- as insígnias, com subir, descer e tirar.

O nível sai dos quatro totais da `estatisticas_publicas`, guardados para o
offline. As regras são da web, por vetor (23 geradores).

As conquistas abertas são as mesmas das Estatísticas: a conta saiu de lá
para o hook `useConquistasDaConta`. A web faz essa conta de três jeitos, e
"Sociável" nunca aparece como insígnia lá.

**25 das 71 contas não têm linha em `perfis`.** O app não a cria, porque o
padrão do banco é público, e diz que o perfil nasce na web; isso é decisão
do dono.

A troca só destrava com o servidor respondendo. A "Precavido" escolhida na
web não é apagada pelo app, que ainda não sabe julgar o backup.

Custou +37,9 KiB; sobram **176 KiB** nas duas plataformas. Mutações: 49 de 55
na primeira rodada (4 equivalentes e 2 que viraram caso), 2 de 2 na segunda.

## 0.18 O Passo 12d (02/10): a Privacidade

Detalhe no ADR 0040. A Conta abre a tela **Privacidade**, com três
controles:

- quem vê o perfil;
- quem vê a estante;
- se o nível aparece.

Os textos são os da web. A tela também mostra:

- um resumo "quem vê o quê" (amigo, quem só segue, qualquer pessoa), tirado
  de `lib/relacao.js` por vetor (24 geradores);
- o aviso do link público, com um botão para ele;
- o aviso de ser sugerido a estranhos.

Ela lê só do servidor: sem rede, diz que não sabe. Grava uma coluna por vez.

**Achado para o dono:** os 46 perfis estão públicos e o padrão da coluna é
`'publico'`. A web acredita que é "amigos", porque o passo 2 do
`feed-desligado.sql`, comentado como opcional, nunca rodou.

Custou +14,6 KiB; sobram **161 KiB**. Mutações: 23 de 24, e o que escapou (o
interruptor passando por cima da guarda dos chips) virou caso: 1 de 1.

## 0.19 O Passo 12e (02/10): as anotações no perfil, em lote

Detalhe no ADR 0041. A Privacidade ganhou o par da web:

- **"Esconder todas"**, sem perguntar;
- **"Mostrar todas no perfil"**, com o número na pergunta.

O banco muda primeiro, e o aparelho depois. No meio, o lote toma a **mesma
trava da sincronização** e reescreve, na fila, as edições de anotação
pendentes com a marca nova. Sem isso, uma edição offline antiga desfaria o
lote ao subir.

Um mutante que escapou levou a um **defeito real**: a pergunta do sistema
esquecida aberta disparava um segundo lote. A trava da tela virou `useRef`.

Custou +14,0 KiB; sobram **147 KiB**. Mutações: 20 de 21 depois da correção,
e o último virou caso: 1 de 1.

## 0.20 O Passo 12f (02/10): exportar a estante

Detalhe no ADR 0042. A Conta abre **Dados e backup**, que exporta o mesmo
`.json` da web. A prova é por vetor e com ida e volta: a obra desce pelo
caminho do app e sai igual ao `limparObra` da web.

- **O que sai:** a estante inteira do aparelho, com as arquivadas, as que
  não subiram e as anotações, sem a marca de publicar.
- **Para onde vai:** no Android, a pasta escolhida; no iOS, a folha do
  sistema.
- **Quando é "salvo":** só com a confirmação do sistema.
- **A Precavido:** abre com o backup feito no aparelho.

O `expo-file-system` foi declarado: já vinha dentro do Expo, sem código
nativo novo (regra 10 no ADR).

Custou **+64,6 KiB**, uns 55 do JavaScript do `expo-file-system`; sobram
**83 KiB**. Mutações: 18 de 18.

## 0.21 O Passo 12g (02/10): importar um backup

Detalhe no ADR 0043. **Dados e backup** também importa o `.json` da web (e o
do app). O fluxo é: escolher o arquivo (`File.pickFileAsync`, sem
dependência nova), ver a **prévia**, importar com o andamento e ver o que
aconteceu. Nada é gravado antes de a pessoa mandar.

- **As regras da web, por vetor:** tamanho, arquivo, cada obra, a partilha
  em novas, repetidas e inválidas, a frase do fim e o relatório. As
  mensagens são as mesmas, palavra por palavra.
- **O que o banco recusaria aparece antes:** a prévia confere os limites do
  banco e mostra a obra recusada com o motivo. Na web, ela vira falha
  depois de tentar.
- **A gravação é a do 9i:** no aparelho e na fila, em blocos, e entra sem
  internet. O repositório agora leva o resto da obra (link, favorita,
  pasta, volumes, releituras, finalizações, resenha).
- **A volta inteira está provada:** o arquivo da web entra num aparelho
  vazio e sai igual.
- **A prévia só abre depois da primeira descida**, a trava do 9i.
- **O que não entrou:** o que veio errado no arquivo vai num relatório pela
  folha do sistema. O que o aparelho não gravou fica à parte, com o
  conselho de importar o mesmo arquivo de novo.

Custou **+24,9 KiB** (sem dependência nova; o seletor já vinha do 12f); a
folga caiu para **58 KiB**. Mutações: 42 de 42, uma depois de fortalecer o
teste do toque duplo.

## 0.22 O Passo 12h (06/10): exportar todos os dados

Detalhe no ADR 0044. **Dados e backup** exporta também o arquivo de leitura
da web: perfil, obras e anotações, leituras, coleções, amizades, seguidores,
mensagens, grupos, publicações, curtidas, denúncias, avisos e visitas. O
passo "Leve uma cópia antes" da exclusão da conta usa o mesmo botão, e não
manda mais para o site.

- **O manifesto e o arquivo são os da web, por vetor:** 20 fontes, filtros,
  montagem, `incompleto` e as referências ao Storage.
- **Colunas explícitas, nunca o curinga:** a tabela inteira coluna por
  coluna, a partir de `COLUNAS_DO_BANCO`. A RLS decide o que a pessoa lê.
- **Diferenças da web:**
  - as chaves de criptografia da inscrição de aviso não saem;
  - quando nada veio do servidor, não sai arquivo;
  - a tela conta antes o que ainda não subiu deste aparelho.
- **A produção, lida em 03/10:**
  - quatro tabelas legíveis pela pessoa ficam fora das duas exportações
    (`bloqueios`, `depoimentos`, `conversas_lidas`, `molduras_cedidas`);
  - duas tabelas de backup de correções antigas não têm política;
  - as duas coisas são decisão do dono.

Custou **+15,6 KiB**; a folga caiu para **42 KiB**. Mutações: 36 de 36.

**O audit mudou em 06/10.** Dois avisos novos apareceram:

- **`shell-quote`** (crítico): corrigido pela 1.12.0, que cabe na faixa do
  `react-devtools-core`. Só o lockfile mudou.
- **`braces`** (alto): não tem versão corrigida, e entra só pela ferramenta
  de build do Expo (Metro). **O job de audit do CI fica vermelho** até o
  dono decidir a exceção.

## 0.23 O Passo 12i (06/10): a Aparência

Detalhe no ADR 0045. A Conta ganhou a seção **"Este aparelho"**, com a tela
**Aparência**: o tema do sistema, claro ou escuro.

- **Muda na hora**, sem botão de salvar, como na web.
- **Fica no aparelho** (`aparelho:tema`), fora da faxina da conta, como o
  `me-theme` da web.
- **Três escolhas, e não as duas da web:** "do sistema" é o padrão e dá
  para voltar a ele.
- **O sistema acompanha:** a escolha vai ao `Appearance.setColorScheme`,
  para alertas, teclado e seletores.
- **Sem piscar:** a splash espera a escolha ser lida.
- **Ficou de fora** o "Mostrar anotações no card": o card do app nunca
  mostra a anotação.
- **De passagem:** a entrada de Dados e backup na Conta deixou de se
  chamar "Exportar a estante (backup)".

Custou **+7,5 KiB**; a folga caiu para **35 KiB**. Mutações: 21 de 21.

## 0.24 O Passo 12j (06/10): os Bloqueados

Detalhe no ADR 0046. A Conta (Privacidade) abre **Bloqueados**: quem a
pessoa bloqueou, e o botão de desbloquear. É o único caminho para isso,
porque a RLS de `perfis` esconde o bloqueado dos dois lados. O app ainda não
bloqueia (Passo 11).

- **O nome não é buscado:** `ha_bloqueio` é simétrica, e um `nomesDe`
  voltaria sempre vazio. A linha mostra "Pessoa bloqueada", o começo do id
  e o dia do bloqueio.
- **Pergunta antes de desbloquear**, porque no app ainda não dá para
  bloquear de novo.
- **"Desbloqueada" só com a linha apagada devolvida pelo servidor.**
- **Colunas explícitas** (`bloqueado,created_at`).

Custou **+12,0 KiB**; a folga caiu para **23 KiB**. Mutações: 21 de 22,
uma equivalente; um defeito achado pelos mutantes (data que não é texto)
virou caso de teste.

## 0.25 O Passo 12k (06/10): o "Sobre"

Detalhe no ADR 0047. A Conta abre **Sobre**:

- a versão (do `app.json`);
- os **Termos**, a **Política de privacidade** e o **suporte**, que abrem
  as páginas do site no navegador;
- de onde vêm os dados do catálogo: AniList, MangaDex, MangaUpdates, TMDB
  e Open Library, com o aviso que a API do TMDB pede.

A tela de entrar passou a ligar os dois documentos que a pessoa aceita ao
criar a conta. É o que o aceite da loja pede que o revisor ache; **as
páginas ainda têm 15 marcadores PREENCHER**, que são do dono.

**De passagem, os testes instáveis.** A cópia limpa achou testes que
falhavam sob carga. A causa era `expect(elemento).toBeNull()` dentro de
`waitFor`, que formata o elemento inteiro a cada volta (1,2 s contra
76 ms). O ajudante `sumiu` (`src/testes/esperar.ts`) cobre as 10 esperas
desse tipo.

Custou **+5,4 KiB**; a folga caiu para **17 KiB**. Mutações: 14 de 14.

## 0.26 O Passo 14a (06/10): zero avisos de lint

Detalhe no ADR 0048. Os quatro avisos de `set-state-in-effect` que
sobravam (`useSessao`, Sincronização, aba Ler e `useSessaoLeitura`)
acabaram, e **a regra voltou a ser erro**, com `--max-warnings 0`.

- **`useSessao`:** sem configuração, o estado já nasce "pronto".
- **Aba Ler e `useSessaoLeitura`:** o guardado leva a chave da sessão a que
  pertence (`nucleo/daSessao.valorDaChave`) e cai no padrão quando ela muda,
  sem ninguém apagar nada.
- **Sincronização:** o estado muda só dentro dos `.then`.

A Sincronização ganhou o primeiro teste de tela, e o `useSessao` o
primeiro teste de hook. O pacote encolheu 0,4 KiB (**folga de 18 KiB**).
Mutações: 7 de 10 pegos e 1 equivalente (a condição redundante saiu do
código). **Os dois que escaparam mostram um vão antigo:** a aba Ler e o
`useSessaoLeitura` não têm teste de render.

## 0.27 O Passo 14b (06/10): a aba Ler testada

Detalhe no ADR 0049. O vão do 14a fechou: o `useSessaoLeitura` (21 casos)
e a aba Ler (23) ganharam teste de render, com a sessão no SQLite em
memória.

- **Um defeito achado:** o alerta de encerrar dizia "+2 cap.**.** O
  progresso já está salvo", com ponto duplo em 5 dos 6 tipos. Corrigido.
- **Sob carga**, 8 de 8.
- Mutações: 38 de 38 (37 na primeira rodada; o que escapou pediu um caso
  novo). O pacote cresceu 36 bytes; a folga continua em 18 KiB.

## 0.28 O Passo 14c (06/10): Entrar testada

Detalhe no ADR 0050. A tela Entrar ganhou teste de render (17 casos). Ele
achou dois defeitos, e os dois se repetiam em outras telas:

- **O botão ocupado ficava sem nome.** Ocupado, o botão troca o texto pela
  roda de carregamento, e o leitor de tela dizia só "botão". Corrigido em
  Entrar, Sair da conta e Apagar a minha conta; a busca da Nova obra passou
  a dizer que está ocupada.
- **Dois toques mandavam dois pedidos.** A guarda lia o estado da última
  renderização, e não protegia nada antes de a tela redesenhar. Os cinco
  lugares (Entrar, conferir a senha, **apagar a conta**, sair e buscar)
  passaram à trava por referência do ADR 0041.
- Mutações: 36 de 36. O pacote cresceu 511 bytes; a folga é de 17 KiB.

## 0.29 O Passo 14d (06/10): a Estante testada

Detalhe no ADR 0051. A aba Estante ganhou teste de render (28 casos, em
`aba-estante.test.tsx`; os componentes continuam em
`estante-tela.test.tsx`). **Com ela, as 20 telas têm teste de render.**

O teste achou dois defeitos na leitura que falha:

- **a tela dizia "Estante vazia" e "0 obras"** junto com o aviso de erro,
  sem ter conseguido ler. Agora a contagem diz "Estante não lida", e a
  mensagem de vazio não aparece;
- **o aviso da falha ficava na tela** depois de uma leitura que deu certo.
  Agora a leitura seguinte o tira.

Mutações: 40 de 40 (39 na primeira rodada). O pacote cresceu 314 bytes; a
folga continua em 17 KiB.

## 0.30 O Passo 14e (06/10): nomes acessíveis conferidos

Detalhe no ADR 0052. Depois de **todo** caso de teste que desenha alguma
coisa, uma varredura (`src/testes/acessivel.ts`, chamada no
`preparar.ts`) confere que todo elemento tocável e todo campo de texto têm
nome para o leitor de tela.

- **Hoje o app está limpo:** nenhum achado em 429 casos com tela. A
  conferência é a catraca, e pegou os quatro mutantes que tiravam um nome
  real.
- **O inventário dos alvos de toque** achou três pequenos na
  Sincronização. Agora têm 48, 48 e 44.
- **O ajudante tem teste de controle** (12 casos). As mutações dele
  mudaram duas regras: o rótulo em branco é acusado, e "escondido" exige os
  dois sistemas.

Mutações: 20 de 20. O pacote cresceu 11 bytes; a folga continua em 17 KiB.

## 0.31 O Passo 14f (06/10): o contraste com transparência

Detalhe no ADR 0053. O teste de contraste passou a misturar as cores
`rgba` ao fundo antes de medir, e cobre os pares que faltavam: o texto
secundário nos seis fundos onde aparece, a dica, e os status, o erro e o
sucesso sobre o cartão (no escuro, mais claro que o papel). **Todos passam
AA; nenhuma cor mudou.** Mutações: 8 de 8. O app não mudou.

## 0.32 O Passo 14g (06/10): o movimento reduzido e o texto ampliado

Detalhe no ADR 0054.

- **As três folhas** (filtros, ficha, escolha do título) só aparecem, sem
  deslizar, quando o "reduzir movimento" do sistema está ligado
  (`useMovimentoReduzido`, em `src/design/acessibilidade.ts`).
- **Os seis símbolos em caixa fixa** (o ✓, o −1 e o +1, as setas) param
  de crescer em 1,5×; o texto de verdade continua sem teto. Nada no app
  trava o tamanho do texto do sistema.
- **O teste fixa as duas coisas no código-fonte**: toda folha nova tem de
  usar a entrada certa.

Mutações: 12 de 12. Custou **+1,7 KiB**; a folga caiu para **15 KiB**.

## 0.33 A versão de teste (06/10): o perfil e o roteiro

Detalhe no ADR 0055. O dono pediu uma versão para validar no aparelho.

- **O `eas.json` ganhou o perfil `teste`:** um APK interno que roda
  sozinho, sem o Metro, e que não é development client.
- **`docs/ROTEIRO-DE-VALIDACAO.md`** diz o que validar no aparelho, área
  por área.
- **O APK sai do GitHub Actions** (`.github/workflows/apk-de-teste.yml`),
  porque este ambiente não baixa o Android SDK (`dl.google.com`
  bloqueado). O primeiro APK saiu em 06/10: run 37543354489, 36,6 MB, 31
  minutos de runner, artefato válido até 20/10. Para um APK novo, muda-se
  a linha "pedido" do workflow.
- **O iPhone** depende da conta de desenvolvedor Apple.
---

## 0.34 O Passo 16a (06/10): o que o primeiro APK mostrou

Detalhe no ADR 0056. O dono instalou o APK e mandou quatro capturas: "ta
bem feinho e cágado". No Perfil, toda mudança voltava de tela, e o
histórico embaralhava. Não havia botão rápido para a Pilha.

- **A causa do "voltava", pelas capturas:** o fim das telas ficava atrás
  da barra do Android. As setas da última insígnia ficavam sob o "◁" do
  sistema, que levava o toque. **Agora a `Tela` soma a barra do sistema ao
  fim da rolagem**, fora das abas.
- **O histórico embaralhado:** a porta da Conta estava em toda tela e
  empilhava Contas. **Agora ela só existe nas quatro abas.** Nas telas
  abertas por cima, o topo é "Voltar", título e "Início"; o "Início"
  desempilha tudo até a Pilha (`router.dismissTo("/")`).
- **A barra de abas** perdeu a vaga vazia da Social. "DESCOBRIR" cabe numa
  linha, e o "Ler" tem ícone.
- **A dica da busca da Descobrir** cabe numa linha, e o "Trocar" das
  Recomendadas ficou alinhado ao título. No Entrar, o "Ver" da senha
  ficou rente ao campo.
- **O primeiro teste com o Expo Router de verdade**
  (`topo-no-roteador.test.tsx`, com `renderRouter`). Para ele rodar, o
  `standard-navigation` entrou na lista do Jest.
- **O roteiro ganhou a seção 0**, com o que conferir no APK novo.
- **O segundo APK saiu em 07/10:** run 37549999477, 36,6 MB, 28 minutos
  de runner, artefato válido até 21/10. Foi pedido mudando a linha
  "pedido" do `apk-de-teste.yml`.

Mutações: 27 de 27. Testes: 3.432. Custou **+2,2 KiB**; a folga caiu para
**13 KiB**. Nada disto foi visto num aparelho ainda.

## 0.35 O Passo 16b (07/10): o desenho do site

Detalhe no ADR 0057. O dono viu o segundo APK e achou o app "sem graça perto
do site", com "probleminha ali e aqui". Pediu para ver a tela antes do
próximo APK.

- **A prévia (`docs/previa/`):** o app exportado para a web, com o código
  de verdade e um SQLite no navegador, e o site com um Supabase de
  mentira. Os prints saem em 412 pontos. Nada disso entra no app: o
  `react-native-web` é instalado com `--no-save`, fora do repositório.
- **O que mudou:**
  - o cartão da obra virou o `.card` do site;
  - a capa sem imagem tem a inicial sempre por baixo — o quadrado vazio
    do TMDB era uma imagem que nunca chegou;
  - a Estante tem a busca, uma linha de controles, as abas numa fileira
    com contagem e o "+" redondo;
  - o topo e a barra de baixo são os do site;
  - o fundo é pontilhado;
  - as lombadas mostram o nome inteiro;
  - o Ler perdeu a moldura dupla;
  - a Descobrir não quebra mais "Ver na estante".
- **As prévias foram mandadas ao dono antes do APK** (antes × depois, e
  site × app).

Mutações: 21 de 21. Testes: 3.449. **Tamanho: +12,8 KiB**, e o teto ficou a
484 bytes no iOS e 752 no Android. **O dono decidiu em 07/10 subir o teto**
para o medido mais 256 KiB (iOS 5.372.000, Android 6.639.000).

**O dono viu as prévias e pediu ajustes antes do APK** (07/10).

## 0.36 O Passo 16c (07/10): o vermelho com sentido

Detalhe no ADR 0058. O dono mandou a Descobrir do segundo APK e perguntou
se o "laranja" do Ler era a aba marcada: **não era** — o Ler era um
quadrado vermelho fixo (ADR 0004) —, e ele achou "bem feio". Pediu para
continuar melhorando a aparência.

- **A barra de baixo:** as quatro abas iguais, e o vermelho (o risco e o
  ícone) só na aba aberta. O Ler continua no meio, sem o quadrado.
- **O vermelho saiu dos botões de rotina:** o +1 (cartão, Pilha e
  detalhe) e o "＋ Fila" viraram papel com borda, como no site. "Na
  estante" é verde.
- **A Descobrir:** as linhas com moldura, as ações das Recomendadas
  empilhadas, os gêneros em chips leves, a semana vazia numa caixa
  tracejada, e as Populares em cartões com a posição (1, 2, 3…).
- **O resto:** vão em cima dos títulos de seção, uma unidade por linha
  nas Estatísticas, a sombra que estica com o cartão, e a inicial no
  Perfil.

Mutações: 22 de 22. Testes: 3.459. Custou **+3,0 KiB**; a folga era de
**252 KiB**. O dono viu as prévias e pediu mais ajustes: os ícones (0.37).

## 0.37 O Passo 16d (07/10): os ícones do site

Detalhe no ADR 0059. O dono pediu os "ícones criados para o site" no lugar
dos padrão.

- **Os desenhos são os do `Icons.jsx`, traço por traço**, e um teste
  compara a geometria dos 29 com a do site.
- **Saíram os emojis do sistema:**
  - 📚📺🎭🌸🎬 nos tipos (agora o `IconeTipo`);
  - 🔥 na sequência (agora a chama acesa ou apagada);
  - 🔎, ✎ e o "›".
- **A Conta ganhou um ícone por linha**, como as Configurações da web.
- **A meta tem o alvo e o troféu**, e o link das Estatísticas tem o
  gráfico.
- **Na barra:** a Descobrir é o globo (o "For you" do site), e a Pilha é a
  casa (no site, a pasta quer dizer pasta).
- **O que o site mantém em texto** (↻, ★, ↺, 🏁, ✓, ✕) ficou em texto.

Mutações: 18 de 18. Testes: 3.503. Custou **+9,4 KiB**; a folga é de
**243 KiB**. Prévias mandadas ao dono; **o APK espera o "pode gerar" dele.**

## 0.38 O Passo 16e (07/10): o Perfil do site

Detalhe no ADR 0060. O dono comparou o Perfil do app com o do site e
aprovou os dois ajustes propostos.

- **O Perfil é a pilha de cartões do site**, com a moldura e a alça
  vermelha pendurada (`CartoesDoPerfil.tsx`):
  - o topo (nome, título, insígnias, "Leitor desde", nível e as quatro
    caixinhas), a sequência, o título, as insígnias e o "Lendo agora";
  - o acervo: os números de "Anime, séries & filmes" e "Mangá & livros",
    o diário e as favoritas (`BlocosDoPerfil.tsx`).
- **A conta de cada bloco é porte da web com vetor** (`statsPerfil`,
  `diario`, `lendoAgora`, `vitrine.json`).
- **A pessoa do topo abre o Perfil.** "Perfil | Configurações" no alto
  das duas telas; trocar substitui a tela, não empilha. A Conta virou
  "Configurações".
- **Ficou de fora:** destaques, obra da vez, "lendo agora" escolhido à
  mão, em exibição, maratona, amigos, depoimentos, bio e foto (ver o ADR).

Mutações: 42 de 42. Testes: 3.575. Custou **+32,8 KiB**; a folga é de
**210 KiB**.

**O terceiro APK de teste saiu em 07/10** (Passos 16b a 16e), com o "pode
gerar" do dono: run 37694458139 do `apk-de-teste.yml`, ~31 minutos de
runner, artefato `estanty-teste` (34,9 MiB) válido até 21/10. O dono pediu
para deixar as **molduras do avatar** (as 13 do site, `lib/molduras.js` e
`MolduraArte.jsx`) para depois: o app ainda não tem nenhuma. A proposta
feita: as 7 simples e as 3 desenhadas sem dependência nova; o fogo da
Chama e da Sombra animado pede biblioteca de desenho (regra 10, decisão
dele) ou uma versão parada. (Feito no Passo 16m, seção 0.46: as 14, com
a arte do site numa WebView.)

## 0.39 O Passo 16f (08/10): o banco depois da queda de rede

Detalhe no ADR 0061. No terceiro APK, depois de uma queda de rede, a
Estante e o Perfil disseram que não conseguiam ler o aparelho, por
minutos.

- **A corrida da transação** (`dados/banco.ts`): o contador subia depois
  de um `await`, e duas transações do mesmo instante mandavam dois
  `BEGIN` — o `ROLLBACK` da segunda desfazia a primeira. Corrigido; a
  transação órfã é confirmada antes da nova.
- **A leitura tenta de novo** nos erros passageiros (três vezes, em
  menos de 1 s).
- **A Estante, o Perfil e as Estatísticas tentam de novo sozinhos** (1,5
  e 4 s); o Perfil relê quando a estante muda e tem "Tentar de novo".
- **A causa exata não está provada:** o erro só vai para o console. Se
  voltar, mostrar o código do SQLite na tela.

Mutações: 14 de 14. Testes: 3.588. Custou **+4,8 KiB**; a folga é de
**205 KiB**. **O quarto APK espera o "pode gerar" do dono.**

## 0.40 O Passo 16g (03/12): o desenho do Steely

Detalhe no ADR 0062. O dono pediu o design e o uso do app "baseado nos
protótipos do nosso aplicativo Steely" (o app da escola dele; os
protótipos e os tokens foram só lidos).

- **As cores são as do site; do Steely vem o estilo.** A primeira versão
  trouxe a paleta marinho do Steely; o dono pediu "manter as cores do
  site padrão, só deixar no mesmo estilo", e a paleta voltou, valor por
  valor. Tokens novos, tirados dela: `contorno` (a borda do campo) e
  `veu` (o fundo atrás das folhas); os tons ralos saem de `tom()`
  (`src/design/tom.ts`).
- **O cartão é chapado** (`Cartao`, no lugar da `Sombra`): borda de 1,
  canto de 12 ou 18. Saíram a sombra deslocada, a faixa do status, a
  caixa alta, o pontilhado, a alça do Perfil e a letra de máquina.
- **A barra de baixo tem o "+" no meio** (abre a Nova obra de qualquer
  aba); o "+" flutuante da Estante saiu. A aba aberta tem a pílula no tom
  do vermelho. **Risco:** o dono já leu um vermelho fixo no meio como
  seleção (ADR 0058) — perguntar.
- **O contraste mandou no desenho:** o status como texto sobre o próprio
  tom reprova no claro (3,69), então os selos são a tinta com um ponto
  da cor; o dourado como ícone também (1,86), e a Aparência usa a
  `badgeRatingInk`. Tudo no `contraste.test`.
- **Configurações em listas agrupadas**; **Nova obra e Editar com o
  botão preso embaixo**; a Pilha com a sessão aberta em aviso.
- **Fonte nova:** Space Grotesk 700 (regra 10 no ADR).

Mutações: 25 de 25. Testes: 3.604. Custou **+83,9 KiB** nas duas
plataformas (a fonte; o bundle diminuiu); a folga é de **121 KiB**.
**Prévias de antes e depois mandadas ao dono; o APK espera o "pode
gerar" dele.**

## 0.41 O Passo 16h (04/12): a conexão única do banco

Detalhe no ADR 0063. No APK do Passo 16g, a Estante, o Perfil, a Obra e
as Recomendadas falharam ao ler o banco do aparelho minutos depois de
abrir, com os dados da conta limpos e o servidor respondendo.

- **A causa:** `banco.ts` e `local.ts` abriam o banco cada um por si e
  guardavam a conexão depois do `await`; na abertura, vários pedidos
  abriam juntos. No Android, cada abertura é um embrulho JS novo da mesma
  conexão nativa, e o embrulho órfão a **fecha** quando o coletor de lixo
  o recolhe.
- **A correção:** `src/dados/conexao.ts` abre o banco uma vez e guarda a
  promessa; os dois arquivos usam ela. Quem abrir o banco por fora traz
  a corrida de volta.
- **As telas:** a Obra que não pôde ser lida diz isso, com "Tentar de
  novo" (não mais "não está mais na estante"); as Recomendadas sem a
  estante dizem isso, em vez de carregar para sempre.
- **O backend (sem mudança, para o dono decidir):** `buscar-trakt` e
  `avisar-capitulos` não estão publicadas (o importador do Trakt do site
  recebe 404); a migração `push_nativo` não está aplicada; os avisos do
  advisor seguem.

Testes: 3.612 (133 suítes), linhas 95,28%. +~1,1 KiB no Android; folga
de 120 KiB. **A prova é o próximo APK, no aparelho do dono** (roteiro,
item 0h); ele espera o "pode gerar".

## 0.42 O Passo 16i (04/12): a conferência de ponta a ponta

O dono pediu para validar o app inteiro (desenho coerente, sem bug de
desenho, tudo funcionando) e trocar "Pilha" por "Home".

- **"Home":** o nome da primeira aba, o título dela e as frases de
  arquivar da Obra. O código continua chamando a tela de Pilha (nome
  interno, arquivos e comentários).
- **Como foi conferido:** a prévia web semeada (no scratchpad, sem
  servidor) fotografou as 20 telas no escuro e no claro, roladas, com uma
  varredura automática (coisa fora da tela, texto sobreposto, alvo
  pequeno, erro da página); e um roteiro tocou 18 fluxos: +1 na Home,
  abas, busca e filtros da Estante, grade/lombadas, abrir a obra, mudar
  status, dar nota, editar e cancelar, Início, "+" da barra, criar obra e
  achá-la na Estante, sessão do Ler, gênero no Descobrir, Perfil e
  Configurações, Sobre. Os 18 passaram.
- **O que estava errado e foi corrigido:**
  - o nome "Adicionar" ficava 8 pt abaixo dos outros nomes da barra; o
    círculo agora sobe e termina na altura dos ícones;
  - o Sobre tinha os documentos em pílulas soltas; agora usa as linhas
    agrupadas das Configurações (`LinhaDeMenu` ganhou `papel="link"`);
  - a tela acesa do Ler: desligar o que nunca ligou rejeitava, e a
    rejeição ficava solta; agora vai ao aviso do registro.
- **Visto e deixado como está:** as meias-estrelas da nota têm 15 pt de
  largura cada (a estrela inteira, 30); os textos que "sobrepõem" na
  varredura são conteúdo rolando por baixo do topo e da barra, que são
  opacos; os interruptores da prévia são os da web, não os do Android.

Testes: 3.615 (133 suítes), linhas 95,28%. Android 6 516 558 bytes,
folga 120 KiB. **O APK espera o "pode gerar" do dono.**

## 0.43 O Passo 16j (04/12): o carimbo do site

Detalhe no ADR 0064. O dono pediu que o app lembre "minimamente o site e
o estilo em que tudo começou". Duas marcas do site, e só duas: a sombra
dura com borda de 2 na tinta (`Carimbo`) no +1 e no "+" da barra — o que
registra leitura —, e a Anton em caixa alta nos títulos das abas. O resto
segue o ADR 0062. Testes: 3.620; folga de 119 KiB no Android. **O APK
espera o "pode gerar" do dono.**

## 0.44 O Passo 16k (04/12): os cantos curtos

Detalhe no ADR 0065. "Deixar tudo meio quadrado": `raio` ficou 4, 6 e 8
(era 8, 12 e 18), a pílula saiu e `raio.redondo` ficou só para o avatar e
a estrela da capa. O "+" da barra virou um quadrado carimbado.

## 0.45 O Passo 16l (04/12): as bordas do site e o avatar quadrado

Detalhe no ADR 0066. A borda do site — 2, na tinta — em toda caixa
(`borda.padrao` 1 → 2; `cor.linha`/`cor.contorno` → `cor.ink` nas
bordas). Divisórias, gráficos e o que está desligado seguem apagados. O
avatar do topo e o do Perfil viraram quadradinhos (`raio.medio`). Testes:
3.620; folga de 119 KiB.

## 0.46 O Passo 16m (04/12): as molduras do site, paradas e vivas

Detalhe no ADR 0067. O avatar do topo (parado) e o do Perfil (vivo)
mostram a foto (`avatar_url`) e a moldura escolhida no site, com a cor
dela ou a do perfil. A arte é a do próprio site, gerada por
`scripts/gerar-molduras.mjs` (rodar de novo quando uma moldura mudar: o
`molduras-pacote.test` avisa) e desenhada numa WebView
(`react-native-webview`, regra 10 no ADR); a Chama e a Sombra vivas são o
fogo em canvas do site. A arte vai em LZMA (72 KB, contra 102 em gzip) e
um decodificador próprio a abre. Testes: 3.656. **Folga de 3 KiB** no
orçamento: o próximo passo com tela pede a conta nova do dono.

**O quarto APK de teste saiu em 04/12** (Passos 16g a 16m), com o "pode
gerar" do dono: run 47368628398 do `apk-de-teste.yml`, ~33 minutos de
runner, artefato `estanty-teste` (35,2 MiB) válido até 18/12. O que
conferir nele: o ROTEIRO, seções 0h a 0m.

## 0.47 O Passo 16n (04/12): as Configurações do site e o Perfil resumido

Detalhe no ADR 0068. As Configurações viraram o índice de categorias do
site (fechadas ao abrir, cada uma com a frase do que tem dentro). Duas
telas novas: "Sua conta" (nome, @nick e bio, com as regras do
`useSalvarConta` do site) e "Segurança" (trocar a senha com a atual
conferida antes; sair dos outros aparelhos). O Perfil ficou resumido
com "ver mais" (Diário, Favoritas, a grade das insígnias), e os dois
defeitos dos prints (o "Leitor desde" vazando, "Apaixon ado") saíram. A
Nova obra ganhou o Buscar na altura do campo, o progresso lado a lado e
os chips em grade. Testes: 3.695. **O teto do orçamento subiu** com o
aval do dono (o medido + 256 KiB): folga de 256 KiB.

## 0.48 O Passo 16o (04/12): Personalizar e os detalhes da obra nova

Detalhe no ADR 0069. Tela nova "Personalizar" (Configurações → Aparência,
ou o botão no Perfil): trocar a moldura (as trancadas dizem como se
ganham, com o progresso), a cor da moldura, a cor do perfil e o status
(emoji, frase e prazo), tudo gravado na hora. O catálogo das molduras e
os nomes das cores vêm do site pelo gerador. A moldura já guardada conta
como liberada (o aparelho só vê 182 dias de leitura). O Perfil mostra o
status. A Nova obra ganhou "Mais detalhes": nota, favorito, pasta, link,
capa, capítulo inicial, temporada e anotação, conferidos antes de a obra
entrar. Foto, banner e blocos do perfil seguem só no site. Folga do
orçamento: 224 KiB.

**Passo 16p (04/12):** conferência das molduras, site × app, pixel a
pixel (atualização no ADR 0067). Catálogo, paleta e a lista do banco
batem; viva e animação idênticas; a parada passou a ser o SVG parado do
site (antes faltavam 2 ladrilhos na Grade, e o Vampiro mudava de pose).
Folga: 183 KiB.

**Passo 16q (04/12):** no APK, a Soneca vinha sem a Kuromi e as Orelhas
falhavam: a WebView do Android abria a página sem endereço, e os
`url(#…)` da arte (filtros, recortes, máscaras) não resolviam. A `source`
da moldura agora leva `baseUrl: "about:blank"` (ADR 0067, atualização).
Falta conferir num APK novo.

**O APK dos Passos 16h a 16p saiu em 04/12**, do `main` b46fd89 (PR
#372): run 47390354933, artefato `estanty-teste`, 37,0 MB (36 992 444
bytes), válido até 18/12. É anterior ao 16q: nele, a Soneca vem sem a
Kuromi e as Orelhas falham, como o dono viu.

**O APK com o 16q saiu em 04/12**, com o "pode gerar" do dono, do `main`
e307d79 (PR #373): run 47398718540, artefato `estanty-teste`, 37,0 MB
(36 992 285 bytes), válido até 18/12. Falta o dono conferir as molduras
no aparelho (roteiro, seção 0p).

**Passo 16r (04/12):** no APK do 16q, a Soneca voltou, mas a Orelhas
animada ainda perdia partes. A viva passa a andar em passos (12 por
segundo com `feTurbulence`, 30 nas outras), em vez de 60 quadros que
refazem os filtros (ADR 0067, atualização). A Nova obra oferece as tags
que já existem nas outras obras ("Suas tags"), das mais usadas para as
menos, filtradas pelo pedaço digitado. Folga: 179 KiB. Falta o APK.
No APK do 16q a Soneca seguia sem a Kuromi: some o que está num
`animateTransform`, e só na viva (a parada sai inteira). O 16r usa o
mesmo caminho da parada; as animações foram conferidas app × site no
Chromium (no máximo 0,02% de diferença). Confirmação no próximo APK.

**O APK com o 16r saiu em 04/12**, com o "pode gerar" do dono, do `main`
7eee8b2 (PR #374): run 47432669900, artefato `estanty-teste`, 37,0 MB
(36 993 520 bytes), válido até 18/12. A 1ª tentativa caiu no Gradle, que
não baixou o plugin `foojay-resolver-convention` 1.0.0 do portal (rede,
sem mudança no código); a 2ª passou. Falta o dono conferir a Kuromi, a
Orelhas inteira e as "Suas tags" (roteiro, seção 0p).

**Passo 16s (05/12):** no APK do 16r (vídeo do dono), a Soneca seguia sem
a Kuromi e a cama. Some o que está num `animateTransform`, mesmo com o
relógio parado. O script da página passa a escrever os movimentos
(`animateTransform` e `animateMotion`) ele mesmo, na viva e na parada;
conferido app × site no Chromium (no máximo 0,029%). Folga: 175 KiB.
Falta o APK.

**Passo 16t (05/12):** o app validado numa cópia limpa (lint, Prettier,
`tsc`, 142 suítes e 3.740 testes antes do passo, audit e SDK) e quatro
controles que mal se viam, achados na prévia (ADR 0070): o interruptor
desligado (agora um componente só, `Interruptor`, com as cores do
site), o modo aberto da Estante (a marca de tinta), as barras comuns dos
gráficos (a borda na tinta) e a escolha do tema (o círculo do rádio). O
`montar.sh` da prévia não montava desde o 16m (faltava o `.lzma`).
Depois: 143 suítes, 3.752 testes. Folga: 174 KiB. Na segunda rodada
("Valida mais"): vetores sem deriva, o manifesto do Android lido, e uma
varredura das 23 rotas nos dois temas a 412 e a 360 (zero erros de
página, nada vazando). Ela achou as meias-estrelas da nota com 15 de
largura (agora 24, e a estrela do site), quatro controles abaixo de 48
(agora com folga ou piso) e dois textos cortados a 360. Depois: 144
suítes, 3.759 testes. Falta o APK.

**Passo 16u (05/12):** o dono decidiu instalar o `expo-system-ui`
(pendência do ADR 0055). O tema já seguia sem ele; o que faltava era a
cor da janela nativa atrás das telas, que ficava no branco ou cinza do
Android. A janela nasce na cor da abertura (`backgroundColor` no
`app.json`) e o `ProvedorDeTema` a pinta com o papel do tema a cada troca
(ADR 0071). 144 suítes, 3.762 testes. Folga: 171 KiB. Falta o APK, e a
prévia precisa ser montada de novo.

**Passo 16v (05/12):** com o APK do merge, o dono viu a Kuromi e a
Orelhas ainda quebradas. O 16s já tinha tirado o SMIL dos movimentos, e
o defeito ficou: no Android, o que falha é o `transform` de um grupo já
desenhado mudar, com filtro em volta ou dentro. Agora, nos movimentos
discretos (a Soneca e a Orelhas inteiras), cada pose é uma cópia do
grupo já na posição, e o script só troca qual aparece (ADR 0067). No
Chromium, o desenho é o mesmo do 16s, quadro a quadro. 145 suítes,
3.765 testes. Folga: 168 KiB. Falta o APK.

**Passo 16w (05/12):** o dono escolheu, de uma lista de ideias de
usabilidade, deslizar o cartão da Estante (ADR 0072). Para a direita,
+1 capítulo; para a esquerda, Lendo ↔ Em pausa (a Fila e o Dropado
voltam a Lendo), com Desfazer. A finalizada não desliza. Sem biblioteca
nova: o sistema de toque do React Native e o `Animated`. O aviso com
Desfazer desceu do cabeçalho para baixo da lista, perto do dedo.
146 suítes, 3.798 testes; 14 de 14 mutantes pegos. Folga: 159 KiB. Falta o APK.

**Passo 16x (05/12):** o dono pediu ideias para o app lembrar o site e
deixou a escolha comigo ("O que achar melhor"). Foram o cartão da obra e
as abas da Estante (ADR 0073): a faixa do status na borda, o nome e o
capítulo em Anton, o selo e as abas em caixa alta com peso 800, e Todos
aceso na tinta em vez do vermelho. A sombra dura não veio: continua só
no +1 e no "+". Ficaram para depois o topo com a borda vermelha e a
barra de abas com a tela vazia tracejada. 146 suítes, 3.802 testes.
Folga: 159 KiB. Falta o APK.

**Passo 16y (05/12):** o dono mandou continuar ("Pode continua") depois
do merge do 16x. Foram as duas ideias que tinham ficado (ADR 0074): o
topo com a borda vermelha do `.masthead` do site, na aba e na tela por
cima; a barra de abas com o risco vermelho da `.bnav-marca` em cima da
aba aberta, no lugar da pílula rosada; e a Estante vazia na caixa
tracejada do `.empty`, com título em Anton. A frase da estante vazia
ainda mandava tocar no "+" "no canto" (ele está no meio da barra desde o
ADR 0062). 146 suítes, 3.807 testes. Folga: 158 KiB no iOS, 159 no
Android. Falta o APK.

**Passo 16z (05/12):** depois de uma rodada de validação das telas que
faltavam, o dono respondeu "pode fazer o que entende ser melhor". Foram
as duas diferenças que mais aparecem (ADR 0075): a escolha acesa deixou o
vermelho e foi para a tinta, como o `.chip.on` do site — nos filtros, na
Privacidade, no tipo de mídia, no Importar, no Perfil, nos gêneros e na
Nova obra, que agora usa o mesmo `Chip` da Estante. O vermelho ficou no
"Mapa | Colunas" (o `.chart-vista` do site) e no status. De quebra, o
"★ Favorita" da Nova obra tinha a letra creme sobre o dourado no claro
(1,94:1); agora é a `sobreGold`. E os botões de apoio do Editar obra, que
eram só a letra, viraram os do formulário do site: `.btn-fetch` (buscar),
`.btn-more` (vincular, tracejado) e `.btn-capa-limpar` (tirar a capa).
146 suítes, 3.817 testes. Folga: 158 KiB nas duas. Falta o APK.

**Passo 16aa (06/12):** o dono validou o APK e a Kuromi e a Orelhas
seguiam quebradas. Com o celular dele no USB, um app de teste no Expo Go
mostrou 8 versões da moldura: com a camada de hardware, nenhuma acerta
(nem a parada); com `androidLayerType="software"`, a página do 16v mostra
a Kuromi, a cama e a Orelhas inteiras, animando. O defeito é da GPU
daquela WebView com os filtros do SVG. A WebView da moldura agora usa a
camada de software (ADR 0067). 146 suítes, 3.817 testes. Falta o APK.

**Passo 16ac (07/12):** no aparelho, a Nova obra de um anime dizia
"Lendo" e guardava os 201 capítulos de Solo Leveling depois de escolher
Overgeared. Agora o status "lendo" sai com o verbo do tipo ("Vendo" num
anime, filme ou série), como o `statusLabel` do site, na Nova obra, na
tela da obra e no selo do cartão. E escolher outra sugestão troca o total
que a anterior pôs; o que a pessoa digitou continua valendo mais.

## 1. O modo de trabalho (não é opcional)

O prompt mestre do dono estabelece regras que valeram em todos os passos e
continuam valendo:

- **Um passo por vez.** Entregar o relatório padrão e **parar**. Só avançar
  com aprovação explícita ("Pode continuar").
- **Diagnóstico antes de código.** Todo passo começa confirmando no código e
  no banco o que ele assume. Documentação e prompt podem estar errados;
  **código e banco decidem.**
- **Nenhum número herdado.** Contagem de teste, cobertura, tabela, tamanho de
  bundle só entram num relatório se foram medidos naquela execução.
- **Sem comentários em `src/design/tokens.ts`** (decisões vão para ADR). Os
  outros arquivos do app-mobile levam comentários explicativos no estilo da
  casa — o prompt pedia nenhum, e essa divergência é consciente e antiga.
- **Entregas rodáveis.** Cada passo que produz código termina com algo que
  roda num aparelho (development build), não um esboço.

**Relatório padrão por passo:** Descobertas · Decisões tomadas · Decisões
pendentes (com recomendação) · Arquivos alterados · Comandos executados com
saída real · Riscos · Rollback · Critérios de aceite (atendido/não atendido,
com evidência) · Proposta do próximo passo. E então **parar**.

### As 12 regras invioláveis

1. Nunca `service_role` no app, num repositório ou num log.
2. Nenhum segredo no Git.
3. Nenhum `select("*")` em tabela que possa devolver dado privado ou de
   terceiro; colunas explícitas sempre.
4. Nenhum SQL destrutivo. Nenhum merge, deploy, publicação de função ou envio
   para loja sem aprovação.
5. Erro nunca silenciado. "Salvo offline" só aparece se a gravação local foi
   confirmada.
6. Autorização nunca só no cliente. RLS e Edge Functions decidem.
7. Token, mensagem privada, anotação e e-mail nunca em log, crash report ou
   analytics.
8. Feed, Kanban e UI em inglês estão fora de escopo.
9. Sem WebView, Capacitor, iframe ou PWA embrulhado.
10. Dependência nova só com justificativa de peso, manutenção, licença e
    permissões.
11. Validação real em iOS **e** Android, incluindo um Android fraco.
12. Privacidade, retenção, exclusão e custo são decisões do dono.

### Onde o trabalho acontece

| pasta | regra |
| --- | --- |
| `app-mobile/` | o app novo. É aqui que se trabalha. |
| `app-react/` | **produção** (Cloudflare Pages, estanty.com.br). Só mudança **aditiva e justificada**, sempre com a suíte web inteira verde. |
| `legacy/` | congelado. Não tocar. |
| `supabase/` | migração nova é **arquivo novo**, aditivo, idempotente, com rollback, registrado em `instalacao/ordem.txt` ou `nao-instala.txt` (o `instalacao-limpa.test.js` cobra isso). |

---

## 2. O que está de pé

Medido em 07/10, ao fechar o Passo 16e: 20 rotas de tela em `app/` (sem
contar os `_layout`), 162 arquivos de fonte em `src/` (sem teste), 130
suítes, **3.575 testes**, 60 ADRs (no 16f: 131 suítes, 3.588 testes,
61 ADRs), 27 vetores gerados com 27 geradores
versionados. **O lint tem zero avisos**, e a catraca está em zero.
`npm run conferir` (lint + prettier + tsc + jest com cobertura) verde **numa
cópia limpa**, e os passos dos dois jobs do `mobile.yml` também. `expo
export`: iOS 4.385 KiB de bundle + 651 KiB de assets, Android 4.678 + 1.595
(o teto está no `orcamento.json`; folga de 210 KiB em 07/10). **O audit está
barrado pelo `braces`** desde 06/10, à espera da decisão do dono (seção
0.22).

O app funciona de ponta a ponta para uma pessoa: **entrar / criar conta →
adicionar obra (com busca no catálogo) → acompanhar capítulo → ver a Pilha
com meta e sequência → detalhe da obra → sair / apagar conta.**

### As peças, e onde elas moram

- **Design system** — `src/design/tokens.ts` (sem comentários, por decisão) e
  `tema.tsx`. Contraste WCAG medido par por par em `src/testes/contraste.test.ts`.
- **Fila offline** — `src/nucleo/fila-regras.ts` (regras puras) +
  `src/sync/fila.ts` (SQLite). Por conta, UUID de cliente, at-least-once,
  duplicata-como-sucesso, consolidação, 7 tentativas, espera de 30 s a 30 min,
  quarentena nunca descartada, um processador por vez via trava no SQLite.
- **Estante local** — `src/recursos/estante/repositorio.ts`. Gravar e
  enfileirar são **uma transação**.
- **História de leitura** — `src/recursos/leituras/`. A meta da semana, a
  sequência e o gráfico são **derivados** dessas linhas, não um contador
  (ADR 0010).
- **Catálogo** — `src/nucleo/catalogo/` só interpreta resposta;
  `src/recursos/catalogo/` só chama. TMDB e MangaDex por Edge Function
  (chave no servidor); AniList e Open Library direto.
- **Auth** — `src/nucleo/auth/` (regras puras) + `src/recursos/auth/`
  (serviço). `app/_layout.tsx` usa `Stack.Protected`: sem sessão a rota de
  dentro **não existe** (ADR 0018).
- **Segurança** — `src/seguranca/logger.ts` (redator), `cofre.ts`
  (SecureStore em pedaços), `instalacao.ts` (limpa sessão herdada do
  Keychain numa instalação nova).

### Os dois mecanismos anti-erro que sustentam tudo

**Vetores gerados, não transcritos (ADR 0007).** Toda regra portada da web
tem um `.json` gerado importando a implementação da web, e um gerador `.mjs`
versionado ao lado. Transcrever à mão foi o que produziu quase todos os
defeitos que achei. Regenerar:

```bash
cd app-react
npx esbuild src/lib/<arquivo>.js --bundle --format=esm --platform=node \
  --outdir=/tmp/claude-0/web
node ../app-mobile/src/nucleo/vetores/gerar-<nome>.mjs
```

O cabeçalho de cada gerador tem o comando exato, e desde 30/09
`src/testes/geradores.test.ts` exige que ele produza o que o gerador
importa. Para regenerar os nove de uma vez, da raiz do repositório:

```bash
for g in app-mobile/src/nucleo/vetores/gerar*.mjs; do
  bash -e -c "$(awk '/^\/\/   /{sub(/^\/\/   /,""); print} /^import/{exit}' $g)"
done
```

**O SQL do repositório é o oráculo (ADR 0009 e 0013).**
`src/testes/sql-do-repo.ts` lê `supabase/*.sql` em tempo de teste e exige que
`COLUNAS_DO_BANCO` e os limites do app batam com os `create table` e os
`check`. Foi assim que caíram sete tabelas transcritas erradas. Desde 30/09
ele lê os arquivos **na ordem de `instalacao/ordem.txt`**, e não no alfabeto
— a última definição de uma restrição é a que vale (ADR 0022).

---

## 3. Medido em 30/09/2026 (não presumido)

Consultei o projeto de produção pelo MCP do Supabase. Isto substitui várias
afirmações minhas dos relatórios anteriores:

| fato | valor |
| --- | --- |
| `denuncias.denunciante_id` aceita nulo | **YES** (era `NO` — o P0 caiu) |
| `denuncias.alvo_dono_id` aceita nulo | YES |
| Edge Function `apagar-conta` | **ACTIVE, v1, publicada em 06/09/2026** |
| `metas` tem `lidos`, não tem `feitos` | confirma a correção do Passo 8 |
| checks `not valid` pendentes em `public` | **nenhum** — as 7 que o app confere estão validadas |
| tabela `push_nativo` | **NÃO existe** — a minha migração do Passo 5 nunca rodou |
| `pg_cron` | instalado, com 3 jobs — **nenhum** é a retenção de `erros` |

### Três coisas que eu afirmei e estavam erradas

1. **"`apagar-conta` pode não estar publicada"** — está, desde 06/09. Os ADRs
   0019 e 0021 dizem que falta publicar; **isso não é mais verdade.**
2. **"As restrições estão todas `not valid`"** (ADR 0013) — estão validadas.
   Corrigido no próprio ADR em 30/09.
3. **Método:** três vezes nesta sessão eu tirei conclusão de *presença de
   string* em vez de *valor*: `api_key` e `sb-` no bundle (os dois eram falso
   positivo), e `NSAllowsArbitraryLoads` no Info.plist (ATS está **ligado**,
   valor `<false/>`). Marcador de menos de 3 caracteres num binário de 3,5 MB
   não prova nada; em UTF-16 acham-se até emojis que o app nunca viu.

### E uma quarta, achada pela sessão de 30/09

4. **"Duas coisas em produção que não estão no repositório."** Estão — no
   `main`. A Edge Function `catalogo-verificado` tem fonte e testes em
   `supabase/functions/catalogo-verificado/` e migração em
   `supabase/catalogo-verificado.sql`; o schema `interno` (`catalogo_votos`,
   `limites`, `marcos` e outros) nasce em `limites-de-uso.sql` e
   `catalogo-com-fronteira.sql`. A busca foi feita só no branch do app, que
   estava 20 dias atrás. Com o `main` fundido, os dois estão aqui também.

A lição é a da seção 0: **o repositório é o `main`**, e não o branch em que
se está. Antes de afirmar que algo "não existe no repositório", procure com
`git grep ... origin/main`.

Também: `supabase/functions/buscar-trakt` existe no repo e **não** está
publicada (medido em 30/09 pela sessão anterior; não remedido).

Antes de mexer em catálogo ou em `midias`, leia
`supabase/catalogo-verificado.sql` e `catalogo-corte.sql`: desde 24/09
(`bb7306f`) o catálogo **só se escreve pelo servidor**, e as duas portas
antigas foram cortadas.

---

## 4. O que falta — e o gargalo mudou

O gargalo **não é mais código nem servidor**. É aparelho.

### Bloqueios que só o dono resolve

1. **Conta de desenvolvedor Apple e Google.** Sem isso não há `eas build`.
   Ela também confirma ou troca o `bundleIdentifier` `br.com.estanty.app`,
   que **eu inventei**: trocar depois de publicar é impossível na Apple e
   cria um app novo na Play.
2. **As quatro URLs públicas** (privacidade, termos, suporte, exclusão) e o
   **e-mail de suporte com SLA**. As páginas existem em `app-react/public/`
   com **15 marcadores `PREENCHER`**.
3. **Team ID da Apple** e **impressão SHA-256 da chave de assinatura do
   Android**, para os arquivos `public/.well-known/` (hoje com placeholders).
   Sem eles não há link universal — é por isso que a recuperação de senha
   manda para o site em vez de voltar ao app.
4. **Retenção de `erros`**: a política de privacidade promete 90 dias e não há
   job. `pg_cron` já está instalado; falta rodar `supabase/erros-retencao.sql`
   e agendar.
5. **Seis segredos da sonda de RLS**, para rodar `supabase/sondar-rls.mjs`.
6. **Quem modera, e com que SLA.**
7. **`push_nativo`** nunca foi criada. Decidir se entra (a migração está
   pronta em `supabase/push-nativo.sql`, registrada como o último arquivo
   da `ordem.txt` — 40 de 40 depois da sincronização).

### O que dá para fazer sem o dono

- **O Passo 14 sem aparelho acabou (14a a 14g).** O que resta dele pede
  aparelho: o VoiceOver e o TalkBack de verdade, os alvos medidos no dedo,
  o desempenho num Android fraco. Com **256 KiB de folga** (07/10), cabem
  uns seis a oito passos de tela antes de rever o teto.
- **A exceção do `braces` no audit** (decisão do dono, ADR 0037): o aviso
  alto de 06/10 não tem versão corrigida (a 3.0.3 é a última). Entra só por
  `@expo/cli` → `@expo/metro-file-map` → `micromatch`, ferramenta de build
  que não vai para o app; os padrões vêm da configuração, e não de quem
  usa. Recomendo aceitar até 01/11, junto com o `node-forge`. Até lá, o job
  de audit fica vermelho.
- **O teto de tamanho** (decisão do dono, ADR 0026, 0042 a 0050): sobram
  **15 KiB**. O 12f custou 64,6 KiB, a maior parte do JavaScript do
  `expo-file-system`; o 12g, 24,9 KiB; o 12h, 15,6 KiB; o 12i, 7,5 KiB; o
  12j, 12,0 KiB; o 12k, 5,4 KiB; o 14a devolveu 0,4 KiB; o 14c custou
  0,5 KiB; o 14g, 1,7 KiB. **Nenhuma tela de tamanho normal cabe mais** sem rever o teto.
- **Os 15 marcadores PREENCHER** das páginas de Termos, Privacidade,
  suporte e exclusão (decisão do dono, ADR 0047): o "Sobre" e a tela de
  entrar já abrem essas páginas.
- **As tabelas fora da exportação** (decisão do dono, ADR 0044):
  - quatro tabelas legíveis pela pessoa não saem em nenhuma das duas
    exportações;
  - duas tabelas de backup sem política guardam dado que nem ela lê.
- **Os 46 perfis públicos** (decisão do dono, ADR 0040): o padrão do banco
  é `'publico'`, e o passo 2 do `feed-desligado.sql`, que fecharia, nunca
  rodou. A web acha que o padrão é "amigos".
- **Criar o perfil pelo app** (decisão do dono): 25 de 71 contas não têm
  linha em `perfis`, e ela nasceria pública (o padrão do banco). Hoje o
  app diz que o perfil nasce na web (ADR 0039).
- **O MyAnimeList na importação**: arquivo `.xml.gz`, duas dependências
  novas (`expo-document-picker` e `fflate`) — decisão do dono (ADR 0035).
- **Capa pela câmera ou galeria**: pede `expo-image-picker` (dependência
  nativa nova, regra 10) e o envio ao bucket `capas` — decisão do dono
  (ADR 0034).
- **Remover o `react-native-reanimated`** (e com ele o `worklets`, hoje
  fora da versão do SDK): nada o importa. Muda o build nativo — ver ADR 0026.
- **Cache compartilhado de busca** (`busca_em_cache` / `registrar_busca`, já
  em produção). Ler dele é de graça; escrever é registrar a escolha, que o
  vínculo do 9e já permite. A assimetria "ler sem contribuir" é decisão do
  dono (ADR 0017).

### Riscos abertos que valem repetir

- **Nada disso jamais rodou num telefone.** 3.408 testes verdes e zero minutos
  de aparelho. Capa, teclado, autofill, gerenciador de senhas, alvo de toque
  e desempenho em Android fraco só se julgam no dedo.
- **A remoção de permissões foi verificada na diretiva, não no APK.** As três
  indesejadas saem com `tools:node="remove"`; confirmar pede `eas build` e
  `aapt dump permissions`.
- **Antes da primeira recarga, os números da Pilha são só deste aparelho.**
  Quem usa a web há meses e abre o app sem rede vê a sequência começar do
  zero.
- **Trocar de conta no mesmo aparelho acumula dados locais.** Cada conta tem
  as suas linhas e nenhuma vê a outra, mas nada apaga a antiga.

---

## 5. Comandos que você vai usar

```bash
cd app-mobile
npm run conferir        # lint + prettier + tsc + jest com cobertura  (o portão)
npm test                # só jest
npm run sdk             # versões contra o SDK instalado (offline)
npm run vetores         # refaz os vetores da web e acusa deriva
npm run orcamento       # teto de tamanho — rode DEPOIS do export abaixo
npx tsc --noEmit

# provar que o código chegou ao bundle (Hermes guarda acentuado em UTF-16:
# confira as DUAS codificações, e nunca com marcador de menos de 3 caracteres)
rm -rf dist && EXPO_PUBLIC_SUPABASE_URL=https://e.supabase.co \
  EXPO_PUBLIC_SUPABASE_ANON_KEY=k \
  npx expo export --platform ios --platform android --clear

# ler os manifestos nativos de verdade (gere, leia, APAGUE — os dois estão
# no .gitignore e o fluxo não usa prebuild; ver ADR 0005 e 0020)
npx expo prebuild --platform android --no-install --clean
```

A suíte web inteira (`cd app-react && npx vitest run`) leva ~4 min e tem
7.132 testes (7.129 passam, 3 pulados — medido em 30/09, depois da
sincronização). Rode sempre que tocar em `app-react/`.

---

## 6. Como eu achei quase todo defeito

Vale mais que a lista de features:

1. **Mutação.** Depois de escrever um teste, quebre o código de propósito e
   confira que ele reprova. Foi assim que descobri um teste meu que afirmava
   `.toBe(3)` num caso que devia dar `0` — eu tinha travado o defeito com um
   nome que prometia o contrário.
2. **Recortar por estrutura, e não por distância.** Três testes meus
   passaram por engano porque a janela de busca cruzava o fim de um bloco.
   Acontece com `_headers`, com `Stack.Protected` e com qualquer `slice`
   entre dois `indexOf`.
3. **Ler o valor, não a presença da chave.** Ver a seção 3.
4. **Perguntar ao oráculo, não à memória.** SQL para colunas e limites,
   vetor gerado para regra portada, catálogo do Postgres para estado do
   banco.

E dois que a sessão de 30/09 acrescentou:

5. **Um oráculo também envelhece.** Vetor e SQL provam que o app bate com a
   web *de algum dia*. Se esse dia ficou para trás, o verde é sobre outro
   produto. Traga o `main` antes de confiar no portão.
6. **Rode o portão numa cópia limpa.** Um verde que depende de arquivo
   sobrado no `/tmp` não é verde: é a lembrança de um verde. Um CI teria
   pego isso no primeiro commit.
7. **Arquivo "novo" pode já existir.** No Passo 7, um teste novo foi gravado
   como `src/testes/sessao.test.ts` — nome que já existia, com os testes da
   sessão no cofre — e o original foi sobrescrito sem ser lido. A
   ferramenta respondeu "updated", e não "created", e foi isso que acusou.
   Restaurado do git, idêntico; o teste novo foi para
   `renovacao-no-401.test.ts`. Antes de criar, confira se o nome está livre.
   E o relatório daquele passo disse que isto já estava registrado aqui
   quando não estava — foi escrito só no começo do passo seguinte.
8. **Uma trava mede o que você escolheu medir.** No Passo 15, a primeira
   régua de tamanho cobrava só o bytecode, como a web cobra só a entrada.
   Olhar os assets antes de fixar o teto achou 19 fontes no binário para 5
   desenhadas — 1.753 KiB por plataforma, que uma trava só sobre o `.hbc`
   teria deixado passar para sempre, e como folga. Antes de escolher o
   número que trava, liste o que vai no artefato.
