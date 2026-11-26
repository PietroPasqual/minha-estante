# 0009 — O SQL do repositório é o oráculo das colunas

Data: 2026-09-11
Situação: aceita

## Contexto

`src/dados/esquema.ts` traz `COLUNAS_DO_BANCO`, a lista de colunas de cada
tabela, e `COLUNAS`, os recortes que cada consulta pede (a regra 3: colunas
explícitas, nunca `select("*")`). O teste que existia comparava `COLUNAS`
contra `COLUNAS_DO_BANCO` — e `COLUNAS_DO_BANCO` foi escrito à mão lendo os
arquivos de `supabase/`.

Isso pega escopo inventado e não pega mais nada: a transcrição era oráculo
de si mesma. O teste passava, e sete tabelas divergiam do banco:

| tabela | escrito à mão | no SQL |
| --- | --- | --- |
| `metas` | `feitos` | `lidos`, `updated_at` |
| `erros` | `user_id`, `onde` | `url`, `contexto` |
| `grupo_mensagens` | `user_id` | `de` |
| `grupo_membros` | `created_at` | `papel`, `entrou_em` |
| `midias` | 3 colunas que não existem | 8 que existem |
| `perfis` | — | `estante_visivel` |
| `visitas` | 4 colunas de outra tabela | `total` |

A que encontrei primeiro foi `metas.feitos`, indo escrever a meta da semana.
Um insert com ela volta 42703, que a fila classifica como permanente: a meta
iria para a quarentena em toda tentativa, para sempre, sem nada na tela.

## Decisão

`src/testes/sql-do-repo.ts` lê os `create table if not exists public.X` e os
`alter table ... add column` de todos os `supabase/*.sql` e monta o conjunto
real de colunas. O teste exige igualdade nos dois sentidos: nada inventado,
nada esquecido.

O módulo mora em `src/testes/` de propósito. Ele usa `node:fs`, que não
existe no aparelho; deixá-lo em `src/dados/` convidaria alguém a importá-lo
de uma tela. O `expo export` confere que `colunasDoSql` não está no bundle.

É o mesmo princípio do ADR 0007, aplicado a outra fonte: o vetor da fila
nasce da implementação da web, e a lista de colunas nasce do SQL. Nenhum dos
dois é transcrito.

## Alternativas descartadas

**Gerar um `esquema.json` e conferir contra ele.** Teria o mesmo defeito de
qualquer arquivo gerado: o dia em que alguém acrescenta uma coluna e esquece
de rodar o gerador, o teste continua verde contra o retrato antigo. Ler o SQL
na hora do teste não tem esse passo para esquecer.

**Consultar o banco de produção.** Precisa de credencial no CI, e a regra 2
não deixa. O `supabase/esquema-atual.sql` é um retrato gerado do catálogo do
Postgres e está no repositório; ele é o que temos sem segredo nenhum.

## Consequências

- O retrato é de 2026-08-20. Se produção andar sem o retrato ser regerado, o
  teste passa a conferir contra um passado. Isso não é pior do que hoje —
  hoje ele confere contra a minha memória —, mas é o limite conhecido:
  regerar `esquema-atual.sql` é parte de mexer no banco.
- Tabelas que ainda não foram instaladas (`push_nativo`) entram pela sua
  própria migração, que também está em `supabase/`.
- Uma coluna nova numa migração passa a ser exigida em `COLUNAS_DO_BANCO`,
  e isso é intencional: a lista serve para peneirar o que a fila envia, e
  uma coluna ausente da lista é uma coluna que o app nunca conseguirá gravar.
