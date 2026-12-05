# Publicar a extensão nas lojas

O roteiro para pôr a extensão na Chrome Web Store, na loja do Edge e na do
Firefox. As respostas dos formulários estão prontas aqui embaixo; o que
falta fazer fora do código está em **Antes de publicar**.

## Antes de publicar

1. **Política de privacidade publicada.** A Chrome Web Store pede o
   endereço dela quando a extensão declara que lida com "conteúdo do
   site", e esta declara (o título da aba vai para o Estanty). O texto
   ainda é rascunho em
   [`docs/legal/PRIVACIDADE-RASCUNHO.md`](../docs/legal/PRIVACIDADE-RASCUNHO.md),
   que já tem a parte da extensão.
2. **Imagens da ficha.** A Chrome Web Store pede pelo menos uma captura
   de tela (1280×800 ou 640×400) e o bloco promocional pequeno (440×280).
   A captura que melhor explica a extensão é a pergunta do site aberta ao
   lado de uma página de capítulo.
3. **Contas de desenvolvedor.** Chrome Web Store: taxa única de registro.
   Edge (Partner Center) e Firefox (AMO): gratuitas.

## Gerar o pacote

```bash
node extensao/empacotar.mjs
```

Escreve `extensao/dist/estanty-extensao-<versão>.zip` — o mesmo arquivo
serve para as três lojas. Só entra o que o manifesto cita; o README, este
arquivo e os scripts ficam de fora (o `conferir.mjs` confere isso no CI).

A cada envio novo, suba o `version` do `manifest.json` antes: as lojas
recusam uma versão que já receberam.

## Textos da ficha

- **Nome:** Estanty — marcar capítulo
- **Resumo** (até 132 caracteres): Um clique na página do capítulo e o
  Estanty pergunta: marcar este capítulo na sua estante?
- **Descrição:**

  > Está lendo um mangá ou vendo um anime? Um clique no ícone do Estanty
  > (ou Alt+Shift+E) abre o Estanty numa aba ao lado com a pergunta:
  > marcar este capítulo na sua estante?
  >
  > Nada é gravado sem a sua confirmação. Se a obra ainda não está na
  > estante, o Estanty oferece adicioná-la com o nome já escrito.
  >
  > Também no botão direito: "Marcar este capítulo no Estanty", ou, com um
  > trecho selecionado na página, "Marcar “trecho” no Estanty" — para os
  > sites em que o título da aba não diz o nome da obra.
  >
  > Sem login na extensão: quem grava é o site, com a conta que você já
  > tem lá. A extensão não lê as páginas que você visita — só o título da
  > aba em que você clicou, no momento do clique.

- **Categoria sugerida:** Produtividade (Chrome e Edge); Outros/Produtividade
  no Firefox.
- **Idioma:** Português (Brasil).

## Propósito único (Chrome Web Store)

> Marcar no Estanty o capítulo ou episódio que a pessoa está lendo ou
> vendo, a partir do título da aba ou de um trecho que ela selecionou.

## Justificativa das permissões

| Permissão      | Para quê                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `activeTab`    | Ler o título da aba em que a pessoa clicou, só no momento do clique, para abrir o Estanty com esse título. |
| `contextMenus` | Os dois itens do menu do botão direito: "Marcar este capítulo no Estanty" e "Marcar “trecho” no Estanty".  |
| `storage`      | Guardar o endereço do Estanty escolhido nas opções (o padrão é `https://estanty.com.br/`).                 |

- **Permissões de host:** nenhuma.
- **Código remoto:** não. Todo o JavaScript está no pacote, sem
  minificação nem empacotador — o Firefox não precisa do código-fonte à
  parte.

## Práticas de privacidade

- **Dados que a extensão manipula:** _conteúdo do site_ — o título da aba,
  ou o trecho selecionado, e só quando a pessoa clica. Ele vai no
  endereço da aba do Estanty que a extensão abre
  (`https://estanty.com.br/?atualizar=…`).
- **O que NÃO sai do navegador:** o endereço da página de leitura, o
  histórico, qualquer coisa de outras abas. A extensão não roda script
  nas páginas e não faz requisição nenhuma por conta própria.
- **Certificações da Chrome Web Store:** os dados não são vendidos, não
  são usados para nada fora do propósito único, e não são usados para
  avaliar crédito.
- **Firefox:** o manifesto já declara
  `data_collection_permissions.required: ["websiteContent"]`, e o Firefox
  mostra isso na instalação. É a declaração honesta: o título da aba sai
  do navegador, mesmo que só a pedido da pessoa.

## Depois de publicada

- Trocar a seção "Publicar" do [README](README.md) pelos links das lojas.
- Os links também cabem no site (Ajuda, ou a página "Onde parei no
  mangá?").
