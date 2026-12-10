# 0084 — Telas vazias com a próxima ação

Data: 2026-12-08
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo E4 do roteiro "Estanty mobile: o essencial".

## O que mudou

- **A `CaixaVazia` ganhou um botão opcional** com a próxima ação. Ganhou
  também uma versão compacta, sem o rostinho e com menos espaço interno,
  para avisos no meio de uma tela. Como há botão, a frase não precisa
  mais explicar o caminho.
- **Estante: cada caso tem a sua ação.** A ação fica em `vazio.ts`, junto
  do título e da frase.

  | Caso            | Frase                                         | Botão                                  |
  | --------------- | --------------------------------------------- | -------------------------------------- |
  | Estante vazia   | Adicione a primeira obra para começar.        | Adicionar obra (o principal, vermelho) |
  | Nada encontrado | Nenhuma obra com essa busca ou esses filtros. | Limpar busca e filtros                 |
  | Nenhum favorito | Toque na estrela de uma obra para marcá-la.   | Ver todas                              |
  | Nada por aqui   | Nenhuma obra nesta aba.                       | Ver todas                              |
  | Arquivo vazio   | Nenhuma obra arquivada com esses filtros.     | Sair do arquivo                        |
  | Pasta vazia     | Nenhuma obra nesta pasta.                     | Sair da pasta                          |

  A frase "Toque no + vermelho, no meio da barra de baixo…" saiu, porque
  o botão leva ao mesmo lugar. No arquivo e na pasta, o botão tem um nome
  diferente do chip que já fica no topo ("Voltar à estante", "← Voltar"),
  para os dois não se confundirem no leitor de tela.

- **Descobrir:** "Ainda sem nada em alta" usa a caixa compacta, com uma
  frase só. Em 320 de largura, a caixa caiu de cerca de 220 para cerca de
  105 pontos, e os gêneros sobem para a primeira tela. Ela não tem botão,
  porque as Populares, logo abaixo, já são o que ver em seguida.
- **Ler sem obras:** a frase virou "Nenhuma obra para ler agora.", com o
  botão "Adicionar obra". A segunda frase repetia o botão.
- **Boas-vindas da Home:** o parágrafo de três linhas virou uma frase:
  "Busque no catálogo ou digite o nome, com o capítulo em que você está."
  Os dois botões continuam.

## Complemento: o cartão do topo do Ler

No Ler sem obras, o cartão do topo dizia "…ou toque numa obra abaixo", e
não havia obra abaixo. Nesse caso ele diz só "Comece o cronômetro agora.".
Com obras, ou com uma busca na mesa, a frase continua a de antes.

## Complemento: o segundo caminho da Estante vazia (ADR 0086)

A Estante vazia passou a dizer "Adicione a primeira obra ou escolha entre
as mais populares." e ganhou um segundo botão, "Explorar populares", que
leva à Descobrir. A `CaixaVazia` aceita uma `outraAcao`, ao lado da
principal.
