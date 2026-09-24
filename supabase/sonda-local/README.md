# Rodar a sonda de RLS sem tocar em produção

O `supabase/sondar-rls.mjs` empurra a porta pela API HTTP, com duas
contas de verdade. Isso sempre significou **produção**: era o único lugar
com PostgREST e GoTrue de pé. Consequência: ninguém conseguia exercitar a
sonda antes de apontá-la para o banco real.

Isto monta o mesmo ambiente numa máquina descartável. O que fica de
mentira é **só a emissão do token**, que é o trabalho do GoTrue. O
Postgres é o do repositório, o PostgREST é o de verdade, e a RLS que
responde é a mesma.

## Por que isso vale o trabalho

Foi assim que se descobriu que a sonda tinha uma coluna morta dentro. Ela
criava a obra-isca com `notes`, e essa coluna saiu de `obras` quando as
anotações foram para `obras_notas`. O PostgREST recusava o insert com
`PGRST204`, a sonda saía com código 2, e o passo do CI ficaria **vermelho
no primeiro dia** — dizendo "a conta A não conseguiu criar a obra da
sonda", que não é sobre porta nenhuma.

Nada no repositório apontava para isso. Nenhum teste pegava: a sonda não
tem teste, porque testar uma sonda com dublê seria medir o dublê. Só
rodando de verdade.

## Os cinco passos

```bash
# 1. um Postgres descartável, e o banco montado pelo próprio repositório
createdb estanty_sonda
supabase/instalacao/instalar.sh "postgres://…/estanty_sonda"

# 2. o schema `auth`, que no Supabase já vem aberto aos dois papéis.
#    O de `public` NÃO entra aqui: o prelúdio já traz os privilégios
#    padrão do Supabase, e a instalação já revoga o que o projeto revoga
#    (definer-privilegio-minimo.sql). A versão anterior deste passo dava
#    `select, insert, update, delete on all tables` a anon e
#    authenticated, e isso DESFAZIA os revokes de `buscas` e `midias` —
#    a sonda mediria um banco mais aberto que produção.
psql "$URL" -c "
  grant usage on schema auth to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;"

# 3. o auth.uid() do prelúdio lê `request.jwt.claim.sub`; o PostgREST 12
#    publica `request.jwt.claims` (JSON). Aceite os dois:
psql "$URL" -c "
  create or replace function auth.uid() returns uuid language sql stable as \$\$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub'
    )::uuid \$\$;"

# 4. as duas contas, direto nas tabelas (aqui não há GoTrue), o token do
#    link de A (sem ele o bloco 3 não mede nada) e UMA linha de cache —
#    sem linha em `buscas`, "B lista os termos" passaria por não haver
#    termo, e não pela regra
psql "$URL" -c "
  insert into auth.users (id) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') on conflict do nothing;
  insert into public.perfis (user_id, display_name, username) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Sonda A','sondaa'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','Sonda B','sondab') on conflict do nothing;
  insert into public.perfis_share (user_id, share_enabled)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false) on conflict do nothing;
  insert into public.midias (id, titulo, ids_externos, total) values
    ('e0000000-0000-0000-0000-000000000001','Berserk','{\"anilist\":\"30002\"}',374)
    on conflict do nothing;
  insert into public.buscas (termo, tipo, midias) values
    ('termo que alguem procurou','manga','{e0000000-0000-0000-0000-000000000001}')
    on conflict do nothing;"

# 5. PostgREST na 3001, o gateway daqui na 3000, e a sonda contra ele
export JWT_SECRET="qualquer-coisa-com-mais-de-32-caracteres-aqui-ok"
postgrest <(printf 'db-uri="%s"\ndb-schemas="public"\ndb-anon-role="anon"\njwt-secret="%s"\nserver-port=3001\n' "$URL" "$JWT_SECRET") &
node supabase/sonda-local/gateway.mjs &

export VITE_SUPABASE_URL=http://127.0.0.1:3000
export VITE_SUPABASE_ANON_KEY=$(node -e "import('./supabase/sonda-local/gerar-jwt.mjs').then(({jwt})=>console.log(jwt({role:'anon'},process.env.JWT_SECRET)))")
export SONDA_A_EMAIL=sonda-a@exemplo.test SONDA_A_SENHA=x
export SONDA_B_EMAIL=sonda-b@exemplo.test SONDA_B_SENHA=x
node supabase/sondar-rls.mjs
```

## Medido em 24/09/2026 (com as molduras cedidas)

Banco montado pela `ordem.txt`, com uma moldura cedida à conta A (a
isca: sem linha na tabela, "anon lê molduras_cedidas" passaria por não
haver o que ler): **56 sondas, 0 portas abertas**. O mesmo banco com a
tabela aberta de propósito (grant e política de INSERT para o logado,
grant e política de SELECT para o anon): **2 portas abertas** — "anon lê
molduras_cedidas" e "B se dá uma moldura (molduras_cedidas)", e só elas.

## Medido em 24/09/2026 (com o catálogo verificado)

Banco montado pela `ordem.txt` (que já passa pelo `catalogo-corte.sql`):
**54 sondas, 0 portas abertas**. O mesmo banco com o corte desfeito
(marco apagado, EXECUTE devolvido às duas funções antigas): **2 portas
abertas** — "B grava no catálogo pela vincular_midia (porta antiga)" e
"B vota no total pela registrar_total (porta antiga)", e só elas. É o
estado de produção entre as fases 1 e 4 do checklist. Nenhuma linha
nova em `midias` depois das duas execuções: as sondas do catálogo
mandam um id fora do formato, que a função recusa sem gravar.

## Medido em 23/09/2026

Com o PostgREST 12.2.3 e o banco montado pela `ordem.txt`: **48 sondas,
0 portas abertas** (1 não medida: a conversa privada, que pede uma
terceira conta). O mesmo roteiro num banco montado SEM os arquivos da
revisão de 23/09 acusou **9 portas** — as sete RPCs de escrita
compartilhada chamáveis pelo `anon`, a listagem de `buscas` e a leitura de
`vezes_buscada`. Duas daquelas RPCs (`vincular_midia`, `registrar_busca`)
passavam sem medir antes: a sonda as chamava com argumentos que não
existem, e o 404 contava como "fechado".

## O que este ambiente NÃO reproduz

- **O Storage.** O gateway só encaminha `/auth/v1` e `/rest/v1`; a sonda
  "anon lista o balde de capas" recebe 404 e passa sem medir. Ela só
  mede de verdade contra o Supabase.

- **O GoTrue.** Senha, confirmação por email e expiração de token não
  existem aqui — o gateway assina um JWT para qualquer senha. A sonda
  não mede nada disso, então não faz falta; se um dia medir, medirá
  contra produção.
- **Os grants exatos do seu projeto.** O passo 2 é o padrão do Supabase.
  Se alguém revogou algo à mão no painel, o local não sabe.
- **Os dados reais.** Semeie o que a sonda precisa medir. Um banco vazio
  faz TODA sonda de leitura passar pelo motivo errado — lista vazia
  porque não há linha não é lista vazia porque a política barrou.
