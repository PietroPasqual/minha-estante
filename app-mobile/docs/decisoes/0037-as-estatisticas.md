# 0037 — As Estatísticas

Data: 2026-10-02
Situação: aceita
Contexto do passo: Passo 12a do prompt mestre ("Perfil, dados e configurações":
estatísticas)

## O que a produção disse (contagens agregadas, 01/10)

- 43 contas têm obras; a mediana é **uma** obra.
- **10 contas têm cinco notas ou mais** (o mínimo para a frase de como a
  pessoa dá nota); as outras veem a média e quantas faltam.
- **10 contas têm alguma leitura com data de término, e só 4 têm três ou
  mais** (o mínimo para a mediana do ritmo).
- **Nenhuma conta tem leituras terminadas em dois anos diferentes**: o ano a
  ano, hoje, só diz "volte no ano que vem".
- 16 contas leram nas últimas oito semanas, 20 nos últimos seis meses.

## O recorte

Entrou o `StatsModal` da web como a tela **Estatísticas**
(`app/estatisticas.tsx`), aberta pelo "Ver estatísticas →" da Pilha, logo
abaixo da meta da semana:

- os quatro números do topo: obras, lidos (por unidade, "210 cap. · 24
  ep."), finalizadas e nota média;
- o progresso das últimas oito semanas;
- os últimos seis meses, em mapa (um quadrado por dia) ou em colunas (um mês
  por coluna) — a escolha fica no aparelho, como na web (`streak:vista`);
- como a pessoa dá nota: o histograma de 1 a 10 e a frase;
- os gêneros mais lidos e os melhor avaliados, e quantas obras ficaram sem
  gênero;
- o ritmo: a mediana de dias até o fim, a mais rápida e a mais lenta, as
  maratonas e o aviso de quando a duração é piso;
- o ano a ano.

Tudo sai do que já está no aparelho — a estante inteira e os últimos 182 dias
de leituras —, então a tela abre sem rede e conta também o que ainda não
subiu. As arquivadas ficam de fora, como no `useObrasAtivas` da web.

Ficou de fora:

- **As conquistas, o nível e o título** (Passo 12b). Das 44 conquistas,
  algumas dependem de amigos e grupos (o app não tem), outras de marcas do
  navegador (`achv:backup`), e o título e as insígnias gravam no perfil. Pôr
  as conquistas sem esses dados mostraria trancada uma conquista que a
  pessoa já abriu na web.
- **A comparação com a média dos amigos** nas notas: é social (Passo 11).
- **Uma entrada pela Conta**: a Conta é configuração; o caminho é a Pilha,
  onde está o número da semana que leva a querer ver os outros.

## Decisões

### As regras vêm da web, por vetor

`gerar-estatisticas.mjs` (21 geradores agora) grava o que
`lib/estatisticas.js` (notas), `lib/tempo.js` (ritmo), `lib/anos.js`,
`lib/streak.js` (o mapa de calor) e `services/statsService.js` (as oito
semanas) respondem, no fuso de São Paulo. O app porta em
`nucleo/estatisticas.ts`, `nucleo/ritmo.ts` (o `tempo.js` da web; o nome
`tempo` já era do vetor de datas), `nucleo/anos.ts` e `nucleo/streak.ts`.

O `leiturasPorSemana` da web consulta o banco e lê o relógio. No gerador ele
roda **de verdade**: o relógio fica parado e o `fetch` global responde a
consulta do PostgREST com as leituras do vetor — o cliente do Supabase da web
inteiro no caminho, e não uma releitura da função.

### As oito semanas saem do aparelho

A web pede ao servidor as leituras desde a primeira semana; o app já tem os
últimos 182 dias no SQLite, inclusive o que ainda não subiu. A conta é a
mesma (o saldo da semana, com o `−` contando, e zero no lugar de negativo), e
o vetor prova.

### Os gráficos são `View`

Barras e quadrados, sem biblioteca de gráfico: uma dependência nova para isso
não passaria na regra 10. O leitor de tela não enxerga altura de barra, então
cada gráfico é um elemento acessível que diz os números por extenso
("Progresso por semana. 21/09: 2; 28/09: 3."), e o mapa diz quantos dias
tiveram leitura e qual foi o maior.

### Um ajuste num porte antigo

`datasDeFim` e `datasDeReleitura` (`nucleo/releitura.ts`, ADR 0028) passaram
a aceitar qualquer objeto com as listas, e não só a obra inteira — o ano a
ano só precisa delas. Nenhum comportamento mudou.

## Custo

Bundle **+34,7 KiB por plataforma** (iOS +35.551 bytes, Android +35.489),
só JavaScript: iOS 4.849.540 bytes, Android 6.116.743, medido numa cópia
limpa. **Folga de 40 KiB no iOS e 39 KiB no Android.** Nenhuma dependência
nova. O próximo passo de tela (as conquistas, o nível e o título) não cabe:
o teto precisa de nova conta do dono antes dele.

## Mutações

Cinquenta e três mutantes no núcleo, nos gráficos, na tela e na Pilha. Na
primeira rodada, 42 pegos e 11 escaparam:

- um era **equivalente**: o corte das leituras anteriores à primeira semana
  repetia o que o índice negativo já faz. A linha saiu;
- seis viraram **caso no vetor**: desvio de exatamente 2 (ainda "variadas"),
  uma releitura que começa depois do próprio fim, 2 dias e 20 horas (são 2
  dias), exatamente três leituras (o mínimo da mediana), uma obra relida e
  não terminada (não é "sem data") e um ano vazio só;
- quatro viraram **teste de tela**: a vista guardada que não é "colunas"
  abre no mapa, uma leitura só não desenha a régua da mais rápida e da mais
  lenta, a barra pequena tem piso, e a Pilha não oferece as Estatísticas
  antes de ler a estante.

Na segunda rodada, os onze (com a variante irmã do desvio) foram pegos.

## Decidido pelo dono em 02/10, depois do passo

- **O teto de tamanho subiu pela regra do 9d**: o medido depois do 12a mais
  256 KiB, arredondado para baixo — iOS 5.111.000, Android 6.378.000
  (`orcamento.json`, `por_que_subiu_em_02_10`).
- **O `npm audit` alto que apareceu em 02/10**, e não por este passo: o
  aviso GHSA-86w9-cpqp-85rv (`node-forge`, verificação de assinatura RSA)
  vale para todas as versões, e a mais nova (1.4.0) também. Ele entra pelo
  `@expo/cli` (`@expo/code-signing-certificates`), a ferramenta de build —
  não vai para o bundle do app. O lockfile era o mesmo do 9j; o aviso é que
  era novo. O dono escolheu **uma exceção só para esse aviso, pelo id, com
  data para rever (01/11)**: o CI passou a rodar `npm run audit`
  (`scripts/audit.js`), que lê o `npm audit --json`, barra todo `high` ou
  `critical` que não esteja em `audit-excecoes.json` e volta a barrar este
  quando a data passa. Baixar o nível para `critical` foi recusado: deixaria
  passar o próximo `high` sem ninguém ver.

## Decisões pendentes

- **As conquistas sem amigos e grupos**: quando o Passo 12b chegar, mostrar
  só as que o app sabe calcular, ou ler do servidor as contagens de amigos e
  grupos. Recomendo ler as contagens (duas consultas de contagem, só da
  própria conta).
- **Uma frase da web no singular**: "2026 é o seu melhor ano até agora: 1
  leituras terminadas." O app repete a web (o vetor exige); corrigir é na
  web, e o app acompanha pelo vetor.

## Riscos

- **Nada disto rodou num aparelho.** O mapa de 182 quadrados é a maior
  árvore de `View` do app; num Android fraco, só medindo.
- As oito semanas e os seis meses dependem dos 182 dias que a descida traz
  (ADR 0023). Quem acabou de instalar e ainda não sincronizou vê só o que fez
  neste aparelho.

## Complemento: o acabamento dos gráficos (Fase 2, passo 1, 09/12)

- **As barras pousam numa linha de base.** Uma linha fina (`borda.fina`)
  na tinta embaixo das colunas. Antes, a semana sem leitura era um buraco
  sem chão, e o gráfico parecia flutuar. Com a base, a coluna vazia já se
  lê como zero, então ela continua sem barra e sem número. O risquinho no
  zero, que a proposta pedia, ficou de fora porque repetia a base.
- **O número da barra em destaque vem em vermelho e negrito**, junto com
  a barra. Vermelho sobre o papel passa AA nos dois temas (4,52 e 6,00).
- **A barra que se toca responde ao dedo.** A opacidade cai para 0,6 em
  quem está sob o dedo. O estado mora numa `View` de dentro, e o
  `Pressable` segue com o mesmo estilo de antes.
- **O mapa ganhou os meses.** Cada mês aparece uma vez, sobre a coluna da
  sua primeira semana (a que começa entre os dias 1 e 7). Assim dois
  rótulos ficam sempre a 4 colunas ou mais um do outro e não se encavalam
  em 320. O último mês, quando tem menos de 4 colunas, encosta na borda
  direita em vez de ser cortado.
- **O quadrado de hoje tem a borda na tinta.** A cor do nível fica numa
  `View` de dentro, porque a opacidade do verde apagaria a borda.

### Testes

`graficos.test.tsx`: a base fina na tinta e o número do destaque em
vermelho, nos dois temas; os meses uma vez cada, em ordem, na primeira
semana e a 4 colunas ou mais (três datas); só o quadrado de hoje com a
borda na tinta.

## Complemento: carregamento, gêneros e conquistas (Fase 2, passo 3, 09/12)

- **O carregamento é um esqueleto da tela**: os quatro quadros, um título,
  o gráfico, outro título e mais um bloco. Antes era o indicador de giro
  do sistema. O conjunto continua com o nome acessível "Carregando".
- **Os gêneros ganharam uma barra proporcional.** Cada linha leva uma barra
  de 4 sob o nome, do tamanho do valor: nos mais lidos, contra o maior; nos
  melhor avaliados, contra 10. A do 1º lugar é vermelha e as outras na
  tinta, com piso de 4% para nenhuma sumir. Uma linha fina separa os
  gêneros, e cada linha tem 44 de altura e muda o fundo sob o dedo. Não há
  cartão em volta: as linhas se tocam, e o cartão discreto é de quem só
  informa (ADR 0078).
- **Conquistas: sai a opacidade de 0,72 das trancadas.** Ela apagava
  também a barra dourada do progresso. Agora a feita tem uma faixa dourada
  de 4 à esquerda. A trancada guarda o mesmo espaço vazio, para o conteúdo
  das duas ficar alinhado, e leva o nome em `muted` e o cadeado. A faixa é
  um preenchimento que marca o estado, como a faixa de status do cartão da
  obra, e não um contorno que concorra com a borda fina do cartão (ADR
  0078).

### Testes

`estatisticas-tela.test.tsx`: o esqueleto com o nome "Carregando"; a
largura e a cor das barras dos gêneros (100% e vermelho no 1º, 25% na
tinta, 80% para a média 8) e a linha só a partir do 2º; a faixa dourada na
feita, a transparente na trancada e a trancada sem opacidade.
