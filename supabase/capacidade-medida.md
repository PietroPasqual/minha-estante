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

## O que este arquivo NÃO responde

Volume de dados é metade da pergunta. A outra metade é **tráfego**, e ela
não se mede aqui:

- conexões simultâneas de Realtime (o app assina um canal por pessoa)
- egress e requisições do plano do Supabase
- limite de conexões do PgBouncer

Esses números moram no painel de uso do Supabase, e é lá que se olha
antes de crescer.

## Refazer

O roteiro está inteiro nas mensagens do commit e nas consultas acima. O
essencial: subir um Postgres 16, criar as tabelas do `esquema-atual.sql`,
criar os índices do `rodar-tudo.sql`, gerar volume com
`generate_series`, e rodar `explain (analyze)` com a forma REAL da
consulta — literal, não subconsulta.
