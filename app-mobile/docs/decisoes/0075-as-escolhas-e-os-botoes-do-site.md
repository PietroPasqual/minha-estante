# 0075 — As escolhas na tinta e os botões de apoio do site

Data: 2026-12-05
Situação: aceita no código; falta o olho do dono no aparelho (regra 11)
Contexto do passo: Passo 16z. Depois de uma rodada de validação das
telas que faltavam, o dono respondeu "pode fazer o que entende ser
melhor". Foram as duas diferenças que a validação achou e que mais
aparecem.

## O que a validação achou

1. **A escolha era vermelha em quase todo lugar.** O `Chip` aceso era o
   vermelho com a letra no papel: nos filtros da Estante, na Privacidade,
   no tipo de mídia, no Importar, nas insígnias do Perfil e na Nova obra.
   A folha de filtros chegava a ter quatro blocos vermelhos (Recentes,
   Todos, Qualquer nota e o "Ver N obras"), e o botão que importa se
   perdia entre eles. No site, o `.chip.on` e o `.tagchip.on` são a tinta
   com a letra no papel. O ADR 0073 já tinha feito isso nas abas da
   Estante, pelo mesmo motivo do ADR 0058: ali o vermelho não diz nada.
2. **Os botões de apoio do Editar obra eram só a letra em negrito.**
   "Vincular ao catálogo" se lia como o título de uma seção. No site,
   cada um é um botão de verdade.

## O que mudou

### O chip (`Chip`, em `FiltrosDaEstante.tsx`)

- **Escolhido, a tinta com a letra no papel.** No escuro, a tinta é o
  creme e o papel é o marrom: a inversão vem junto com o tema.
- **Apagado, a letra na tinta** (era a `muted`), como o `.chip` do site.
- **A borda na tinta nos dois estados.** Antes, acesa, ela sumia na cor
  do fundo.
- **A letra continua como estava** (Archivo 700, 13, sem caixa alta). O
  `.chip` do site é em caixa alta, mas o filtro do site usa o `.tagchip`,
  que não é, e as tags são texto da pessoa.
- **A cor só onde o site a põe**, por `corAtiva`:
  - o status, na cor dele (`.chip.on.c-lendo` e os outros), na Nova obra;
  - o dourado do favorito, na Nova obra;
  - o "Mapa | Colunas" das Estatísticas, no vermelho: é o
    `.chart-vista.on` do site, o único chip escolhido vermelho fora do
    status.
- **A Nova obra usa o mesmo chip.** Ela tinha uma cópia, com o vermelho
  de fundo; a cópia saiu, e o `Chip` ganhou o `grade` (duas colunas) que
  só ela usava.
- **O dourado leva a letra escura (`sobreGold`).** A cópia da Nova obra
  punha a `sobreStatus` sobre o dourado: no claro, creme sobre amarelo,
  **1,94:1**, medido. Com a `sobreGold`, 8,82:1. O `tintaAtiva` diz a
  letra quando a cor pede outra.

O chip leve dos gêneros, no Para você (`ChipLeve`), acende na tinta pelo
mesmo motivo. A letra apagada dele continua: é o que o deixa mais leve
que as sugestões (ADR 0062).

### Os botões de apoio do Editar obra (`BotaoDeApoio`)

Todos com a letra em caixa alta, peso 800, 12 (são textos do app, e não
da pessoa), 44 de altura, e a 45% quando desligados, como o
`BotaoDeAcao`:

| Botão                                      | No site            | No app                                                    |
| ------------------------------------------ | ------------------ | --------------------------------------------------------- |
| Buscar o total e a capa; buscar os volumes | `.btn-fetch`       | a borda cheia na tinta, a superfície, a lupa              |
| Vincular ao catálogo; fechar as sugestões  | `.btn-more`        | tracejado, na largura toda, a letra na `muted`            |
| Tirar a capa                               | `.btn-capa-limpar` | a borda e a letra no vermelho, que ali quer dizer "tirar" |

O tracejado do site é a tinta a 40%. Aqui ele é a `contorno`, o mesmo
cinza, que passa dos 3:1 de um controle nos dois temas (ADR 0070; o
`contraste.test` já mede a `contorno` sobre o papel e o cartão). A tinta
a 40% fica abaixo disso, e serve na caixa vazia porque ela é moldura
(ADR 0074), e não botão.

## O que não mudou, e por quê

- **"Perfil | Configurações" continua vermelho:** é o `.perfil-tab.ativa`
  do site, que acende no destaque.
- **O "Ver N obras", o "Salvar" e o "Adicionar à estante" continuam
  vermelhos:** são o botão principal de cada tela.
- **O `ChipDeStatus` da página da obra** já usava a cor de cada status.
- **A bolinha verde-azulada do interruptor ligado** é da prévia web: o
  `react-native-web` ignora o `thumbColor` (ADR 0070).
- **"17 obras" em duas linhas, a 360,** é de propósito (ADR 0070).

## Testes

- `desenho-do-site.test.tsx`:
  - o chip apagado: a superfície, com a borda e a letra na tinta;
  - o chip escolhido: a tinta, com a letra no papel e a borda na tinta;
  - a letra fora da caixa alta;
  - com `corAtiva`, a cor; o dourado com a `sobreGold`;
  - o `grade`.
- `editar-tela.test.tsx`: o vincular tracejado na `contorno` e na largura
  toda; o buscar com a borda na tinta e a lupa; o tirar a capa no
  vermelho.
- `nova-tela.test.tsx`: o favorito no dourado com a letra escura; o tipo
  escolhido na tinta.
- `estatisticas-tela.test.tsx`: o "Mapa" aceso no vermelho.
- `para-voce-tela.test.tsx`: o gênero escolhido acende na tinta (o teste
  fixava o vermelho).

## Medido nesta execução

- **Suíte inteira no Windows:** 146 suítes, 3.817 testes; linhas 95,2%.
  Falharam só as três suítes que já falham no Windows: avatar,
  movimento-e-escala e personalizar-tela. O CI roda no Linux.
- **Orçamento,** com as variáveis de mentira do CI (contra o Passo 16y):

  | Plataforma | Total (bytes) | Diferença | Folga   |
  | ---------- | ------------- | --------- | ------- |
  | iOS        | 5.498.917     | +91       | 158 KiB |
  | Android    | 6.765.772     | +108      | 158 KiB |

- **Contraste do "★ Favorita" no claro:** creme sobre o dourado, 1,94:1;
  a `sobreGold` sobre o dourado, 8,82:1.
- **Prévia web:**
  - a folha de filtros a 360, no claro;
  - o Editar obra a 412, no escuro;
  - a Privacidade e as Estatísticas, no claro;
  - o favorito da Nova obra, no claro.

## Rollback

Reverter o commit. Nada no banco e nenhuma dependência nova.

## Complemento: a folha de filtros (Fase 3, passo 2, 10/12)

- **O cabeçalho mostra quantos filtros estão ativos** num selo vermelho
  ("1 ativo", "N ativos"), que some quando não há filtro. O nome
  acessível vem por extenso ("N filtros ativos"). A conta é a mesma do
  botão da barra: `contarFiltros` sem a busca. A proposta somava também a
  ordem e o "ver arquivadas", mas ordenar não é filtrar, o "Limpar" não
  mexe em nenhum dos dois, e o número da folha passaria a diferir do da
  barra.
- **As seções se separam por uma linha fina** (`borda.fina` em `linha`),
  com um respiro em cima. A primeira ("Ordenar") não tem linha.
- **O rodapé se separa da rolagem.** Ele tem uma linha fina em cima e o
  fundo `paper`, e o espaço da área segura passou da folha para ele.
- **O "Limpar" fica discreto quando não há o que limpar:** borda
  `contorno` e texto `muted`. Continua tocável, porque não faz nada de
  mal. A proposta pedia opacidade de 0,55, que baixaria o contraste do
  texto e faria o botão parecer desligado.
- **Os dois botões do rodapé respondem ao toque.** O estado fica numa
  `View` de dentro, e o `Pressable` mantém a altura de 48.
- **A alça no topo da folha não entrou.** A folha não fecha arrastando,
  só tocando fora ou com o "voltar", e nenhuma outra folha do app tem
  alça. Ela prometeria um gesto que não existe.

### Testes

`estante-tela.test.tsx`:

- o selo não conta a ordem nem o arquivo, diz "1 ativo" e "4 ativos", e
  tem o nome por extenso;
- a linha fina em todas as seções menos a primeira;
- o rodapé fora da rolagem, com a linha e a margem;
- o "Limpar" discreto sem filtros e normal com um filtro;
- a altura de 48 nos dois botões.
