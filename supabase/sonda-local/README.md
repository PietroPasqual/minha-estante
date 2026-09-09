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

# 2. o que o Supabase faz por padrão com os papéis — sem isto o teste
#    mediria o GRANT em vez da política
psql "$URL" -c "
  grant usage on schema public, auth to anon, authenticated;
  grant select, insert, update, delete on all tables in schema public to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;"
psql "$URL" -f supabase/fechar-anon.sql   # e o que o projeto revoga depois

# 3. o auth.uid() do prelúdio lê `request.jwt.claim.sub`; o PostgREST 12
#    publica `request.jwt.claims` (JSON). Aceite os dois:
psql "$URL" -c "
  create or replace function auth.uid() returns uuid language sql stable as \$\$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub'
    )::uuid \$\$;"

# 4. as duas contas, direto nas tabelas (aqui não há GoTrue)
psql "$URL" -c "
  insert into auth.users (id) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') on conflict do nothing;
  insert into public.perfis (user_id, display_name, username) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa','Sonda A','sondaa'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','Sonda B','sondab') on conflict do nothing;"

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

## O que este ambiente NÃO reproduz

- **O GoTrue.** Senha, confirmação por email e expiração de token não
  existem aqui — o gateway assina um JWT para qualquer senha. A sonda
  não mede nada disso, então não faz falta; se um dia medir, medirá
  contra produção.
- **Os grants exatos do seu projeto.** O passo 2 é o padrão do Supabase.
  Se alguém revogou algo à mão no painel, o local não sabe.
- **Os dados reais.** Semeie o que a sonda precisa medir. Um banco vazio
  faz TODA sonda de leitura passar pelo motivo errado — lista vazia
  porque não há linha não é lista vazia porque a política barrou.
