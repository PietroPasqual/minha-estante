# Push de capítulo novo — como ligar

O app **já avisa** quando encontra capítulos novos, usando notificação local:
ele confere uma vez por dia enquanto está aberto e mostra o aviso do sistema.
Isso funciona sem nenhuma configuração.

Para receber aviso **com o app fechado**, é preciso a parte do servidor.
São quatro passos:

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

No app, coloque a chave **pública** em `app-react/.env`:

```
VITE_VAPID_PUBLIC_KEY=cole-a-chave-publica-aqui
```

## 4. Publicar a função e agendar

```bash
supabase functions deploy avisar-capitulos
```

Depois, no SQL Editor, agende a execução diária:

```sql
select cron.schedule(
  'avisar-capitulos-diario',
  '0 12 * * *',                     -- todo dia às 12h UTC (9h no horário de Brasília)
  $$ select net.http_post(
       url := 'https://SEU-PROJETO.supabase.co/functions/v1/avisar-capitulos',
       headers := '{"Authorization": "Bearer SUA-SERVICE-ROLE-KEY"}'::jsonb
     ) $$
);
```

Troque `SEU-PROJETO` e `SUA-SERVICE-ROLE-KEY` pelos seus valores.

> As extensões `pg_cron` e `pg_net` precisam estar ativas
> (painel → Database → Extensions).

## Se algo não funcionar

O push depende de HTTPS e não funciona no iOS a não ser que o app esteja
instalado na tela inicial. A notificação local (passo zero) continua
funcionando em todos os casos.
