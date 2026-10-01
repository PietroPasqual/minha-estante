# 0027 — A Estante filtra como a web

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9a do prompt mestre (o bloco Estante do Passo 9)

## O recorte

O Passo 9 tem quatorze itens abertos. Este passo fecha os que moram na
mesma tela e no mesmo repositório: favoritos, filtros, ordenação estável,
grade e arquivadas. Pastas e volumes, seleção múltipla, releituras,
anotações, resenha, capa, compartilhamento, Descobrir, importação, desfazer
e o vínculo com `midias` ficam para os próximos recortes.

## O que a produção disse (contagens agregadas, 01/10)

1.029 obras em 43 contas. **19 contas (44%) usam favoritos**, e o app não
tinha como marcar um. **22 obras arquivadas em 3 contas**, 3 delas em
"lendo": a web as esconde, o app as mostrava na Estante, na Pilha e no
Ler. 14 contas usam tags (até 33 distintas numa conta). 9 contas têm obras
com pasta (`serie`, 35 obras). **A maior estante tem 736 obras**; a mediana,
2.

## Decisões

### A regra é a da web, portada e conferida por vetor

`src/nucleo/filtros.ts` porta `lib/filtros.js`, `lib/arquivo.js` e
`lib/ordem-estavel.js`. O vetor (`gerar-filtros.mjs`) grava o que a web
responde para 13 obras e 45 combinações de critério — cada aba, tipo
(inclusive tipo nulo e desconhecido), tags E/OU com caixa trocada, nota
mínima, busca por nome, `#tag` exata, pedaço de tag e pasta, as quatro
ordens com empates, e as arquivadas — mais as contagens, a tag reservada
e oito passos da ordem estável. De quinze mutações no porte, uma escapou
na primeira rodada — o tipo nulo, que nenhuma obra do vetor tinha; ganhou
uma obra sem tipo e passou a ser pega. Do repositório e das telas, dez
mutações, três das quais escaparam até os testes ganharem o caso certo
(desempate por `id` com inserção fora de ordem, pasta mudando na segunda
descida, coluna pedida ao servidor).

Uma diferença de implementação, e nenhuma de regra: a web confia no
`sort` estável do navegador; o porte desempata pela posição de entrada,
para a resposta não depender do motor (Hermes no aparelho, V8 no teste).
E a entrada vem na ordem em que a web carrega (`updated_at` decrescente,
depois `id`), porque é ela que desempata.

Uma diferença de regra, que já existia: status desconhecido aparece na
aba Lendo (ADR 0022). Na web, só em "Todos".

### A filtragem saiu do SQL

O `listar` filtrava no SQLite: só nome na busca, sem tag nem pasta, sem
arquivadas, sem o favorito no topo — uma segunda regra. Agora o
repositório tem `todas(userId)` (tudo, na ordem da web) e `listar` =
`filtrarObras` sobre ela. A Estante lê `todas` uma vez e filtra na
memória: digitar na busca não volta ao banco. Para 736 obras é uma
passada de filtro e uma ordenação; medir no Android fraco é do Passo 14.

`apagar-conta` passou a contar por `todas`: a conta apaga as arquivadas
também.

### `serie` chega ao aparelho

A busca da web procura na pasta, então a coluna desce
(`COLUNAS_DA_ESTANTE`) e entra no SQLite. Aparelho com a tabela antiga
ganha a coluna no `preparar` (`pragma table_info` + `alter table`), e a
descida seguinte a preenche — a conciliação regrava toda linha não
protegida. Um teste agora amarra as colunas pedidas à linha que a peneira
lê.

### A ordem estável cai ao trocar de aba

Na web o retrato cai quando a estante desmonta. No app as abas não
desmontam: a fronteira escolhida é trocar de aba (quem leu no Ler e volta
quer ver o que leu no topo), e abrir o detalhe NÃO conta. A distinção usa
o foco do grupo das abas no momento do `blur`. **Não há teste disso:**
depende do navegador do expo-router e só se confere no aparelho.

### A lista é virtualizada

A Estante era um `FlatList` sem rolagem dentro do `ScrollView` da `Tela`:
todo card era montado de uma vez. Agora o `FlatList` é a rolagem, com o
cabeçalho (busca, abas, filtros, modos) como elemento — um componente
estável, para o campo de busca não perder o foco a cada letra.

### Três modos

Lista, grade (3 colunas, capa 2:3) e lombadas (a assinatura do Passo 2).
A web tem lista, grade e compacto; a lombada fica no lugar do compacto.

### Favoritar, e o dourado continua preenchimento

Estrela em SVG: acesa, contorno de tinta e miolo dourado; apagada, traço
fino em `muted`. O estado não depende só do dourado (1,94:1 sobre o papel,
ADR 0002), e vai em `accessibilityState.selected`. O rótulo diz a ação e a
obra ("Favoritar Berserk"). O card antigo desenhava a estrela como texto
dourado — o que o ADR 0002 proíbe; saiu.

Na web, favoritar também publica no feed. O feed está fora de escopo
(regra 8): no app, favoritar só grava.

### Os três alvos do card viraram irmãos

O card era UM botão ("Abrir X") com o +1 dentro. No iOS o VoiceOver lê o
botão de fora como um elemento só, e o +1 ficava inalcançável. Agora
abrir, favoritar e +1 são irmãos, cada um com 44 pt e nome próprio; um
teste confirma que o botão de abrir não contém outro botão.

### Arquivar pelo detalhe, e o erro aparece

"Arquivar obra" / "Desarquivar obra" no detalhe, acima de "Apagar". A tag
reservada some da lista de tags e vira um selo "ARQUIVADA". O detalhe só
registrava os erros de gravação, e o toque parecia ignorado (regra 5);
agora eles aparecem num aviso, com o motivo quando é recusa de validação
— por exemplo, arquivar uma obra que já tem as 30 tags do limite.

### A folha de filtros

`Modal` do próprio React Native, sem dependência nova; o voltar do Android
a fecha. Mesmo conteúdo e ordem da camada da web, mais "Ver só as
arquivadas" (na web, no menu da barra). O véu fica fora da árvore de
acessibilidade (`accessibilityViewIsModal` na folha): o leitor de tela
fecha pelo "Ver N obras" ou pelo voltar.

## Achado na web, não corrigido aqui

A camada de filtros da web monta as tags com `obras.flatMap(o => o.tags)`,
sem `tagsVisiveis`: quem tem obra arquivada vê um chip `#_arquivada`. O
app usa `tagsVisiveis`. A correção na web é uma linha; fica com o dono,
porque `app-react/` é produção.

## Custo

Bundle +26 KiB por plataforma (iOS 4.510.141 bytes no total do export,
Android 5.777.492), medido numa cópia limpa com as variáveis do CI. Folga
restante: 78 KiB no iOS, 81 KiB no Android. Nenhuma dependência entrou.

A dívida do `set-state-in-effect` desceu de 5 para 4 (a Estante deriva o
"carregando" em vez de desligá-lo num efeito), e a catraca do lint desceu
junto.
