# Montar este banco do zero

Este diretório existe para responder a uma pergunta que ninguém tinha
como responder antes: **o repositório sozinho monta o banco?**

A resposta era não, e de dois jeitos. O teste abaixo é o que descobriu.

## Como rodar

Precisa de um Postgres **descartável** — não aponte para produção.

```bash
# um Postgres qualquer serve; este é o que a máquina de teste usa
initdb -D /var/tmp/pgdata -A trust
pg_ctl -D /var/tmp/pgdata -o "-p 55432 -k /var/tmp" start

DB="postgres://postgres@/postgres?host=/var/tmp&port=55432"
supabase/instalacao/instalar.sh "$DB"
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas.sql
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas-seguranca.sql
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas-cache-integridade.sql
psql "$DB" -v ON_ERROR_STOP=1 -f supabase/instalacao/provas-consentimento-autoria.sql
```

Ou, do `app-react`, com a mesma URL na variável de ambiente:

```bash
DATABASE_URL_TESTE="$DB" npm run instalacao-limpa
```

## Os arquivos

| Arquivo | O que é |
|---|---|
| `00-preludio.sql` | O que o Supabase já traz pronto: `auth`, `storage`, `vault`, os papéis. **Não rode num projeto Supabase** — lá isto já existe, de verdade e melhor. |
| `ordem.txt` | Os `.sql` que montam o banco, na ordem. |
| `nao-instala.txt` | Os `.sql` que ficam de fora, com o motivo de cada um. |
| `instalar.sh` | Roda o prelúdio e depois a `ordem.txt`, parando no primeiro erro. |
| `provas.sql` | Instalação de pé, RLS entre contas, constraints recusando, Storage por pasta. Termina em `rollback`. |
| `provas-seguranca.sql` | A revisão de 23/09/2026: anon, conta contra conta, cache só pela função, catálogo escrito só pelo servidor (e as portas antigas fechadas depois do corte, com as regras delas provadas para a transição), visitas, Storage sem listagem, a matriz das `security definer` e o bloqueio na contagem de não lidas. Termina em `rollback`. Ver docs/SECURITY-PRODUCTION-CHECKLIST.md. |
| `provas-cache-integridade.sql` | Tipo e título/alias exatos, homônimos, referências antigas, merge, limites e permissões do cache. Termina em rollback. Ver [CACHE-COM-INTEGRIDADE.md](../CACHE-COM-INTEGRIDADE.md). |
| `provas-consentimento-autoria.sql` | DB-1/DB-2: convite/aceite com identidade imutável, bloqueio, autoria de notas e os caminhos legítimos. Termina em `rollback`. O teste JS também prova reaplicação sem mudar dados e aborto não destrutivo diante de nota antiga divergente. Ver [CONSENTIMENTO-E-AUTORIA.md](../CONSENTIMENTO-E-AUTORIA.md). |

Todo `.sql` de `supabase/` tem de estar na `ordem.txt` **ou** na
`nao-instala.txt`. O `instalacao-limpa.test.js` cobra isso, e roda em
qualquer máquina — sem banco. É o que faz um arquivo novo esquecido
virar teste vermelho em vez de surpresa daqui a seis meses.

## O que este teste encontrou

**A RLS não era ligada.** O `enable row level security` só aparece dentro
das migrações históricas — a de cada recurso, no dia em que ele nasceu.
O `esquema-atual.sql`, que é o retrato do banco e a base de qualquer
instalação nova, não registra esse estado: ele traz tabelas, constraints,
índices e funções, e `relrowsecurity` não está entre eles.

O efeito: um projeto montado a partir deste repositório subia com as
políticas todas escritas e a RLS **desligada** em quase toda tabela —
`obras`, `perfis`, `mensagens`, `amizades`. Política sem RLS ligada não
vale nada: o Postgres nem a consulta. Qualquer pessoa logada lia e
escrevia a estante, o perfil e a conversa de qualquer outra.

Produção não estava assim (lá as migrações ligaram, uma a uma). O que
estava quebrado era a capacidade de reconstruir. O `rls-ligada.sql`
fecha isso, e entra na ordem **antes** das políticas.

**O `rodar-tudo.sql` não podia rodar de novo.** O cabeçalho dele promete
"pode rodar mais de uma vez sem medo", e ele recriava a
`estante_publica` lendo `perfis.share_id` — coluna que mudou para a
`perfis_share` faz tempo. Como o passo é "drop e cria", rodar o arquivo
hoje derrubava a função que funciona e falhava ao recriá-la.

## O buraco que continua aberto

O `gerar-esquema-atual.sql` não emite `enable row level security`. Se
alguém regerar o retrato e confiar só nele, o problema volta — o
`rls-ligada.sql` na ordem é o que segura, não o gerador. Corrigir o
gerador é a solução de raiz e não foi feita aqui: ele monta o texto do
retrato lendo o catálogo, e mexer nele sem poder rodar contra o banco de
verdade é troca de um risco por outro.
