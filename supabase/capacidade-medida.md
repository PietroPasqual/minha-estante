# O que o banco aguenta — medido, 2026-08-14

Escrito porque a pergunta "como eu sei que o site vai aguentar?" não se
responde lendo código. Aqui estão os números, o método para refazê-los, e
o que cada um quer dizer.

**Nada aqui é urgente.** Com o tamanho de hoje o app está folgado. Isto
existe para o dia em que não estiver, e para esse dia não chegar de
surpresa.

## Como foi medido

PostgreSQL 16 local, com o esquema real do `esquema-atual.sql` e os
índices do `rodar-tudo.sql`. Volume carregado:

| tabela | linhas |
|---|---|
| `mensagens` | 2.050.000 (um par com 50 mil entre si) |
| `atividades` | 2.300.000 |
| `leituras` | 2.000.000 |
| `obras` | 505.000 (um usuário com 5.000) |

As consultas são as **reais** dos `services/`, copiadas com a mesma
forma. Duas armadilhas de método, que custaram medições erradas antes de
darem certo:

- **O feed precisa da lista LITERAL de ids.** Escrito como
  `user_id in (select …)` o planejador faz Seq Scan em 2 milhões; escrito
  como `= any(array[…])`, que é o que o PostgREST manda, ele usa o
  índice. A primeira medição estava errada por minha causa.
- **Volume irreal dá alarme falso.** Dei 100 mil leituras em 182 dias a
  um usuário (550/dia) e a consulta gastou 41 ms com ordenação em disco.
  Um leitor pesado de verdade (20 capítulos/dia) faz 3.600 no período: a
  mesma consulta custa 0,4 ms.

Tudo com a tabela quente em memória. No Supabase, com cache frio e a rede
no meio, é pior — os números servem para comparar entre si e para ver o
que CRESCE, não como promessa de tempo absoluto.

## Os números

| consulta | onde | linhas lidas | devolve | tempo |
|---|---|---|---|---|
| `listarObras` | toda abertura do app | 5.000 | 5.000 | 1,5 ms |
| `leiturasRecentes(182)` | Perfil | 53 | 53 | 0,4 ms |
| `paginaDoFeed` (30 amigos × 400) | Social | 12.000 | 20 | 7,2 ms |
| `paginaDoFeed` (30 amigos × 10.000) | Social | 312.000 | 20 | 47,4 ms |
| `listarMensagens` (conversa de 50 mil) | Chat | 50.000 | 100 | 19,9 ms |

## O que cada um quer dizer

**`listarObras` está bem, e o gargalo dela não é o banco.** 1,5 ms para
5.000 obras. O custo real é mandar 5.000 linhas pela rede até o celular a
cada abertura — se um dia isso incomodar, o conserto é paginar a tela, não
o índice.

**As leituras estão bem.** O índice `(user_id, created_at desc)` atende
exatamente o formato da consulta.

**O feed cresce com o que os seus amigos já postaram, não com o
tamanho da página.** Ele lê tudo dos 30 (bitmap dos ids) e só então corta
as 20 mais novas — 12 mil linhas viram 312 mil quando os mesmos amigos
ficam 25× mais ativos. Continua rápido, mas é a conta que sobe sozinha
com o tempo de vida do app. Quando incomodar, o caminho conhecido é feed
materializado (escrever na caixa de cada seguidor no momento do post) ou
um teto de atividade recente por pessoa. Os dois são obra grande — não
antecipe.

**O chat era o único com problema de verdade**, e eram dois:

- *Correção*: a consulta pedia as 100 mensagens mais VELHAS. Numa
  conversa de 50 mil, o app mostrava até 10/07 quando a última era de
  14/08. Consertado em `services/chatService.js` — morde a partir da
  mensagem 101, não do milhão.
- *Escala*: lê 50 mil linhas para devolver 100, porque nenhum índice
  ordena o "OU" que define uma conversa. O conserto está medido e pronto
  em `chat-em-escala.sql`: 100 linhas lidas, 0,069 ms, e **para de
  crescer**.

## Realtime — quantos canais cada pessoa abre

Lido no código (`useRealtimeObras`, `useMensagens`, `chatService.assinarChat`),
não medido contra o servidor.

**Uma pessoa logada = 1 websocket.** O `supabase-js` cria UM cliente
(`lib/supabase.js`) e multiplexa todos os canais nele. Então o número que
conta para o limite de *conexões simultâneas* é **quantas pessoas estão
com o app aberto**, não quantos canais existem.

**Canais por pessoa:**

| canal | quando | escuta |
|---|---|---|
| `obras-<eu>` | sempre (App.jsx) | `obras`, `*`, `user_id=eq.<eu>` |
| `msgs-<eu>` | sempre (App.jsx) | `mensagens` INSERT, `para=eq.<eu>` |
| `chat-<eu>-<alvo>` | só com uma conversa aberta | `mensagens` INSERT, `para=eq.<eu>` |
| `gchat-<grupo>` | só com um grupo aberto | `grupo_mensagens` INSERT, `grupo_id=eq.<grupo>` |

Os três primeiros filtram no SERVIDOR (`filter:`), que é o certo: o
Realtime descarta antes de mandar pela rede, em vez de despejar tudo e o
app peneirar.

### O desperdício que existia: a conversa aberta assinava o que já estava assinado

Com uma conversa 1:1 aberta, `msgs-<eu>` e `chat-<eu>-<alvo>` tinham o
filtro idêntico, e cada mensagem era entregue duas vezes. **Já corrigido**:
o `chat-<eu>-<alvo>` não existe mais, e a conversa ouve o canal de
sempre por `lib/mensagensRecebidas.js`. A tabela acima ainda o lista para
mostrar de onde se partiu.

### Vazamento de canal

Os quatro cancelam no desmonte (`removeChannel` no retorno do efeito, e
`assinarChat` devolve a função de cancelamento). Trocar de conversa
fecha o canal anterior — não achei caminho que deixe canal órfão.

## Aba escondida não ocupa vaga — 2026-12-03

O limite que aperta primeiro não é o banco, é o de **conexões de
Realtime simultâneas**: 200 no Free, 500 no Pro com teto de gasto,
10.000 no Pro sem teto (tabela "Realtime Limits" da documentação do
Supabase, conferida em 03/12/2026). Até aqui, quem deixava a aba atrás
de outras ou bloqueava o celular ocupava vaga o tempo todo.

O que mudou no app:

- **Aba escondida há mais de 2 min fecha todos os canais**, e o
  `supabase-js` fecha o websocket 50 s depois que o último canal sai
  (o dobro do batimento — `disconnectOnEmptyChannelsAfterMs`, na versão
  2.112 do `realtime-js`). Medido num navegador: canais saem aos 120 s,
  **a vaga é liberada aos ~170 s** (`lib/tempoReal.js`). A espera existe
  para trocar de app e voltar não custar reconexão.
- **Ao voltar, cada canal recupera o que perdeu** perguntando ao banco:
  a estante aplica a diferença (`aplicarRetrato` em `lib/obras.js`, com
  as mesmas regras do evento ao vivo), as não lidas são recontadas e a
  conversa aberta recarrega (`services/tempoRealService.js`).
- **Canal recusado pelo servidor deixou de ser silencioso.** O
  `.subscribe()` era chamado sem callback: a pessoa 201 nunca recebia
  nada, e nada dizia isso. Agora, fora do ar, o app pergunta ao banco:
  mensagens e grupo a cada 60 s, estante a cada 5 min. Mais lento, mas
  funcionando. O toast "Mensagem de fulano" não volta nesse modo; o
  pontinho de não lida sim.

O que isto NÃO faz: **não aumenta o limite**. Ele passa a contar "pessoas
com o app visível agora" em vez de "pessoas com o app aberto em algum
lugar", e quem passar dele continua usando o app pelo caminho lento.
Quanto isso ganha depende de quanto tempo as abas ficam escondidas — não
foi medido. O número de verdade sai do relatório de uso do Realtime no
painel, comparado antes e depois.

## Com carga de verdade — 2026-12-03

O que este arquivo deduzia, o Supabase auto-hospedado mediu: até 5.000
pessoas logando e abrindo o app, com o tráfego gravado do app real. O
banco ficou em ~56% de um núcleo do começo ao fim; quem apertou foi o
**login** (a CPU do bcrypt, ~30–35 logins/s numa máquina de 4 núcleos)
e, antes do ajuste, o **limite de arquivos abertos do gateway**. Números
e roteiro em [auto-hospedado/README.md](auto-hospedado/README.md).

## O que este arquivo NÃO responde

Volume de dados é uma parte da pergunta, e o Realtime acima foi LIDO, não
medido. O que continua fora do alcance daqui:

- **os limites do seu plano**: quantas conexões simultâneas de Realtime,
  quantas mensagens por mês, quanto de egress. Isso muda por plano e por
  época — está no painel do Supabase, e é o único lugar honesto.
- **quanto o app realmente consome hoje**: o mesmo painel mostra o uso
  contra o limite, que é o número que interessa antes de crescer.
- **o limite de conexões do PgBouncer** para as consultas comuns.

A conta que dá para fazer sem o painel: **conexões simultâneas de
Realtime ≈ pessoas com o app aberto ao mesmo tempo**, porque é um
websocket por pessoa. E **mensagens de Realtime ≈ eventos × quantos
assinam cada um** — hoje, com o canal duplicado do chat, cada mensagem de
conversa aberta conta duas.

## Refazer

O roteiro está inteiro nas mensagens do commit e nas consultas acima. O
essencial: subir um Postgres 16, criar as tabelas do `esquema-atual.sql`,
criar os índices do `rodar-tudo.sql`, gerar volume com
`generate_series`, e rodar `explain (analyze)` com a forma REAL da
consulta — literal, não subconsulta.
