# 0030 — Pastas, volumes e seleção múltipla

Data: 2026-10-01
Situação: aceita. O teto proposto em "Custo" foi aceito pelo dono em 01/10, que pediu folga para o que vem: ele subiu de novo no início do 9f (ver `orcamento.json`).
Contexto do passo: Passo 9d do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

- Pastas: **9 pastas de verdade** (duas ou mais obras com o mesmo nome),
  a maior com 6 obras; 35 obras com pasta em 9 contas.
- Volumes: **44 obras com mapa em 15 contas**, 131 faixas, o maior mapa
  com 23. Toda faixa tem `v`, `de` e `ate` numéricos (o CHECK
  `obras_volumes_forma_check` garante). Tipos com mapa: mangá, livro,
  série, anime e dorama.
- Temporada: 10 obras (série e anime), a maior é a 9ª; 1 obra tem mapa
  E temporada.
- Nenhuma pasta com nome de chave de `Object.prototype` (ver abaixo).

## O recorte

Entrou: as pastas na Estante (ver, abrir, criar/mudar pelo detalhe), o
selo de volume e temporada no card (só leitura), e a seleção múltipla com
as quatro ações da barra da web (status, favoritar, arquivar, cancelar).

Ficou de fora, com motivo:

- **Editar o mapa de volumes e a temporada.** Na web é um campo de texto
  com formato próprio ("1:1-4, 2:5-10"), avisos de sobreposição, o mapa
  do MangaDex e o das temporadas do TMDB — e o app ainda não edita nem o
  total nem a capa. Isso é o "editar a obra por inteiro", um passo
  próprio. Até lá, quem tem mapa o vê no app e o mantém pela web.
- **Publicar a pasta** (`PublicarPasta` da web): é coleção pública no
  perfil — social, fora deste bloco.
- **O post no feed** que o lote da web publica: o feed está fora do
  escopo (regra 8).

## Decisões

### As regras vêm da web, por vetor

`src/nucleo/pastas.ts` porta `lib/pastas.js` e o `totalLido` de
`lib/helpers.js` (`gerar-pastas.mjs`); `src/nucleo/volumes.ts` porta o que
o card da web usa de `lib/volumes.js` — `normalizar`, `volumeDe`,
`rotuloDe` (`gerar-volumes.mjs`). São 16 geradores agora. O vetor de
volumes prende também o que a web aceita sem querer: número escrito como
texto passa no `normalizar` (o `isFinite` global converte).

### Uma diferença: a pasta chamada "constructor"

A web junta as obras num objeto literal, e `porSerie["constructor"]` é a
função `Object` — o `.push` estoura e a Estante cai. Vale para qualquer
chave de `Object.prototype` (`toString`, `__proto__`…). O gerador
estourou na primeira rodada, e foi assim que apareceu. A produção tem
zero obras assim. O app usa um `Map`; o caso tem teste próprio, fora do
vetor (o gerador não roda com ele). Consertar a web é decisão pendente.

### A pasta na tela

- Na lista e na grade, duas ou mais obras da mesma pasta viram uma pilha
  de capas na posição da primeira; na lombada não (ela é a estante vista
  de lado, como o modo compacto da web, que também não agrupa).
- Abrir a pasta é um estado da Estante, não uma tela: busca, abas e
  filtros somem enquanto ela está aberta (um filtro que não filtra seria
  mentira) e voltam como estavam. Dentro, como na web: só as obras dela,
  de A a Z, obedecendo o arquivo — senão a pasta seria o jeito de ver obra
  arquivada sem pedir.
- O voltar do Android sai da seleção, depois fecha a pasta, e só então
  sai da tela.
- "Pasta / coleção" entrou no editar do detalhe — é o único jeito de
  criar uma pelo app. Vazia é "sem pasta" (`null`, o `trim() || null` da
  web). O teto é o de `obras_textos_check` (200), conferido contra o SQL
  como os outros limites.

### Os volumes e a temporada

Descem (`COLUNAS_DA_ESTANTE` ganhou `temporada` e `volumes`) e moram no
SQLite (duas colunas pela migração do 9a). A peneira só guarda faixa de
número de verdade — mais estrita que o `normalizar` da web, que aceitaria
"30" — e temporada inteira de 1 em diante. No card, o selo "vol. N" (ou
"TN" em tipo que tem temporada) some quando a obra já é uma temporada, e
a temporada entra na frente do progresso ("T2 · 10 de 24 ep.") só em tipo
que tem temporada — a regra do `posicaoEmTexto` da web, que pergunta ao
tipo e não ao valor.

### A seleção múltipla

- Segurar um card (lista, grade ou lombada) entra no modo e marca aquele;
  segurar a estrela ou o +1 não. O botão "Selecionar" entra sem marcar
  nada: é a porta de quem usa leitor de tela.
- No modo, o card inteiro vira UMA caixa de marcar com o nome da obra, e
  os botões de dentro saem do leitor de tela — senão ele leria sete
  botões que não respondem.
- A barra: quantas estão marcadas, os cinco status, ★, Arquivar e "✕
  Cancelar" (rótulo acessível "Sair da seleção"). O cancelar não tem a cor
  de destruir: na web o ✕ vermelho foi lido como exclusão em lote.
- Trocar de aba limpa a seleção, como a troca de tela da web.

### O lote no repositório

`mudarEmLote` aplica a cada obra as MESMAS regras da edição de uma obra
só (ADR 0028) — `mudarCampos` foi partido em planejar e gravar para isso:
a trava do status vale por obra (aplica no que dá e conta o resto, como a
web), cada uma ganha o seu carimbo de fim, e as que saltam até o total
voltam num desfazer só (`desfazerTodas`). Diferente da web, o lote é
**uma transação**: ou todas gravam no SQLite e na fila, ou nenhuma.

`arquivarEmLote` arquiva só as que ainda não estavam. Uma diferença
medida no teto: a obra que já tem as 30 tags do `obras_tags_check` não
ganha a do arquivo — o banco recusaria (23514), a operação morreria na
quarentena e a tela diria que arquivou. Ela fica de fora, e o aviso conta.

## Custo, e o teto novo

Bundle **+27,3 KiB por plataforma**, só JavaScript (iOS 4.590.782 bytes
no total do export, Android 5.858.150), medido numa cópia limpa. O iOS
passou do teto (4.590.000) por **782 bytes**.

A folga de ~104 KiB que o Passo 15 deixou foi gasta nas quatro partes do
Passo 9 (9a +26, 9b +35, 9c +16, 9d +27 KiB), sem nenhuma dependência e
sem um byte de asset. A proposta, já no `orcamento.json` com o motivo:
**iOS 4.695.000, Android 5.962.000** — o medido mais uns 100 KiB, a mesma
regra com que o teto nasceu. Cortar 782 bytes só adiaria a mesma linha
para o próximo passo. É uma linha no diff, e vale só quando o dono a
aceitar no merge; o rollback é reverter essa linha.

## Mutações

Trinta e cinco, todas pegas: oito nas regras portadas (agrupamento,
ordem, descarte, selo, temporada), quatro na peneira, onze no
repositório (trava do lote, transação, repetidas, arquivo, 30 tags,
pasta vazia, recusa da pasta, descida dos volumes, contagens, desfazer
do lote), e doze nas telas e textos. As que tiram a ocultação do leitor
de tela tiraram as duas propriedades juntas; tirar só uma (cada uma vale
numa plataforma) passaria no Jest — isso só o aparelho confere.

## Riscos

- A tela da Estante montada (o agrupamento por modo, o voltar do Android,
  a seleção que cai na troca de aba) não tem teste de tela: os pedaços
  têm, a composição só se confere no aparelho, como no 9b.
- O leque de capas da pasta na grade é desenhado por conta, sem
  referência visual da web para a coluna estreita; precisa de olho num
  Android pequeno.
- Segurar para selecionar depende do `onLongPress` (500 ms por padrão no
  React Native, o mesmo tempo da web). Rolar com o dedo parado em cima de
  um card pode disparar — o mesmo defeito que a web resolveu à mão; no
  React Native o `Pressable` cancela o toque quando a lista assume a
  rolagem, mas isso só se confere no aparelho.

## Complemento: o leque e o toque nas pastas (Fase 3, passo 3, 10/12)

- **Cada capa do leque ganhou um recorte de 2 (`borda.padrao`) na cor do
  fundo:** `surface` no cartão da lista e `paper` na grade. Antes, a borda
  de tinta de uma capa encostava na capa de trás e as duas se fundiam (no
  claro com capas escuras, no escuro com capas claras). O tamanho total do
  leque não mudou, porque a capa encolhe o que o recorte ocupa.
  - A proposta punha o recorte só nas capas de trás. Mas quem separa é a
    borda direita da capa da _frente_, então o recorte vai em todas.
  - A proposta pedia 1,5. Ficou 2, que é token e não depende de como cada
    aparelho desenha meio pixel.
- **Cada capa de trás desce 2**: um degrau que dá profundidade sem
  sombra.
- **O "+N" ficou invertido:** fundo na tinta, letra no papel e borda na
  cor do recorte. Continua fora do leitor de tela.
- **O cartão de pasta da lista ganhou uma seta (`IconeChevronDir`, em
  `muted`)**, que diz que ele abre um grupo, e o fundo `surface2` sob o
  dedo. A pasta da grade vai a 0,78 de opacidade sob o dedo. Nos dois, o
  estado fica numa `View` de dentro, e o nome acessível ("Abrir pasta X
  com N obras") não mudou.

### Testes

`selecao-tela.test.tsx`:

- o recorte e o degrau em cada capa, com o tamanho do leque;
- o recorte em `paper` na grade;
- o "+N" invertido;
- a seta e o fundo de toque na lista;
- a peça de dentro na grade.
