# Estanty — marcar capítulo (extensão do navegador)

Um botão na barra do navegador. Na página do capítulo que você está lendo
(ou do episódio que está vendo), um clique — ou **Alt+Shift+E** — abre o
Estanty numa aba ao lado com a pergunta:

> **Marcar capítulo** — Vinland Saga, hoje no cap. 186. **Marcar cap. 187**

Nada é gravado sem essa confirmação. Se a obra não está na estante, o site
oferece adicioná-la com o nome já escrito.

Funciona no Chrome, no Edge e no Firefox (Manifest V3, Chrome 121+ e
Firefox 121+).

## Como funciona

A extensão é de propósito quase vazia — um arquivo, [`fundo.js`](fundo.js):

1. Ao clicar, ela lê o **título da aba** (só dela, só nesse momento).
2. Abre `https://estanty.com.br/?atualizar=<título>`.

Quem entende o título ("Vinland Saga Chapter 187 - MangaDex" →
Vinland Saga, cap. 187), acha a obra e pergunta é o **site**, em
[`app-react/src/lib/atalhoCapitulo.js`](../app-react/src/lib/atalhoCapitulo.js)
e [`AtalhoCapitulo.jsx`](../app-react/src/features/estante/AtalhoCapitulo.jsx).
Por isso:

- **Sem login na extensão.** Quem grava é o site, com a sessão que você já
  tem lá. A extensão não guarda token, senha nem estante.
- **Uma permissão só: `activeTab`.** Ela vale para a aba em que você
  clicou, no momento do clique. Nenhum script roda nos sites de leitura, e
  a instalação não pede "ler e alterar seus dados em todos os sites".
- **Site novo de leitura não pede versão nova da extensão.** A regra que
  lê o título mora no site: corrigir é um deploy, e não uma revisão nas
  três lojas.

O que sai do navegador: o título da aba, e só quando você clica. O
endereço da página de leitura **não** vai junto.

## Testar na sua máquina

**Chrome / Edge:** `chrome://extensions` (ou `edge://extensions`) → ligar
o *Modo do desenvolvedor* → **Carregar sem compactação** → escolher esta
pasta `extensao/`.

**Firefox:** `about:debugging#/runtime/this-firefox` → **Carregar
extensão temporária** → escolher o `manifest.json` desta pasta.

Depois, abra a página de um capítulo e clique no ícone do Estanty.

## Conferência

```bash
node --test extensao/conferir.mjs
```

Roda no CI (job *Validações do repositório*). Confere a permissão mínima,
os ícones que o manifesto cita, e o endereço que um clique abre — inclusive
que a URL da página de leitura não vaza.

## Publicar

Ainda não publicada. Para cada loja, compactar o **conteúdo** desta pasta
(sem o `README.md` e o `conferir.mjs`) num `.zip`:

- **Chrome Web Store** — taxa única de registro de desenvolvedor; a
  revisão costuma levar de dias a semanas.
- **Edge Add-ons** — gratuito; aceita o mesmo `.zip`.
- **Firefox (AMO)** — gratuito; o `browser_specific_settings.gecko.id` do
  manifesto já está definido, e `data_collection_permissions` declara que
  nada é coletado.

Na ficha das lojas, a justificativa da permissão é a frase acima: *lê o
título da aba ativa ao clicar, para abrir o Estanty com esse título.*
