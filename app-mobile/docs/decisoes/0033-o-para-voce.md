# 0033 — O "Para você"

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9g do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

- **43 contas têm obras.** Aplicando a regra da web sobre as tags de
  cada uma, **5** têm base por nota (um gênero com três obras avaliadas e
  média 8 ou mais), **1** tem base só pela contagem (um gênero em duas
  obras ou mais, entre os cinco mais frequentes), e **37 não têm base** —
  essas veem o convite para escolher gêneros. Só 10 contas usam alguma tag
  que seja um gênero conhecido.
- **18 contas têm uma semente útil** (obra com nota 8 ou mais, vinculada a
  uma mídia com id do AniList, em mangá, anime ou livro). **13 delas estão
  entre as 37 sem base de gênero**: na regra da web, a semente só entra
  quando já há gênero, e nessas contas ela nunca é usada. Ver "Decisões
  pendentes".
- A Edge Function `buscar-tmdb` publicada (08/09) tem o modo de descoberta
  por gênero (`{genero, tipo, pagina}`).

## O recorte

Entrou o bloco "Recomendadas" inteiro da web (`ParaVoce.jsx`,
`useParaVoce.js`, `lib/gostos.js`), entre "Em alta" e "Populares", como lá:

- por gênero, na fonte que cobre cada tipo: AniList para mangá, anime e
  livro (bem avaliadas com piso de público de 1.000, que desiste uma vez
  quando a página volta vazia); TMDB, pela Edge Function, para série,
  dorama e filme;
- por obra parecida ("quem gostou desta"), a partir de até duas obras
  suas com nota 8 ou mais;
- a frase da regra no card (ou uma vez em cima, quando vale para a lista
  inteira), o filtro por tipo na tela, "↻ Trocar", o ✕ "Não tenho
  interesse" com desfazer, os sete gêneros para quem chega, e os estados:
  carregando, erro com "Tentar novamente", pausa do AniList, "sem sugestão
  nova", e "não houve o que perguntar" para o tipo cujos gêneros a fonte
  não conhece;
- a ficha da sugestão, que chega pronta (sem consulta ao banco) com "Nota
  X de 10 no AniList";
- adicionar uma sugestão VINCULA ao catálogo antes (`catalogo-verificado`,
  até oito segundos), confere de novo a estante com o vínculo e grava na
  Fila com o `midia_id` — ou sem ele, quando o vínculo falha.

## Decisões

### As regras vêm da web, por vetor

`gerar-gostos.mjs` (19 geradores agora) grava o que a web responde para
`lib/gostos.js` (gêneros, tipos, sementes com rodízio, franquia,
intercalação, preferências guardadas), para a parte de gêneros de
`lib/estatisticas.js` (`porGenero`, os dois rankings) e para a volta dos
gêneros à fonte (`generoDoAniList`, `generoDoTmdb`): **todas as 102 formas
que a tabela de gêneros conhece, nos seis tipos**, lidas do próprio
arquivo da web. O `combinacoesParaVoce`, o recorte do que sai da lista e o
"tipo sem pergunta" moram no hook da web, ao lado do React; aqui viraram
funções puras com teste próprio.

Uma esquisitice da web veio junto, de propósito: sem nota suficiente, o
ranking pela contagem sai dos **cinco** primeiros gêneros (o limite padrão
de `generosMaisLidos`), mesmo quando se pedem oito. Está no vetor.

### A rede

Quatro consultas, no cache do aparelho da busca (`busca_cache`), com as
mesmas chaves da web (`genero:r2:Fantasy:p1`, `parecidas:r2:…`,
`tmdb:r2:…`): a página entra na chave, e é por isso que "Trocar" traz obra
nova. O porteiro do AniList (429) é o da busca. **Pausa é lista vazia;
falha é falha**: 500, sem rede e prazo estourado sobem, e só quando
NENHUMA consulta deixou nada a seção diz "Não foi possível carregar".

O id do AniList das sementes vem de `midias` numa ida só, com as colunas
escritas (`id, ids_externos`, um escopo novo `vinculo` no `esquema.ts`) e
só com id uuid na consulta.

### As preferências moram no aparelho, por conta

Como na web: `descoberta:{userId}`, na tabela de marcas do app, com até
200 dispensadas (as mais recentes) e dois gêneros. Sair da conta guarda;
**apagar a conta leva junto** — e, aproveitando, também a marca do dia da
conferida do Passo 9f, que ficava para trás.

### Três diferenças de propósito

- **"Não aparece mais aqui" só depois de guardar.** A web grava no
  `localStorage` e desiste em silêncio quando não cabe. Aqui a gravação é
  confirmada antes do aviso; se falhar, o card volta e o aviso diz que não
  deu para guardar (regra 5).
- **O desfazer tira só aquela obra** da lista de dispensadas que ficou
  gravada, em vez de restaurar a lista inteira de antes.
- **A estante relida com o mesmo conteúdo não refaz as perguntas.** No app
  a estante é relida ao voltar à aba; a string da pergunta (tipos,
  gêneros, sementes e rodada) é o que decide se há algo novo a perguntar.
  E a seção espera a estante E a gaveta de preferências: sem isso, quem
  escolheu gêneros veria, por um instante, perguntas sobre a estante dele.

## Custo

Bundle **+57,0 KiB por plataforma**, só JavaScript (iOS 4.716.648 bytes,
Android 5.983.915), medido numa cópia limpa. Folga de **169 KiB** no teto
(`orcamento.json`). O vetor (82 KB) não entra no app: só os testes o leem.

## Mutações

Setenta. Na primeira rodada, 56 pegas e 13 escaparam; viraram casos no
vetor (média exatamente 8, gênero com uma obra só, empate de tipos com a
série chegando primeiro, prefixo de três letras, o teto no meio das
listas) e testes (o piso que não desiste com resposta, as marcas do TMDB
junto de uma lista, a gaveta que demora a abrir, a estante que ainda não
chegou, a ficha da sugestão). Ficaram **67 de 70**; as três restantes são
equivalentes: o giro com rodada negativa (o `slice` negativo dá o mesmo
resultado), um JSON primitivo guardado (não tem os campos, e lê vazio) e a
`tentativa` do "Trocar" (anda junto com a rodada, que já muda a pergunta).

## Decisões pendentes

- **A semente sozinha deveria bastar?** Na web, uma conta sem gênero nas
  tags vê o convite mesmo tendo obras bem avaliadas e vinculadas — 13 das
  18 contas com semente útil estão nessa situação. Recomendo deixar a
  semente sozinha abrir a seção ("Porque você gostou de Berserk" é o
  sinal mais forte que o app tem), **nos dois lados juntos**, para a web
  e o app não divergirem. É uma mudança na `app-react/` (produção), então
  é do dono.

## Riscos

- **Nada disto rodou num aparelho.** O comportamento real das fontes
  (latência, o 429 do AniList com vinte cards por abertura, o TMDB pela
  Edge Function) só aparece com rede de verdade; os testes usam fontes de
  mentira na forma das respostas da web.
- Para 37 das 43 contas a seção é o convite: o valor deste passo, hoje,
  depende de as pessoas escolherem gêneros (ou da decisão pendente acima).
- O ✕ tem 36 pt de largura (44 de altura, com folga de toque de 4): a
  linha do card divide o espaço com a capa, o título e o "＋ Fila" num
  telefone estreito. Conferir num Android pequeno.
- Dispensar num aparelho não dispensa no outro, como na web.

## Complemento: a espera e o convite (Fase 3, passo 6, 10/12)

- **Esperando a estante, a seção mostra a forma do que vem.** A frase
  "carregando as sugestões…" continua em cima, e embaixo vêm dois
  cartões de esqueleto na mesma moldura das sugestões: a capa de 56×84,
  duas linhas e o lugar do botão. Os cartões ficam fora do leitor de
  tela, que lê só a frase. Com movimento reduzido, o esqueleto não pulsa.
- **O convite fica num cartão discreto**, de borda fina em `contorno`,
  com a frase e os gêneros dentro. Os chips e a fileira deles não mudam.
- **Sem o contador "0/2" da proposta:** o convite só aparece enquanto
  nenhum gênero foi escolhido, e com o primeiro a lista já aparece. O
  contador diria sempre "0/2".

### Testes

`para-voce-tela.test.tsx`: a frase com os dois esqueletos fora do leitor
de tela, e o convite com a frase e os gêneros dentro do cartão discreto.
