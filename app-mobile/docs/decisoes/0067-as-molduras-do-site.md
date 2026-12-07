# 0067 — As molduras do site no avatar, paradas e vivas

Data: 2026-12-04
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16m. O dono perguntou se o app "puxa as molduras
que fiz com as animações" (não puxava: o avatar era só a inicial) e pediu
as duas etapas: (1) a foto e as molduras paradas, (2) as animadas.
Muda: a proposta de 07/10 (seção 0.38 do CONTINUAR-AQUI), que deixava o
fogo da Chama e da Sombra parado ou numa biblioteca de desenho.

## O que o site faz

- 14 molduras (`app-react/src/lib/molduras.js`), desenhadas em SVG por
  `MolduraArte.jsx` (5 238 linhas): `viewBox="-25 -25 150 150"` numa caixa
  de 150% da foto, em `inset: -25%`.
- O desenho usa as variáveis do tema (`--acento-moldura`, `--acento`,
  `--ink`, `--surface`, `--gold`, `--purple`), `color-mix`, cor relativa
  (`oklch(from …)`) e 14 primitivas de filtro (`feTurbulence`,
  `feDisplacementMap`, `feGaussianBlur`…). Nove se mexem por SMIL
  (`<animate>`); a Chama e a Sombra vivas são fogo redesenhado num
  `<canvas>` (`lib/molduraViva.js`).
- Só os avatares grandes animam; quem pediu menos movimento vê parada.
- A Soneca e o Inverno mostram a Kuromi e a Beatrice para quem **olha** e
  tem a cortesia (`molduras_cedidas`).
- A cor é a da moldura (`moldura_cor`) ou a do perfil (`cor_destaque`),
  ids da paleta (`lib/paletaPerfil.js`), na variação do tema de quem olha.

## A decisão

1. **A arte é a do site, gerada, e não redesenhada.** O
   `scripts/gerar-molduras.mjs` renderiza o `MolduraArte` do próprio site
   (o vite do `app-react` + `renderToPipeableStream`), empacota o fogo
   vivo com o esbuild do site e grava um arquivo por moldura em
   `assets/molduras/`, mais `src/recursos/molduras/pacote.ts` (os
   `require` e a paleta). O react-native-svg não desenha os filtros, o
   `color-mix` nem o SMIL, e uma cópia à mão ficaria para trás na primeira
   moldura nova. O `molduras-pacote.test` recalcula a impressão digital
   dos seis fontes do site e reprova quando eles mudam sem o pacote ser
   gerado de novo.
2. **Quem desenha é uma WebView** (`react-native-webview`, dependência
   nova — ver "Regra 10"), uma por avatar com moldura, sem toque, sem foco
   e sem navegação: a página é montada pelo app, com política de conteúdo
   `default-src 'none'`, e só `about:blank`/`data:` carregam. Na web (a
   prévia), um `<iframe sandbox="allow-scripts">` com a mesma página.
3. **LZMA, e não gzip.** Medido: as 14 molduras e o fogo dão 102 KB em
   gzip e 72 KB em LZMA (`xz --format=lzma`, `pb=0`). O brotli daria o
   mesmo, mas não abre em toda WebView. O decodificador (LZMA1, ~120
   linhas) vai como **texto** dentro da página (`recursos/molduras/lzma.ts`):
   o Hermes guarda função como bytecode e não devolve o fonte. O teste
   abre todo arquivo do pacote com ele; abrir o maior (Vampiro, 117 KB)
   leva ~10 ms no Node.
4. **Parada é a viva com o relógio no zero** (`pauseAnimations()` +
   `setCurrentTime(0)`), e não um segundo desenho, que dobraria o pacote.
   Comparado no Chromium: 6 das 12 molduras em SVG saem idênticas ao
   desenho parado do site; nas outras 6 (Grade, Cantos, Orelhas, Árvore,
   Vampiro, Inverno) é o primeiro quadro da animação, com uma peça em
   outra posição. A Chama e a Sombra paradas são o SVG delas.
5. **Onde:** o avatar do topo das abas (40, **parado**, como os avatares
   pequenos do site) e o do Perfil (76, **vivo**). Movimento reduzido no
   aparelho deixa os dois parados.
6. **A foto:** `avatar_url`, só `https://` (nada de `file:`, `content:`,
   `data:`), no quadrado de canto curto (ADR 0066), com o `Image` do React
   Native (o mesmo da capa; o `expo-image` não entrou no pacote). Foto que
   não abre volta para a inicial; sem foto, a inicial (o topo mantém a
   pessoa desenhada).
7. **Com moldura, o contorno fica transparente** (mesmo tamanho): é o que
   o site faz, onde a moldura é o contorno.
8. **As colunas:** o escopo `cabecalho` de `perfis` ganha `avatar_url`,
   `moldura`, `moldura_cor` e `cor_destaque` (a RLS deixa o dono ler a
   própria linha). A aparência é lida uma vez por conta e por abertura
   (`recursos/perfil/aparencia.ts`) e o Perfil, quando lê a linha, avisa
   o topo.
9. **A cortesia:** no app, o único avatar com moldura é o do dono da
   conta, e a Soneca e o Inverno só são escolhidos por quem recebeu a
   cortesia. O pacote leva só o desenho **com** o presente; o app não lê
   `molduras_cedidas`.

## Atualização do Passo 16p (04/12): a parada é a do site

A conferência pixel a pixel (o `Avatar` do site no Chromium × a página da
WebView do app; 14 molduras × 2 temas × 4 cores) achou o item 4 visível:
na Grade parada, o quadro zero da animação tem 2 dos 4 ladrilhos; no
Vampiro, o morcego de baixo sai noutra pose; Árvore, Inverno e outras
mudam pétalas e estrelas de lugar. Com a folga de 224 KiB do 16o, o
gerador passa a levar o SVG parado do site (`<id>.parada.svg.lzma`,
`PARADAS` no pacote) nas 9 em que ele difere do vivo: +39 KB. O avatar
parado (o topo, ou com "menos movimento") usa esse. Medido depois: no
mesmo quadro, a viva difere em no máximo 0,04% dos pixels (serrilhado);
a parada, 0,045%; no meio da animação (0,7 s, 1,9 s, 3,3 s), 0,01%.

## Atualização do Passo 16q (04/12): o endereço da página no Android

No APK, a Soneca saiu sem a Kuromi e a cama, com a fronha sem recorte, e a
animação das Orelhas falhava. O Chromium desenha tudo certo. A WebView do
Android recebe o HTML por `loadDataWithBaseURL`, e o `react-native-webview`
passa endereço vazio quando a `source` não tem `baseUrl`: as referências
`url(#…)` da arte (o filtro do adesivo, o recorte da fronha, as máscaras do
spray) não acham o próprio documento. Pela especificação, o que aponta para
um filtro que não existe não é desenhado, e o recorte que não existe é
ignorado, que é o que o print mostra. A `source` passa a levar
`baseUrl: "about:blank"` (já aceito pelo `SO_A_PAGINA`). Atinge as
molduras com `url(#…)`: Soneca, Orelhas, Vampiro, Árvore, Inverno,
Pontilhada, Tracejada, Serrilha, Cantos, Brilho, Chama e Sombra. No
Chromium o desenho não muda; a confirmação fica para o APK (regra 11).

## Atualização do Passo 16r (04/12): o relógio contido da viva

Com o APK do 16q, a Soneca voltou, mas a Orelhas animada no Perfil ainda
perdia partes (a fumaça preta, pedaços das orelhas), enquanto a parada do
topo, com os mesmos filtros, saía inteira. A diferença é o redesenho: o
SMIL solto pede 60 quadros por segundo, e cada quadro refaz os filtros
`feTurbulence` da arte (32 na Orelhas, 16 na Tracejada); a WebView do
Android não dá conta e mostra o quadro pela metade. A viva agora fica com o
relógio do SVG parado, e o script o adianta em passos: 12 por segundo nas
que têm `feTurbulence`, 30 nas outras. A linha do tempo é a do site, só
amostrada (o "chacoalhar" da Orelhas já é de 4 quadros por segundo).
Medido no Chromium: 13 a 14 passos por segundo na Orelhas e na Tracejada,
31 no Vampiro e na Soneca, sem erro de página. A confirmação é no APK
(regra 11).

Depois, com o APK do 16q, o dono mandou a Soneca no Personalizar ainda sem
a Kuromi e sem a cama, mas com a fronha. Pelos prints, o que some é o que
está dentro de um `animateTransform` (a Kuromi balança, a cama respira, as
orelhas tremem), e só na viva: a parada do topo, com o relógio parado e
posto no zero, sai inteira. O relógio contido do 16r é esse mesmo caminho
(relógio parado, posto pelo script), agora em passos; a expectativa é que
a Kuromi volte junto. Conferido no Chromium, passo a passo, app × site no
mesmo instante: as 12 molduras em SVG, nos dois temas, em 0,9 s, 2,3 s e
4,1 s, diferem em no máximo 0,02% dos pixels; Orelhas e Tracejada,
conferidas em 18 instantes cada, em no máximo 0,021%; 120 passos seguidos
da Orelhas mostram sempre o quadro certo do "chacoalhar". Chama e Sombra
(canvas) não passam por esse relógio.

## Atualização do Passo 16s (05/12): os movimentos pelo script

O APK do 16r não trouxe a Kuromi de volta: num vídeo do dono, a Soneca no
Personalizar mostra fronha, estrelas e "Zzz", e nada da Kuromi nem da
cama, em todos os quadros. Com o relógio parado, então, o problema segue:
no Android, o que está dentro de um `animateTransform` não aparece (a
Kuromi balança, a cama respira, as orelhas da Orelhas tremem); a parada,
sem animação nenhuma, sai inteira. O script da página agora lê cada
`animateTransform` e `animateMotion` (107 no total, em Árvore, Cantos,
Inverno, Orelhas, Serrilha, Soneca e Vampiro), tira os dois do SVG e
escreve ele mesmo o `transform` de cada quadro, com a conta do SMIL:
`values` ou `from`/`to`, `keyTimes`, discreto, linear e spline
(`keySplines`), `begin` (inclusive negativo), `additive="sum"`, o
`gradientTransform` da Cantos e o caminho com `keyPoints` da Árvore. Vale
na viva e na parada. Opacidade, visibilidade e forma seguem no SMIL.
Conferido no Chromium, app × site no mesmo instante: as 12 em SVG, nos
dois temas, em 6 instantes até 6,1 s, no máximo 0,029%; Orelhas, Vampiro
e Árvore passo a passo em 18 instantes, no máximo 0,02%. Orçamento: +4
KiB, folga de 175 KiB. A confirmação é no APK (regra 11).

## Atualização do Passo 16v (05/12): as poses dos movimentos discretos

O APK com o 16s (o do merge do #377) ainda mostrou a Kuromi e a Orelhas
quebradas. Com o script, nenhum `animateTransform` sobrou, e mesmo assim
o defeito ficou: então o que falha no Android não é o SMIL, é o
`transform` de um grupo já desenhado mudar. Nas duas, o grupo que se
move tem filtro em volta (a Kuromi e a cama dentro do `R0-adesivo`, com
`feFlood`) ou dentro (cada orelha leva o `R0-preto` e o `R0-spray`, com
`feTurbulence` e `feDisplacementMap`). O que no aparelho só troca de
visibilidade funciona: as estrelas e o "Zzz" da Soneca, e a Tracejada,
que pisca dentro de filtros com `feTurbulence`. A parada, desenhada uma
vez, também.

Decisão: quando tudo o que se move dentro de um grupo é discreto
(`calcMode="discrete"`, a Soneca e a Orelhas inteiras), cada pose vira
uma cópia do grupo, feita na primeira vez que a pose aparece e já com o
`transform` dela, e o script só mostra uma (`display`) e esconde a
anterior. Depois do primeiro desenho, nenhum `transform` muda. A Soneca
tem 2 poses (Kuromi e cama juntas); a Orelhas, 16 grupos com 3 a 4 poses
cada (40 cópias escondidas depois de 13 s). Os ids de dentro da cópia
(os recortes `Rl9-capuz` e `Rl9-rosto` da Kuromi) ganham o sufixo `-pN`,
e o `url(#…)` e o `href` da cópia passam a apontar para eles. O
movimento contínuo (spline ou linear: Vampiro, Inverno, Árvore, Cantos,
Serrilha) segue escrito pelo script, como no 16s, porque teria uma cópia
por passo. O tempo da conta é arredondado ao microssegundo, e o script
move antes de adiantar o relógio do SVG (a cópia nova já sai com os olhos
da Kuromi no quadro certo).

Conferido no Chromium, app × site no mesmo instante, passo a passo: a
Soneca em 151 passos (5 s) e a Orelhas em 157 (13 s) dão os mesmos
números que o 16s, quadro por quadro. As únicas diferenças (2% a 3%, em
5 quadros) caem nas viradas de pose, onde o SMIL do próprio site arredonda
o tempo para o outro lado (sondado: em 3,6 s, o site ainda está na
primeira pose). Vampiro, Inverno, Árvore, Cantos, Serrilha, Tracejada e
Pontilhada iguais ao 16s. Medido também: em 6 s, nenhuma mudança de
`transform` na Soneca e na Orelhas (eram uma por passo); o Vampiro segue
com 2.340. Fica um risco: o Inverno (a Beatrice no adesivo, em spline)
pode ter o mesmo defeito da Soneca, e esta saída não o cobre. A
confirmação é no APK (regra 11).

## Atualização do Passo 16aa (06/12): a WebView desenhada pela CPU

O APK do 16v também falhou no aparelho do dono (Galaxy S25 Ultra, WebView
158, GPU Adreno 830): a Kuromi e a cama nunca aparecem, e pedaços da
Orelhas ficam parados enquanto o resto anda. O Chrome do mesmo aparelho e
o emulador (WebView 133) desenham certo. Uma tentativa a mais, todas as
poses copiadas antes do primeiro quadro e trocadas só por `visibility`,
passava nos testes e no Chromium, mas não foi para o app.

O que decidiu foi um app de teste no Expo Go, ligado ao aparelho pelo
USB, com a moldura do app em 8 versões, lado a lado. Com a camada de
hardware (o padrão), nenhuma versão da Soneca mostrou a Kuromi, nem a
parada, e a Orelhas perdeu pedaços. Com `androidLayerType="software"`, a
mesma página do 16v mostrou a Kuromi e a cama, trocando de pose, e a
Orelhas inteira, com as orelhas mexendo. O defeito é da composição pela
GPU dessa WebView com os filtros do SVG, não do código da página.

Decisão: a WebView da moldura usa a camada de software no Android. A
página volta a ser a do 16v (a tentativa foi desfeita). A moldura é
pequena (150% do avatar) e anda a 12 ou 30 quadros por segundo, então a
CPU dá conta. O iOS ignora a prop. Se um dia a GPU desenhar certo, basta
tirar a prop; o teste do avatar a confere. A confirmação final é no APK
(regra 11).

## Regra 10: as dependências

- **`react-native-webview` 13.16.1** (a versão do SDK 57): sem ela, as
  molduras teriam de ser redesenhadas sem os filtros e sem a animação,
  que é o que o dono pediu. O JavaScript do passo inteiro (a WebView, o
  avatar, a aparência e o decodificador) soma +45 KiB no export; o código
  nativo dela vai no binário, fora da régua do `orcamento.json`.
- **`expo-asset`** já estava no pacote (o `expo-font` usa); entra no
  `package.json` porque o app agora o importa direto. O plugin que o
  `expo install` pôs no `app.json` foi tirado: os assets já vão pelo
  Metro.
- O gerador usa o `vite`/`esbuild`/`react` do `app-react` e o `xz` do
  sistema; nada disso entra no app.

## Medido nesta execução

- Orçamento (`expo export` + `npm run orcamento`): Android 6 635 471 bytes
  (bundle 4 731 KiB + assets 1 749 KiB), iOS 5 368 569 (4 437 + 806).
  **Folga de 3 KiB nas duas**, contra 119 antes: +115 KiB, dos quais
  70 KiB de arte (71 906 bytes) e 45 KiB de JavaScript (iOS +45 943,
  Android +46 074 bytes de bundle, medidos contra o commit anterior). O teto não mudou; o próximo passo com tela não
  cabe sem uma conta nova do dono (a regra dele: o medido + 256 KiB).
- Com o gzip, o export passava do teto por 19 KiB nas duas; foi o que
  levou ao LZMA e a levar só a Soneca e o Inverno com presente.
- `npm run conferir`: 138 suítes, 3 656 testes, linhas 95,34%. Novos:
  `molduras-pacote` (7), `molduras-desenho` (10), `molduras-arquivos`
  (4), `avatar` (14); `perfil-servico` e `perfil-tela` seguem as colunas
  novas.
- Prévia web, no escuro e no claro: as 8 molduras conferidas no topo e no
  Perfil (Chama, Anel com Preto, Vampiro, Soneca com a Kuromi, Inverno
  com a Beatrice, Orelhas com Branco, Sombra, Árvore sem foto); o Perfil
  anima (Chama em canvas, Tracejada em SMIL), o topo fica parado; os 18
  fluxos passam, sem erro de página.

## Riscos

- **Memória:** cada avatar com moldura é uma WebView. O topo existe nas
  quatro abas, que ficam montadas: até cinco WebViews pequenas, só para
  quem escolheu moldura. Se pesar no aparelho do dono, o topo pode trocar
  para a imagem parada já renderizada.
- **Sem emulador** (sem KVM): WebView transparente no Android, a cor
  relativa `oklch(from …)` do fogo (Chromium 119+, iOS 18) e o SMIL no
  WKWebView ficam para o APK (regra 11).
- O primeiro desenho do "menos movimento" começa como "não": o fogo pode
  ser lido antes de o app saber, e a moldura para em seguida.

## Rollback

Reverter o commit do Passo 16m: some a WebView, o `expo-asset` direto, o
`metro.config.js`, os assets e as colunas novas do cabeçalho; o avatar
volta à inicial e à pessoa desenhada.
