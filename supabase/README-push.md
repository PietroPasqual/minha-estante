# Push de capítulo novo — como ligar

O app **já avisa** quando encontra capítulos novos, usando notificação local:
ele confere uma vez por dia enquanto está aberto e mostra o aviso do sistema.
Isso funciona sem nenhuma configuração.

Para receber aviso **com o app fechado**, é preciso a parte do servidor.
São quatro passos:

> **Onde isto está em produção (conferido em 22/10/2026):** a tabela
> `push_inscricoes` existe e está **vazia** (0 inscritos); a Edge Function
> `avisar-capitulos` **não está publicada**; não há segredo
> `cron_secret_avisar_capitulos` no Vault nem job `avisar-capitulos-*` no
> `pg_cron`; e a extensão `pg_net` **não está ligada**. Ou seja: o passo 1
> rodou e os passos 2 a 4 não. O aviso local continua funcionando. Ver o
> item 3 do `PENDENTE.md`.

## 1. Criar a tabela

No painel do Supabase → SQL Editor, rode o conteúdo de `push-setup.sql`.

## 2. Gerar as chaves VAPID

No seu computador:

```bash
npx web-push generate-vapid-keys
```

Guarde as duas chaves que aparecerem.

## 3. Guardar as chaves no Supabase

Painel → Edge Functions → Secrets, adicione:

- `VAPID_PUBLIC_KEY` — a chave pública
- `VAPID_PRIVATE_KEY` — a chave privada
- `VAPID_SUBJECT` — `mailto:seu@email.com`
- `CRON_SECRET` — um valor longo e aleatório, só seu. É ele que separa o
  agendamento de qualquer outra pessoa: sem esse cabeçalho a função
  responde 401 e não faz nada.

  Para gerar um: `openssl rand -base64 32`

No app, coloque a chave **pública** em `app-react/.env`:

```
VITE_VAPID_PUBLIC_KEY=cole-a-chave-publica-aqui
```

## 4. Publicar a função e agendar

```bash
supabase functions deploy avisar-capitulos
```

### O segredo não vai dentro do SQL

O agendamento antigo colava a **service-role key** no comando do cron.
Esse comando fica gravado em texto puro na tabela `cron.job`, que
qualquer papel com leitura no schema `cron` enxerga — e a service-role
key ignora RLS e abre o banco inteiro. Um segredo guardado assim está
guardado no lugar mais visível do banco.

O Vault resolve: o segredo entra uma vez, criptografado, e o comando do
cron só carrega o **nome** dele.

```sql
-- 1) Guarda o mesmo CRON_SECRET que você pôs nos secrets da função.
select vault.create_secret('COLE-O-CRON-SECRET-AQUI', 'cron_secret_avisar_capitulos');
```

```sql
-- 2) Agenda. Nada de segredo no texto: a chave `anon` é pública (ela já
--    vai no JavaScript do site) e serve só para passar pelo verify_jwt;
--    quem de fato autoriza é o x-cron-secret, que sai do Vault.
select cron.schedule(
  'avisar-capitulos-diario',
  '0 12 * * *',                     -- todo dia às 12h UTC (9h no horário de Brasília)
  $$
  select net.http_post(
    url     := 'https://SEU-PROJETO.supabase.co/functions/v1/avisar-capitulos',
    headers := jsonb_build_object(
      'Content-Type',   'application/json',
      'Authorization',  'Bearer SUA-CHAVE-ANON',
      'x-cron-secret',  (select decrypted_secret
                           from vault.decrypted_secrets
                          where name = 'cron_secret_avisar_capitulos')
    )
  )
  $$
);
```

Troque `SEU-PROJETO` e `SUA-CHAVE-ANON` pelos seus valores. A chave
`anon` está no painel → Settings → API, e não é segredo.

> **Se você já agendou pelo jeito antigo**, o comando com a
> service-role key continua gravado. Tire-o e considere a chave
> exposta:
>
> ```sql
> select cron.unschedule('avisar-capitulos-diario');
> ```
>
> Depois agende de novo pelo bloco acima, e gire a service-role key no
> painel → Settings → API → "Reset service role key".

> As extensões `pg_cron` e `pg_net` precisam estar ativas
> (painel → Database → Extensions).

## Se algo não funcionar

O push depende de HTTPS e não funciona no iOS a não ser que o app esteja
instalado na tela inicial. A notificação local (passo zero) continua
funcionando em todos os casos.
