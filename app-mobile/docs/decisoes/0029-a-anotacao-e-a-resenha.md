# 0029 — A anotação privada e a resenha

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9c do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

59 anotações em 12 contas; **34 delas marcadas para o perfil**. A maior tem
179 caracteres, a mediana 44. Resenhas: **zero**.

## Decisões

### A anotação viaja dentro da obra, como na web

Na web (`estanteService.js`) a anotação são dois campos da obra — `notes` e
`notes_publica` — que o `atualizarObra` e o `criarObra` tiram da linha de
`obras` (onde não são coluna) e gravam em `obras_notas`. O app faz igual:
`mudarNota` enfileira um `update` com esses dois campos, e a subida
(`dados/obras.ts`) os separa.

O ganho é que as regras da fila — portadas da web, com vetor (ADR 0007) —
valem para a anotação sem um tipo de operação novo: a edição offline funde
com as outras edições da mesma obra, e a de uma obra que ainda não subiu
vai junto com o insert.

No aparelho a anotação mora em duas colunas da própria obra (`nota`,
`nota_publica`): uma por obra, e quem lê é sempre a tela da obra. A tabela
`obras_notas` é do servidor.

### A subida

- Texto vazio **apaga** a linha de `obras_notas` (`apagarPor` em
  `obra_id`): "sem anotação" é ausência, e a marca de publicar some junto.
- Com texto, **upsert** em `obra_id` (`gravar`). A marca é `true` só quando
  veio `true`.
- Só a anotação mudou: a obra ainda é tocada (o gatilho carimba o
  `updated_at`), como na web — anotar sobe a obra em "Recentes".
- **No insert, a nota vai depois da obra** (chave estrangeira). Se o insert
  passa e a nota falha, a operação volta para a fila com o texto; na nova
  tentativa o insert dá 23505, e com anotação junto isso vira "a obra já
  está lá" — segue para a nota, em vez de dar a operação por concluída e
  perder o texto. Sem anotação, o 23505 continua com a fila, como antes.
- Um `update` sem nenhuma coluna conhecida nem anotação não vai mais ao
  servidor: `update({})` não dizia nada.

### A descida

`obras_notas` desce em páginas pelo `obra_id` (a chave dela; `pagina`
ganhou a coluna do cursor), com `obra_id, texto, publica` — a marca junto
do texto, numa leitura só, para as duas não discordarem no meio. As notas
se juntam às obras ANTES de conciliar; se a leitura delas falhar, a
descida inteira falha e nada é gravado — conciliar sem o texto apagaria do
aparelho o que a pessoa escreveu. A RLS de `obras_notas` é só do dono, e o
teste de ponta a ponta confirma que a anotação do amigo nunca desce. A
edição local pendente fica protegida pela fila, como qualquer outra.

### A marca de publicar

É decisão que a web já tomou e o app só porta: a marca fica colada no
texto ("Mostrar esta anotação no meu perfil — quem abre seu perfil no app
passa a ler este texto. Sem isto, só você vê."), **nasce desmarcada**,
some quando não há texto, e vem sempre de quem pede — reescrever o texto
sem marcar despublica. No repositório: `marca = texto não vazio && pedido`.

### A anotação nunca vai para log (regra 7)

O logger já redigia `anotacao`, `resenha` e `nota_privada`, mas não os
nomes com que a anotação viaja de verdade: `notes` (na fila) e `texto`
(na descida). Os dois entraram nas chaves redigidas, com teste. Sem isso,
uma falha de sync que registrasse a operação levaria o texto ao log.

### A resenha

Coluna de `obras` (`resenha`, `resenha_spoiler`), editável. Recusa antes
da fila: vazia, acima de 2.000 caracteres (a constraint
`obras_resenha_tamanho`, conferida pelo oráculo SQL) ou com palavrão.
`lib/resenhas.js` e o `encontrarPalavrao` de `lib/moderacao.js` (o filtro
de texto livre, só com fronteira de palavra — diferente do de identidade
que o app já tinha) foram portados por vetor gerado. Na web a resenha
também vira um trecho no feed; o feed está fora do escopo (regra 8), então
no app ela só grava. Como na web, uma resenha não se apaga pela tela.

Com zero resenhas em produção, ela entrou por ser barata (duas colunas e
um editor) e por estar no recorte aprovado.

## Custo

Bundle +16 KiB por plataforma (iOS 4.562.842 bytes no total do export,
Android 5.830.209), medido numa cópia limpa. **Folga do teto: 27 KiB no
iOS, 29 KiB no Android.** O próximo recorte com tela nova não cabe.

## Mutações

Treze no caminho da anotação (subida, descida, repositório, logger); uma
escapou — a atualização da nota numa segunda descida — até ganhar o caso.
Cinco nos editores, todas pegas.

## Riscos

- A anotação viaja na fila em texto puro no SQLite do aparelho, como o
  resto da fila. O banco local não é cifrado; a proteção é a do sistema
  (sandbox do app). Cifrar o SQLite é decisão do Passo 14 (endurecimento).
- A web tem um caminho para banco sem a coluna `publica` (antes do
  `notas-no-perfil.sql`); o app não tem — a produção já tem a coluna.
