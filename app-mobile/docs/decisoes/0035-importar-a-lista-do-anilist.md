# 0035 — Importar a lista do AniList

Data: 2026-10-01
Situação: aceita
Contexto do passo: Passo 9i do prompt mestre

## O que a produção disse (contagens agregadas, 01/10)

- 43 contas têm obras; a mediana é **uma** obra, e a maior conta tem
  **736**. Só uma passa de cem.
- 163 obras de 26 contas têm capa do AniList (`anilist.co`), que é o
  rastro de quem importou de lá ou escolheu a sugestão de lá.
- **2 nomes, numa conta só**, aparecem na estante em mais de um tipo (o
  mangá e o anime de mesmo nome) — é o caso em que o app e a web divergem
  (abaixo).

## O recorte

Entrou a importação da web (`ImportarModal.jsx`, `lib/importar.js`,
`services/importers/anilist.js`, `services/importService.js`) para o
**AniList**, como tela (`app/importar.tsx`):

- o @ da conta (a lista precisa ser pública lá), com o aviso da web de que
  a anotação pessoal de cada obra não vem — ela é privada no AniList;
- a **prévia** antes de qualquer gravação: as novas, marcadas, com status e
  progresso de cada uma; "Marcar todas"/"Desmarcar todas"; e, embaixo, as
  que já estão na estante, que não entram;
- a gravação com andamento ("12 de 40") e o resumo da web ("12 obras
  importadas · 1 já estava · 1 falhou");
- as portas: "Importar lista do AniList" na Conta (o "Seus dados" da web)
  e "Trazer minha lista do AniList" no cartão de primeiro uso da Pilha (o
  onboarding da web oferece o mesmo).

Ficou de fora:

- **O MyAnimeList.** A web lê o arquivo exportado (`.xml.gz`). No app isso
  pede escolher arquivo (`expo-document-picker`) e descompactar gzip (o
  Hermes não tem `DecompressionStream`: uma biblioteca como `fflate`), mais
  um leitor de XML sem `DOMParser`. São dependências novas (regra 10) —
  decisão do dono. A tela diz que o MAL está para depois.
- **O Trakt.** Nem a web o oferece: desde 30/07 o Trakt só dá chave a quem
  assina VIP, e a Edge Function responderia "não configurada".
- **Completar capa e total pelo catálogo compartilhado** (o `completar` do
  `importService`): a lista do AniList já traz a capa, e o total que falta
  (obra em lançamento) vem da conferida diária (ADR 0032) para o que se
  está lendo — em vez de setecentas consultas ao catálogo na hora de
  importar.

## Decisões

### As regras vêm da web, por vetor

`gerar-importar.mjs` (20 geradores agora) grava o que `lib/importar.js`
responde: o status de todas as fontes (DROPPED vai para Dropado; o
desconhecido, para a Fila), a obra que cada entrada vira (quem terminou lá
termina aqui com o número no fim; o progresso maior que o total ganha; a
nota até 10, em décimos; o gênero ENTRA como tag, traduzido; a anotação vai
para a coluna privada), a prévia com os nomes alternativos ("Demon Slayer"
acha o "Kimetsu no Yaiba" salvo à mão) e o resumo. O leitor do AniList
(`entradaDe`) mora na web junto da rede e não é exportado; aqui é função
pura com teste próprio.

### Uma diferença: o nome vale junto do tipo

A prévia da web compara só o nome, e por isso o anime de "Frieren" vira
repetição do mangá de "Frieren" — na estante e dentro da própria lista do
AniList, que traz os dois. No app o nome sem o tipo não identifica obra (ADR
0031), e a Descobrir já diz "＋ Fila" para o anime de quem tem o mangá; a
prévia diz o mesmo. O vetor guarda o caso, e o teste diz que é a exceção.

### A prévia só vale contra a estante que já desceu

A prévia compara a lista com a estante DO APARELHO. Antes da primeira
descida da sessão, o que a pessoa tem na web ainda não está aqui, e tudo
pareceria novo — setecentas obras repetidas de uma vez. A tela pede a
sincronização e diz para esperar um instante.

### A gravação é local, em blocos, pela fila

Cada obra entra no SQLite e na fila como um insert comum, com a anotação
(quando há) no mesmo `notes` da Nova obra, e sobe na sincronização — que a
tela dispara ao terminar. Blocos de 50, cada um numa transação: um bloco
que o banco local recusa volta atrás inteiro e é contado como falha, e a
lista segue. A obra que fere um limite do banco (nome de 301 letras, total
acima de 999.999, mais de 30 tags, nota acima de 10) é contada e fica de
fora, em vez de morrer na quarentena. A capa que não é https não derruba a
obra: ela entra sem capa. Nada é publicado no feed (a web também não).

## Custo

Bundle **+29,3 KiB por plataforma**, só JavaScript (iOS 4.790.873 bytes,
Android 6.058.214), medido numa cópia limpa. **Folga de 97 KiB no iOS e
96 KiB no Android.** Ao ritmo dos últimos passos (29 a 57 KiB), o teto
chega em dois ou três passos de tela — ver "Decisões pendentes".

## Mutações

Trinta e nove. Na primeira rodada, 37 pegas e 2 escaparam (o teto da nota
depois de arredondar, e qual obra vence quando a estante tem a mesma duas
vezes); as duas viraram caso no vetor e foram pegas na segunda.

## Decisões pendentes

- **O MyAnimeList**: duas dependências novas, pesadas de medir antes
  (regra 10). Recomendo `expo-document-picker` (do próprio Expo) e
  `fflate` (pequena, sem nativo), num passo próprio.
- **Alinhar a web ao "nome com tipo"** na prévia da importação.
- **O teto de tamanho** vai precisar de nova conta antes do Passo 11.

## Riscos

- **Nada disto rodou num aparelho**, e o AniList real só aparece com rede
  de verdade. Em particular: os testes supõem que o usuário inexistente
  volta com `errors` no corpo (a frase "Esse usuário não existe" depende
  disso). A web confere `res.ok` ANTES do corpo, e se o AniList responder
  404 nesse caso, a frase dela é "não respondeu" — a conferir.
- Uma lista de setecentas obras é uma consulta grande: trinta segundos de
  prazo por coleção, num 4G fraco.
- Setecentas obras viram setecentos inserts na fila; a subida é a de
  sempre, uma a uma, e pode levar minutos — o aparelho já mostra tudo, e o
  diagnóstico da sincronização mostra o que falta subir.

## Complemento: as etapas, a barra e o resumo (Fase 4, passo 1, 10/12)

- **As etapas no alto da tela:** "1. Usuário", "2. Prévia" e "3. Pronto".
  - A barra de 4 fica vermelha na etapa atual, na tinta nas feitas e em
    `contorno` nas que faltam. A gravação ainda conta como a Prévia.
  - O leitor de tela ouve uma frase só: "Etapa 2 de 3: Prévia".
  - A proposta dizia "Conta"; ficou "Usuário", porque a etapa é o
    usuário do AniList, e "Conta" lembrava a conta do Estanty. O verde
    ficou reservado para o resumo que deu certo.
- **O campo do usuário:** a borda fica sempre com 2 (com erro subia para 3
  e o texto andava), vermelha no foco ou no erro. O erro passa para o
  `AvisoDoFormulario`, com a faixa vermelha e o papel de alerta.
- **A prévia é um cartão discreto**, com linha fina entre as obras e a
  `CaixaDeMarcar` da seleção da Estante, de 28, no lugar da caixa antiga
  de 24. A linha acende o fundo sob o dedo, numa `View` de dentro; o
  papel, o estado e o nome acessível não mudam. O ✓ agora vem da
  `CaixaDeMarcar`, e a contagem de símbolos do `movimento-e-escala`
  perdeu a linha desta tela.
- **Gravando:** um cartão com a frase, a barra de 10 (papel de barra de
  progresso, com mínimo, máximo e valor) e o "12 de 45" embaixo.
- **O resumo é um cartão com faixa de 4:** verde se tudo entrou, dourada
  se algumas falharam, vermelha se nenhuma entrou. O dourado só preenche
  a faixa.
- **Os botões respondem ao toque** numa `View` de dentro; o `Pressable`
  guarda os 48.

### Testes

`importar-tela.test.tsx`: as etapas em cada fase, o campo com o foco e o
erro no aviso, a prévia no cartão com as linhas finas e a caixa de
marcar, a barra com o valor, a faixa de cada resultado e os 48 dos
botões.
