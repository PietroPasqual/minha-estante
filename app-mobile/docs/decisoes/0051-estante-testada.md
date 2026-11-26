# 0051 — A Estante testada, e a leitura que falha

Data: 2026-10-06
Situação: aceita
Contexto do passo: Passo 14 do prompt mestre ("acessibilidade, desempenho e
endurecimento"), na parte que não pede aparelho; a última tela sem teste de
render (ADR 0050)

## O que havia

A **Estante** (`app/(abas)/estante.tsx`, 703 linhas) é a tela mais usada
do app. As peças dela tinham teste:

- a regra dos filtros, das pastas e da ordem estável, por vetor da web;
- o repositório, com SQLite em memória;
- os cartões, a estrela e o painel de filtros, cada um à parte
  (`estante-tela.test.tsx`).

**A tela inteira nunca tinha sido desenhada num teste.** Ela só tinha
conferências no texto-fonte.

## O que entrou

`aba-estante.test.tsx`, com 28 casos. A tela é desenhada com a regra de
verdade e o repositório simulado.

- **A leitura (7 casos):**
  - lê a estante da conta e conta as obras;
  - a estante vazia de verdade ensina a adicionar;
  - a leitura que falha diz isso, e não que a estante está vazia;
  - a leitura seguinte que dá certo tira o aviso da falha;
  - a falha depois de uma leitura boa mantém as obras e a contagem;
  - depois da falha, a leitura que acha a estante vazia diz que está vazia;
  - a descida de outra conta não relê esta.
- **Buscar e filtrar (4 casos):**
  - a busca filtra na memória, sem voltar ao banco;
  - a busca sem resultado diz que é o filtro;
  - as abas separam por status;
  - os favoritos sem nenhum ensinam a marcar.
- **O painel de filtros (1 caso):** um filtro de tipo aparece à vista, com
  o próprio "tirar".
- **Os modos (1 caso):** lista, grade e lombadas.
- **Tocar numa obra (7 casos):**
  - abrir leva ao detalhe;
  - "+ Adicionar" leva à Nova obra;
  - o + avança e relê;
  - o fim da obra avisa, e o desfazer volta aquela obra;
  - a gravação que falha é dita;
  - a finalizada oferece o Reler, e o aviso desfaz;
  - a estrela favorita e desfavorita.
- **A pasta (2 casos):** a pasta abre e fecha; nas lombadas não há pasta.
- **A seleção (6 casos):**
  - "Selecionar" entra sem marcar, e o lote age sobre as marcadas;
  - segurar um card entra já com ele marcado, e o arquivo;
  - favoritar em lote;
  - desmarcar, e sair sem gravar;
  - abrir o detalhe por cima não solta a seleção;
  - trocar de aba solta.

## Os defeitos achados: a leitura que falha

A leitura da estante é local (SQLite) e quase nunca falha. Quando falhava,
a tela dizia duas coisas falsas:

1. **"Estante vazia. Toque em + Adicionar para pôr a primeira obra." e "0
   obras"**, junto com o aviso de erro. A tela não sabia se a estante
   estava vazia: ela não tinha conseguido ler.
2. **O aviso da falha ficava na tela depois de uma leitura que deu certo**
   (ao voltar à aba, ou quando a sincronização avisa que a estante mudou).
   Ele dizia "Não foi possível ler" em cima das obras lidas.

**A correção:**

- a tela guarda se a última leitura falhou;
- sem nada lido, ela não mostra a mensagem de vazio, e a contagem diz
  **"Estante não lida"**;
- o aviso da falha é um objeto só (`FALHA_DA_LEITURA`), e a leitura
  seguinte que dá certo o reconhece e tira da tela;
- os avisos das ações (o fim da obra, o lote) continuam: só o da falha sai.

Com obras já lidas, uma falha depois mantém as obras e a contagem, e o
aviso diz o que aconteceu.

## Uma observação sobre acessibilidade

O fundo do painel de filtros ("Fechar os filtros") fica fora da área
`accessibilityViewIsModal`. Por isso o leitor de tela não chega a ele, e o
teste também não. **Está certo assim:** quem usa leitor de tela fecha pelo
botão "Ver N obras", que diz quantas sobraram, e o teste usa esse caminho.

## De passagem: a lista e o relógio dos testes

A `FlatList` desenha as células em lotes, com um temporizador de 50 ms, e
ele disparava fora do `act` no meio das esperas. Isso dava 8 avisos por
rodada. Com o relógio falso só neste arquivo, o temporizador anda quando o
`waitFor` o avança, e **os avisos foram a zero**.

## Mutações

**Quarenta mutantes, 39 pegos na primeira rodada.** Eles cobriram:

- a leitura que falha: o estado da falha, o aviso, o registro, a mensagem
  de vazio, a contagem e a falha que só vale sem nada lido;
- a leitura seguinte que tira o aviso, e só o aviso da falha;
- a descida de outra conta;
- a seleção que cai ao trocar de aba, e não ao abrir o detalhe;
- a aba, a busca, o modo e o filtro que se tira;
- o detalhe e a Nova obra;
- o +, o Reler, o desfazer (a obra certa, as voltas certas) e o favorito;
- o aviso e o registro da gravação que falha, e a releitura depois dela;
- marcar, desmarcar e segurar;
- o lote: status, favorito, arquivo, e a seleção que sai antes de gravar;
- abrir e fechar a pasta, e as lombadas sem pasta;
- o "Selecionar" que some na seleção, e o rótulo dos filtros ativos.

**O que escapou:** contar a busca como um filtro do painel. Com o mutante,
digitar na busca acenderia "Filtros (1)" e o "Limpar". O caso da busca
passou a conferir que o botão dos filtros não acende, e o mutante foi pego
na reexecução.

**40 de 40.**

## Custo

Bundle **+314 bytes** no iOS (5.093.698) e **+332** no Android (6.360.571),
numa cópia limpa. **A folga continua em 17 KiB.**

## Riscos

- **Nada disto rodou num aparelho.** O desempenho da lista com a maior
  estante de produção (736 obras) só se mede no aparelho.
- **O voltar do Android** (sai da seleção, depois fecha a pasta) não está
  coberto: o `BackHandler` é do sistema.

## O que fica

**Todas as 20 telas têm teste de render agora.** O defeito do botão sem
nome (ADR 0050) sugere uma varredura: conferir, em cada tela desenhada,
que todo elemento tocável tem nome para o leitor de tela. É o próximo
passo recomendado. O resto do Passo 14 pede aparelho: o leitor de tela de
verdade, os alvos de toque e o desempenho num Android fraco.
