# Estanty — marcar capítulo (extensão do navegador)

Um botão na barra do navegador. Na página do capítulo que você está lendo
(ou do episódio que está vendo), um clique — ou **Alt+Shift+E** — abre o
Estanty numa aba ao lado com a pergunta:

> **Marcar capítulo** — Vinland Saga, hoje no cap. 186. **Marcar cap. 187**

Nada é gravado sem essa confirmação. Se a obra não está na estante, o site
oferece adicioná-la com o nome já escrito.

No botão direito, os mesmos atalhos:

- **Marcar este capítulo no Estanty** — igual ao clique no ícone.
- **Marcar “trecho” no Estanty** — com algo selecionado na página. Para os
  sites em que o título da aba não diz o nome da obra ("Leitor Online —
  página 4"): selecione o nome e o capítulo no texto da página.

Funciona no Chrome, no Edge e no Firefox (Manifest V3, Chrome 121+ e
Firefox 121+).

## Como funciona

A extensão é de propósito quase vazia — o que ela faz está em
[`fundo.js`](fundo.js):

1. Ao clicar, ela lê o **título da aba** (só dela, só nesse momento) ou o
   trecho selecionado.
2. Abre `https://estanty.com.br/?atualizar=<texto>`.

Quem entende o texto ("Vinland Saga Chapter 187 - MangaDex" ou
"Ch. 187 - Vinland Saga - MangaDex" → Vinland Saga, cap. 187), acha a
obra e pergunta é o **site**, em
[`app-react/src/lib/atalhoCapitulo.js`](../app-react/src/lib/atalhoCapitulo.js)
e [`AtalhoCapitulo.jsx`](../app-react/src/features/estante/AtalhoCapitulo.jsx).
Por isso:

- **Sem login na extensão.** Quem grava é o site, com a sessão que você já
  tem lá. A extensão não guarda token, senha nem estante.
- **Nenhuma permissão com aviso.** `activeTab` vale para a aba em que você
  clicou, no momento do clique; `contextMenus` é o menu do botão direito;
  `storage` guarda o endereço das opções. Nenhum script roda nos sites de
  leitura, e a instalação não pede "ler e alterar seus dados em todos os
  sites".
- **Site novo de leitura não pede versão nova da extensão.** A regra que
  lê o título mora no site: corrigir é um deploy, e não uma revisão nas
  três lojas.

O que sai do navegador: o título da aba (ou o trecho selecionado), e só
quando você clica. O endereço da página de leitura **não** vai junto.

## Opções

O endereço que a extensão abre é `https://estanty.com.br/`. Nas opções da
extensão (botão direito no ícone → _Opções_) dá para trocá-lo — para quem
hospeda o próprio Estanty, ou para testar o site em
`http://localhost:3000`. Só aceita https, ou http na própria máquina: o
título da aba não viaja em texto puro pela rede. A regra está em
[`site.js`](site.js), a mesma para as opções e para o clique.

## Testar na sua máquina

**Chrome / Edge:** `chrome://extensions` (ou `edge://extensions`) → ligar
o _Modo do desenvolvedor_ → **Carregar sem compactação** → escolher esta
pasta `extensao/`.

**Firefox:** `about:debugging#/runtime/this-firefox` → **Carregar
extensão temporária** → escolher o `manifest.json` desta pasta.

Depois, abra a página de um capítulo e clique no ícone do Estanty. Para
testar contra o site local (`npm run dev` no `app-react/`), troque o
endereço nas opções para `http://localhost:3000`.

## Conferência

```bash
node --test extensao/conferir.mjs
```

Roda no CI (job _Validações do repositório_). Confere as permissões, os
arquivos que o manifesto cita, o endereço que cada clique abre (ícone,
menu da página, menu da seleção, endereço das opções) — inclusive que a
URL da página de leitura não vaza — e o pacote das lojas, lido de volta
byte a byte.

## Publicar

Ainda não publicada. O pacote sai de `node extensao/empacotar.mjs`, e o
roteiro das três lojas — com as respostas dos formulários de permissão e
privacidade — está em [`LOJAS.md`](LOJAS.md).
