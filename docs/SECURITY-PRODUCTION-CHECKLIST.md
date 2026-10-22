# Segurança em produção — checklist e registro da revisão de 23/09/2026

Este arquivo separa duas coisas que não podem se confundir:

- **APLICADO NO CÓDIGO** — está no repositório, testado, e entra no ar
  quando o app é publicado e os `.sql` são rodados no painel;
- **AÇÃO MANUAL NECESSÁRIA** — só existe no painel do Supabase (ou do
  GitHub/Cloudflare). Nada aqui afirma que uma configuração dessas está
  ligada: quem escreveu este arquivo não tem acesso ao painel.

Nenhum segredo aparece aqui. A chave `anon`/publishable é pública por
desenho; a `service_role` nunca vai para `VITE_*`, bundle, HTML,
`localStorage` ou `sessionStorage` (conferido: zero ocorrências no `dist/`).

---

## 1. Rodar em produção — a ordem

**Antes:** Database → Backups — confirme que existe um backup de hoje (ou
PITR ligado). Todas as migrações abaixo são aditivas e não apagam linha
de tabela do app, mas é o hábito certo antes de qualquer SQL em produção.

**Não use `supabase db push` nem `db reset`**: o histórico de migrações
de produção não corresponde a estes arquivos. Um arquivo por vez, no
**SQL Editor** do painel, conferindo o relatório que cada um imprime no
fim (o "Esperado" está escrito no próprio arquivo).

São quatro fases, e a ordem entre elas importa: o catálogo passa a ser
gravado pelo servidor, e a porta antiga só fecha depois que a nova está
no ar.

### Antes de tudo — o pré-voo (só leitura)

Cole `supabase/pre-voo-revisao.sql` no SQL Editor e rode. É um `select`
só, não muda nada, e responde no banco DE VERDADE o que o repositório não
consegue ver. Mande o resultado para quem for revisar (não há segredo
nele). Linhas com `ok = false`:

- **sobrecarga** — uma função de mesmo nome e outros argumentos. A
  migração recria a versão do repositório e ESTA fica como está, aberta.
  Medido: com uma `vincular_midia(jsonb, text, text)` plantada, a fase 1
  inteira rodou e ela continuou executável por visitante e por conta;
- **definer fora da matriz** — `security definer` que só existe em
  produção; classifique antes;
- **Storage: leitura sem restrição de pasta** com nome que o
  `storage-sem-listagem.sql` não conhece — continuaria deixando listar
  o balde;
- **coluna NÃO existe** — o arquivo que a usa falharia;
- **totais acima de 3000** e **linhas com obras de classes diferentes**
  — dado para olho humano (nada é corrigido sozinho).

A parte "2. fases" diz o que já rodou. Rode o pré-voo de novo ao fim de
cada fase: a fase concluída tem de aparecer como `aplicado`.

**Rodado em produção em 24/09/2026 (só leitura, pelo conector do
Supabase):**

- nenhuma sobrecarga; todas as colunas; os três papéis; `pg_cron`
  instalado; `unaccent` em `public` (o passo 9 move);
- as três políticas de Storage que deixam listar têm os nomes que o
  `storage-sem-listagem.sql` apaga;
- 198 obras no catálogo, 194 termos no cache, nenhum total acima de
  3000, nenhuma linha misturada pelo defeito do MAL/TMDB;
- nenhuma fase aplicada;
- **6 `security definer` que só existem em produção** — a funcionalidade
  de depoimentos (`pode_ver_perfil` e cinco `depoimentos_*`), que não
  está em nenhuma branch do repositório. Estão bem escritas e com as
  permissões certas; entraram na matriz com a classe que já têm (a
  `pode_ver_perfil` de logado, as outras de ninguém), então a matriz não
  muda nada nelas. **Versionar essa funcionalidade no repositório** é
  pendência de quem a escreveu; *(resolvido: o `supabase/depoimentos.sql`
  entrou no `main` com o PR #312, commit `d74dee9`, e é a instalação 8.12
  da `ordem.txt` — conferido em 22/10/2026)*
- `estante_publica` e `resumo_publico` em produção já escondiam a obra
  arquivada, com um cuidado a mais (tags nulas contam como "sem tag");
  as versões do repositório passaram a ter o mesmo cuidado, para o
  `definer-privilegio-minimo.sql` não trocar uma versão melhor por uma
  pior. As outras funções que as migrações recriam são idênticas às do
  `main`;
- ensaio: uma réplica local com o estado do `main`, os depoimentos
  (tabela, gatilhos, políticas e funções copiados de produção) e as
  versões de produção das duas funções — a fase 1 inteira rodou, as
  permissões dos depoimentos ficaram iguais, e depoimento entre amigos,
  aprovação, bloqueio escondendo e link público continuaram
  funcionando.

### Registro de produção — 24/09/2026

Aplicado pelo conector do Supabase, com autorização do dono do projeto:

1. **Instantâneo** (`supabase/instantaneo-antes-da-revisao.sql`): as
   definições de antes — 55 funções com grants, 91 políticas, 29 grants
   de tabela, 10 índices de `midias`, 7 extensões — guardadas em
   `interno.instantaneo_antes_da_revisao`, dentro do banco. É o "como
   era" de cada passo abaixo.
2. **Fase 1 inteira**, os 9 arquivos na ordem, cada relatório igual ao
   "Esperado". Conferência por impressão digital: o md5 de cada função
   criada ou reescrita em produção é igual ao da réplica local montada a
   partir dos arquivos do repositório. Depois: 198 obras no catálogo, 194
   termos no cache e 987 obras nas estantes (os mesmos números de antes);
   `unaccent` em `extensions`; Security Advisor sem "extensão em public"
   e com o visitante executando só as 6 públicas.
3. **Teste de fumaça** (transação desfeita, só contagens): link público,
   prévia e aparência para o visitante; estante própria, não lidas, em
   alta, populares, sugestões, cache, feed, catálogo e depoimentos para
   uma conta real; `buscas` e a telemetria recusados.
4. **Edge Function `catalogo-verificado`** publicada (versão 1, com
   `verify_jwt`), a partir dos arquivos do repositório — o código no ar
   foi conferido contra eles.

5. **App novo** — PR #310 mesclado na `main` (merge `4f9ebad`); o
   Cloudflare Pages publicou. A prova não é o painel (a rede deste
   ambiente não alcança o site): é o item 6, feito no app publicado —
   só o app novo chama a `catalogo-verificado`.
6. **Fase 3 conferida — as três fontes**, com quatro escolhas de
   sugestão reais (as duas do TMDB vieram depois do corte do item 7):
   - 03:02 UTC, um **anime pelo AniList** que já estava no catálogo: a
     `catalogo-verificado` respondeu 200, chamou
     `preparar_consulta_catalogo` e `registrar_catalogo_verificado` (as
     duas 200), a obra foi salva (201) e a linha do catálogo foi
     reescrita pela fonte (capa, sinopse, 4 gêneros, ano, total 24,
     `finalizada`). Linha existente com todos os ids não grava em
     `catalogo_log` — o sinal é `interno.catalogo_verificado` (ver a
     fase 3 abaixo).
   - 03:05 UTC, um **mangá pelo MangaDex** que não existia: linha nova
     (`criou`, `via = servidor`), com capa, sinopse, `lancamento`, os
     ids das quatro fontes e total vazio (mangá em andamento — o
     esperado, ver seção 6).
   - 03:16 UTC, uma **série pelo TMDB** que não existia: linha nova
     (`criou`, `via = servidor`), capa do `image.tmdb.org`, **sinopse
     em português**, 3 gêneros, ano, total 6 episódios, `finalizada`,
     ids do TMDB e do IMDb.
   - 03:17 UTC, um **filme pelo TMDB** que não existia: linha nova,
     sinopse em português, total = duração (127 min), `finalizada`.
   - As quatro: `catalogo-verificado` 200, com `preparar_consulta_catalogo`
     e `registrar_catalogo_verificado` 200, e a obra salva com o
     vínculo. Nenhum 4xx/5xx da função, nenhuma chamada à
     `vincular_midia` ou à `registrar_total`.
7. **Fase 4 — corte aplicado** (`catalogo-corte.sql`, a cópia sem
   comentários conferida linha a linha contra o arquivo). Relatório:
   `marco true`, `logado_vincula false`, `logado_registra_total false`,
   `anon_vincula false`, `servidor_grava true`. Chamadas reais como
   conta logada (transação desfeita): `vincular_midia`,
   `registrar_total` e `registrar_catalogo_verificado` → **42501
   permission denied**, as três. Pré-voo de novo: as 8 linhas da fase 1
   e a da fase 4 `aplicado`, nenhuma pendência de compatibilidade; 199
   obras no catálogo, 196 termos no cache, 988 obras nas estantes
   (crescimento normal de uso — nada apagado). Security Advisor:
   funções definer executáveis por conta logada **30** (eram 32), pelo
   visitante as 6 públicas, e as mesmas pendências manuais da seção 2.

   O corte veio antes da conferência do TMDB (item 6) e não dependia
   dela: o app novo não chama as portas antigas para fonte nenhuma,
   então mantê-las abertas não devolveria vínculo a série ou filme.

   Como era antes do corte (para desfazer, **só se o app antigo
   voltar ao ar**): as duas funções tinham `EXECUTE` para
   `authenticated` (`{postgres, service_role, authenticated}`, igual ao
   instantâneo). Desfazer = `delete from interno.marcos where nome =
   'catalogo_so_servidor';` e `grant execute` das duas para
   `authenticated` — o mesmo que está no comentário do fim do
   `catalogo-corte.sql`.

**As quatro fases estão aplicadas e conferidas em produção.**

Fora das quatro fases, no mesmo dia: **`supabase/molduras-cedidas.sql`**
(a cortesia de molduras que só o painel concede) aplicado em produção.
Relatório: `tabela true`, `rls true`, `politicas 1`, `anon_le false`,
`logado_escreve false`, `logado_le true`. As dez molduras cedidas à
conta de testes do dono. Conferido como conta real (transação
desfeita): a conta de testes lê as 10 suas; outra conta lê 0; o
visitante e as duas contas, ao tentar se dar uma moldura, recebem
**42501**. O app que lê a tabela sai com o merge deste PR; até lá nada
muda na tela.

### Registro de produção — 21–22/10/2026 (só leitura)

Auditoria do site e do banco, pelo navegador, pelo `curl` e pelo conector
do Supabase. Nada foi escrito em produção: as duas escritas tentadas
(itens 1 e 2 de "O que ficou aberto") pararam no modo de permissão da
sessão do assistente.

**O site.**
- No ar está o `main` (`cfdfc25`, PR #349). `estanty.com`,
  `www.estanty.com.br` e `http://` respondem 301 para
  `https://estanty.com.br/`. `.env` e `.git/config` respondem 404.
- Cabeçalhos: CSP com `script-src` por hash (sem `'unsafe-inline'`),
  `frame-ancestors 'none'` e `X-Frame-Options: DENY`, `nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`.
  **HSTS de 30 dias** (`max-age=2592000`, sem `includeSubDomains`).
- **A CSP recusa o Web Analytics que a Cloudflare injeta**
  (`static.cloudflareinsights.com/beacon.min.js`): dois erros no console
  em toda visita, e nada medido. Decisão do dono — `PENDENTE.md` item 43.
- `security.txt` válido até 01/08/2027.

**O banco** (projeto `tyeaxmbsndzmjxnreklm`, Postgres 17.6).
- 75 contas. RLS ligada em **toda** tabela de `public`.
- Edge Functions publicadas, todas com `verify_jwt: true`:
  `buscar-mangadex` (v5), `buscar-mangaupdates` (v6), `buscar-tmdb` (v6),
  `apagar-conta` (v1), `catalogo-verificado` (v2). No repositório e não
  publicadas: `avisar-capitulos` e `buscar-trakt`.
- `pg_cron`: `em-alta-de-hora-em-hora`, `interno-limites-faxina` e
  `interno-catalogo-faxina`. **Não** há `erros-faxina-diaria`.
- Depoimentos completos em produção: tabela (2 linhas), quatro gatilhos,
  funções e as cinco políticas.
- Security Advisor: RLS sem política **13** (as 12 de 24/09 + mais uma
  de `interno`), definer por `anon` **6** (as mesmas), definer por
  `authenticated` **30**, senha vazada **desligada**.
- Performance Advisor: `auth_rls_initplan` **5** — as cinco políticas
  de `depoimentos`, instaladas depois da última execução do
  `rls-uma-vez-por-consulta.sql`; FKs sem índice 11; índices não usados
  10; os dois `_backup` sem chave primária (85 e 1 linhas).

**O que ficou aberto** (detalhe no `PENDENTE.md`):
1. rodar as seções 1 e 2 do `supabase/erros-retencao.sql` (item 19; a
   seção 0 deu 27 linhas em 22/10/2026);
2. rodar de novo o `supabase/rls-uma-vez-por-consulta.sql` (item 44; o
   `depoimentos.sql` do repositório já escreve as cinco na forma certa);
3. a decisão do Web Analytics (item 43) e o HSTS (item 47).

### Fase 1 — SQL que serve ao app de hoje e ao novo

Nenhuma assinatura de função muda, nenhum tipo de retorno muda, e o app
publicado continua vinculando obra ao catálogo como sempre
(`vincular_midia` segue aberta até a fase 4).

| # | arquivo | o que faz | relatório esperado |
|---|---|---|---|
| 1 | `supabase/limites-de-uso.sql` | schema `interno`, `interno.consumir_limite`, `interno.marcos` | `anon_usa_schema false`, `logado_executa false` |
| 2 | `supabase/buscas-so-pela-funcao.sql` | tira o SELECT direto de `buscas` | `politicas 0`, `logado_le false`, `cache_le true`, `termos_guardados` igual ao de antes |
| 3 | `supabase/catalogo-com-fronteira.sql` | catálogo e cache com fronteira | `indices_por_classe 2`, `anon_executa 0`, `logado_executa 5`, `telemetria_legivel false` |
| 4 | `supabase/catalogo-verificado.sql` | as duas funções da Edge Function (só `service_role`) | `funcoes 2`, `anon_executa 0`, `logado_executa 0`, `servidor_executa 2` |
| 5 | `supabase/metricas-com-limite.sql` | visitas deduplicadas e com teto | `anon_visita false`, `anon_share true` |
| 6 | `supabase/nao-lidas-sem-bloqueado.sql` | "não lidas" não conta quem foi bloqueado | `costurada true`, `anon_executa false` |
| 7 | `supabase/definer-privilegio-minimo.sql` | a matriz de grants + `search_path` | nenhuma linha `nao_classificada`; `anon_executa` só nas 6 "visitante"; as 2 `servidor` sem `logado_executa` |
| 8 | `supabase/storage-sem-listagem.sql` | leitura pela API só da própria pasta | `leituras_sem_pasta 0` nos três baldes |
| 9 | `supabase/unaccent-fora-do-public.sql` | move a extensão se nada depender dela | `schema_atual = extensions` (ou aviso dizendo o que depende) |

Depois do passo 3, rode (só leitura) a consulta "as linhas que o defeito
do MAL/TMDB pode ter juntado", que está no fim do
`catalogo-com-fronteira.sql`. Ela lista as linhas do catálogo em que
pessoas guardaram obras de classes diferentes (anime e mangá, filme e
série). **Nenhuma é separada automaticamente**: decidir qual obra cada
pessoa quis exige a fonte.

**Se o passo 7 listar alguma função `nao_classificada`:** é uma função
`security definer` que existe em produção e não no repositório. Não é
erro do arquivo; é uma pergunta aberta — classifique-a na matriz do
`definer-privilegio-minimo.sql` e rode de novo.

### Fase 2 — publicar a função e o app

1. **Segredo** `TMDB_KEY` em Edge Functions → Secrets (a mesma chave v3
   da `buscar-tmdb`; se ela já está lá, nada a fazer). A `SUPABASE_URL`
   e as chaves do projeto o Supabase injeta sozinho — a secreta fica no
   servidor, nunca em `VITE_*`.
2. **Publicar a Edge Function** `catalogo-verificado`: Actions →
   "Publicar Edge Function" → `catalogo-verificado`. Sem
   `--no-verify-jwt`.
3. **Publicar o app** (o merge na `main`; o Cloudflare Pages acompanha).
   O app novo não chama mais `vincular_midia` nem `registrar_total`:
   manda só `{ ids, tipo }` para a função.

Entre os passos 2 e 3 nada quebra: o app antigo ainda usa a porta
antiga. Se o app subir ANTES da função, a escolha de sugestão salva a
obra sem vínculo até a função chegar — o `midiasService` trata toda
falha assim.

### Fase 3 — conferir de verdade

Com uma conta sua, no app publicado:

1. Adicione uma obra escolhendo uma sugestão (um mangá pelo AniList e
   uma série pelo TMDB). No painel, Table Editor → `obras`: a linha nova
   tem `midia_id` preenchido.
2. Edge Functions → `catalogo-verificado` → Logs: as chamadas respondem
   200. Um 503 com "catálogo indisponível" é a fase 1 incompleta (passo
   4); um 502 é a fonte fora do ar ou a `TMDB_KEY` faltando.
3. No SQL Editor (só leitura):

   ```sql
   select detalhe ->> 'via' as via, acao, count(*)
     from interno.catalogo_log
    where em > now() - interval '1 day'
    group by 1, 2 order by 1, 2;
   ```

   Aparecem linhas com `via = servidor` — **quando a escolha criou uma
   linha no catálogo ou acrescentou um id a ela**. Escolher uma obra
   que já está no catálogo com todos os ids não grava aqui; o sinal que
   aparece em toda escolha que passou pelo servidor é este:

   ```sql
   select v.fonte, m.tipo, v.em
     from interno.catalogo_verificado v
     join public.midias m on m.id = v.midia_id
    where v.em > now() - interval '1 day'
    order by v.em desc;
   ```

### Fase 4 — o corte

Só com a fase 3 conferida:

| # | arquivo | o que faz | relatório esperado |
|---|---|---|---|
| 10 | `supabase/catalogo-corte.sql` | tira `vincular_midia` e `registrar_total` do navegador e grava o marco `catalogo_so_servidor` | `marco true`, `logado_vincula false`, `logado_registra_total false`, `servidor_grava true` |

Depois dele, rodar de novo o `catalogo-com-fronteira.sql` ou o
`definer-privilegio-minimo.sql` **não reabre** as duas: ambos leem o
marco (provado na instalação limpa, que roda os dois de novo depois do
corte e repete as provas).

### A sonda de RLS

**A sonda de RLS do CI** (`supabase/sondar-rls.mjs`, job "Sonda de RLS")
ganhou sondas desta revisão: "B lista os termos do cache", "B lê a
telemetria de busca do catálogo", "anon lista o balde de capas" e as
quatro portas de escrita do catálogo. Elas ficam **vermelhas até os
passos correspondentes rodarem em produção**, e é o certo: são portas
que continuam abertas lá até lá. As duas "porta antiga" (`vincular_midia`
e `registrar_total`) só ficam verdes depois da fase 4 — em produção,
desde o corte de 24/09/2026.

A sonda foi rodada de ponta a ponta com PostgREST 12.2.3 de verdade
(`supabase/sonda-local/`): banco montado pela `ordem.txt` = **54 sondas,
0 portas abertas**; o mesmo banco sem o corte = **2 portas abertas** (as
duas antigas, e só elas); sem nenhum arquivo desta revisão, eram 9 com as sondas da época. A de Storage só mede
contra o Supabase real (o gateway local não encaminha `/storage`). As
sondas do catálogo mandam um id fora do formato: se a porta estiver
aberta, a função roda e recusa sem gravar — a sonda não suja o catálogo
(conferido: nenhuma linha nova).

### Desfazer

Cada arquivo termina com a seção "para desfazer", com os comandos
exatos. Resumo:

| arquivo | desfazer |
|---|---|
| `limites-de-uso.sql` | só depois dos outros: `drop function interno.consumir_limite(...)`; `drop table interno.limites`; `drop table interno.marcos` |
| `buscas-so-pela-funcao.sql` | `grant select on public.buscas to authenticated` + recriar a política (não recomendado) |
| `catalogo-com-fronteira.sql` | rodar de novo as funções de `midias-tmdb.sql` e `busca-cache.sql`; recriar os índices antigos; `grant select on public.midias to authenticated` |
| `metricas-com-limite.sql` | colar as duas `registrar_visita*` do `esquema-atual.sql` |
| `nao-lidas-sem-bloqueado.sql` | rodar de novo a `nao_lidas` do `nao-lidas.sql` |
| `definer-privilegio-minimo.sql` | corpos antigos no `bloqueio.sql` de antes da revisão (`git show d93c11e:supabase/bloqueio.sql`) e no `esquema-atual.sql`; `alter function ... set search_path = 'public'` |
| `storage-sem-listagem.sql` | recriar as três políticas "leitura pública" |
| `unaccent-fora-do-public.sql` | `alter extension unaccent set schema public` |
| `catalogo-verificado.sql` | antes, desfazer o corte e voltar o app; depois, `drop function` das duas públicas e das três `interno.*`, e `drop table interno.catalogo_verificado` (só carimbos) |
| `catalogo-corte.sql` | **junto com o app antigo**: `delete from interno.marcos where nome = 'catalogo_so_servidor'` e `grant execute` das duas a `authenticated` |

Nenhum "desfazer" apaga dado do app. Os únicos `drop table` possíveis
são das tabelas novas em `interno` (contadores, votos, registro).

---

## 2. AÇÃO MANUAL NECESSÁRIA — painel do Supabase

Os caminhos são os do painel atual (Dashboard → projeto). Se um nome
tiver mudado, a documentação do Supabase é a referência.

### 2.1 SMTP próprio — ANTES de ligar a confirmação de e-mail

**Feito em 24/09/2026.** Provedor: Resend, domínio `estanty.com.br`
verificado (região São Paulo, rastreamento de cliques desligado);
remetente `Estanty <nao-responda@estanty.com.br>`, `smtp.resend.com`,
porta 465. A chave de API do Resend está só no painel do Supabase. O
limite de e-mail do Auth passou de 2 para 30 por hora (log do Auth).
Teste: "Esqueci minha senha" entregue na caixa de entrada do Gmail, não
no spam. Avisos de segurança ligados: "Password changed" e "Email
address changed" (os outros cinco tratam de telefone, login social e
MFA, que o app não usa).

**Authentication → Emails → SMTP Settings** → "Enable custom SMTP".

O SMTP padrão do Supabase é para teste e tem limite de envio por hora
muito baixo. Com "Confirm email" ligado, **todo cadastro depende de um
e-mail chegar**: sem SMTP próprio, o cadastro para de funcionar no
primeiro pico. Configure remetente, host, porta, usuário e senha do
provedor (a senha fica no painel, nunca no repositório) e mande um
e-mail de teste antes do passo seguinte.

Depois: **Authentication → Emails → Templates** → confira os modelos
"Confirm signup" e "Reset password" em português.

### 2.2 Confirmar e-mail

**Ligado em 24/09/2026**, depois do teste do SMTP. Conferido com um
cadastro real: e-mail enviado no mesmo segundo, conta sem
`email_confirmed_at` até o clique no link (13 s depois), primeiro login
só depois disso; o e-mail chegou em português. As 67 contas anteriores
já estavam confirmadas — nenhuma perdeu acesso.

**Authentication → Sign In / Providers → Email → "Confirm email" = ON**

- O app já trata o estado (ver seção 3.1): o cadastro diz para onde foi
  o link, o login antes da confirmação oferece "Reenviar link de
  confirmação", e o link vencido é explicado na tela.
- **Sessões existentes não caem.** Contas criadas com a confirmação
  desligada já estão marcadas como confirmadas. Para conferir antes (só
  leitura), no SQL Editor:
  `select count(*) from auth.users where email_confirmed_at is null;`
  — se der mais que zero, essas contas passam a precisar do link.
- **Authentication → URL Configuration**: "Site URL" = o domínio de
  produção; em "Redirect URLs", o domínio de produção (e, se quiser que
  o link funcione nas prévias, o padrão das prévias do Cloudflare
  Pages). O app manda `emailRedirectTo` = o endereço atual; fora da
  lista, o Supabase volta para o "Site URL".

### 2.3 Senhas

**Authentication → Sign In / Providers → Email → "Prevent use of leaked passwords" = ON**
(segundo a documentação do Supabase, é recurso do plano Pro em diante.
**Em 24/09/2026 a organização está no plano Free**, então a opção não
existe: o aviso do Security Advisor fica até uma decisão de plano.) O app já traduz a recusa
("Essa senha já apareceu em vazamentos conhecidos…", `lib/erroAuth.js`).

**Authentication → Sign In / Providers → Email:**

- "Minimum password length" = **6**;
- "Password requirements" = **Letters and digits**.

É exatamente a regra que a tela já aplica (`lib/senha.js`: 6+ com letra
e número). Hoje ela só vale no navegador; com isto, vale no servidor.
Para subir o mínimo (8 é o recomendado), mude **junto** o
`MINIMO_SENHA` e a frase "Use pelo menos 6 caracteres" do
`lib/erroAuth.js`, senão a tela aceita o que o servidor recusa.

O app não guarda, não calcula hash e não transporta senha para outro
lugar: o Supabase Auth continua responsável por senhas e sessões.

### 2.4 Abuso

- **Authentication → Rate Limits**: revise os limites de envio de e-mail
  por hora, de cadastro/login por IP e de verificação. Com SMTP próprio,
  o limite de e-mail passa a ser editável.
- **CAPTCHA — NÃO ligue ainda.** Em **Authentication → Attack
  Protection → "Enable Captcha protection"**, ligar exige que o app
  mande o `captchaToken` no cadastro, no login e na recuperação. O app
  **não** manda hoje: ligar só no painel **derruba o cadastro e o
  login**. É uma mudança de código própria (widget hCaptcha ou
  Turnstile na tela de entrada + `options.captchaToken`), a fazer
  quando houver sinal de cadastro automatizado.

### 2.5 Conta, projeto e backups

- **MFA na conta do Supabase** de quem administra o projeto (menu da
  conta → Account preferences / Security) e em toda conta com acesso
  ao projeto (Organization → Team).
- **GitHub**: 2FA obrigatório na conta; em Settings → Branches, proteção
  da `main` (PR obrigatório, CI obrigatório); Secrets and variables →
  Actions contém `SUPABASE_ACCESS_TOKEN` (credencial de deploy — trate
  como senha).
- **Rotação**: se algum segredo tiver vazado ou passado por pessoa que
  saiu, rode a chave em **Project Settings → API Keys**
  (`service_role`/secret) e **Settings → JWT** quando aplicável, o
  `SUPABASE_ACCESS_TOKEN` em supabase.com/dashboard/account/tokens, e os
  segredos das Edge Functions (`npx supabase secrets set ...`).
- **Backups**: Database → Backups — confira a retenção do plano.
  **PITR** (Point in Time Recovery) é complemento pago; ligue se o plano
  permitir.
- **Logs**: Logs & Analytics (Auth, Postgres, API, Edge Functions) — os
  pedidos recusados por limite deixam rastro também em
  `interno.limites` (`select * from interno.limites where recusadas > 0`).

### 2.6 Revisão periódica

- **Advisors → Security Advisor** e **Performance Advisor**: depois de
  cada migração, e uma vez por mês. A seção 5 diz quais avisos são
  intencionais.
- **RLS**: a cada tabela nova, rodar `supabase/instalacao/provas.sql` e
  `provas-seguranca.sql` num banco descartável (o
  `instalacao-limpa.test.js` faz isso com `DATABASE_URL_TESTE`), e o job
  "Sonda de RLS" contra produção.

---

## 3. APLICADO NO CÓDIGO

### 3.1 Auth: o estado "e-mail ainda não confirmado"

| onde | o quê |
|---|---|
| `services/authService.js` | `cadastrar` manda `emailRedirectTo`; `reenviarConfirmacao(email)` (`auth.resend({ type: "signup" })`) |
| `lib/erroAuth.js` | `ehEmailNaoConfirmado(erro)` (por `code` e por frase); `erroDoLink(#, ?)` para link vencido/usado |
| `features/auth/AuthScreen.jsx` | cadastro sem sessão diz para onde foi o link; login antes de confirmar mostra "Reenviar link de confirmação" (embaixo do botão, mesma classe do "Esqueci minha senha"); link vencido é explicado e o endereço é limpo |
| `features/auth/PortaDeEntrada.jsx` | link com erro abre o formulário direto, em vez da apresentação |

Nenhuma cor, fonte ou regra de CSS nova.

### 3.2 Cache de busca e catálogo

- `buscas`: sem SELECT direto; leitura só por `busca_em_cache` (termo
  exato). Continua **global**, **sem `user_id`**, com todas as linhas.
- Leitura do cache confere o título (`lib/buscaCache.js →
  linhaDoCatalogoConfere`, a mesma régua `tituloConfiavel` da busca na
  rede) em `capitulosService.lerDoCatalogo` e `importService.completar`.
- `registrar_busca`: termo com a forma exata do app
  (`^[a-z0-9]+( [a-z0-9]+)*$`, 3–200), tipo validado, até 20 ids que
  existem, **mescla** (nova escolha na frente, até 5) em vez de
  sobrescrever, 60/h por conta.
- `registrar_total`: um voto por conta por obra; total servido =
  `menor(maior voto, segundo maior + 2)` (sem folga em obra finalizada);
  com um voto só, nada muda; `pub` precisa de 2 dos 3 votos recentes;
  60/h.
- `vincular_midia`: formato de id por fonte; **classe separada para MAL
  (anime × mangá) e TMDB (filme × tv)** — defeito real, reproduzido;
  ordem fixa de preferência dos ids; capa só de host conhecido; teto por
  item de título alternativo e gênero; `fonte` de lista fechada; limites
  (300 chamadas/h, 60 criações/h, 300/dia, 30 acréscimos de id/h);
  registro de quem criou e de quem acrescentou id (`interno.catalogo_log`).
- `marcar_busca`: sessão obrigatória, 60/h. `vezes_buscada` e
  `buscada_em` saíram da API (grant por coluna em `midias`).
- **O catálogo passa a ser escrito pelo servidor** (`catalogo-verificado.sql`
  + Edge Function `catalogo-verificado`). O app manda só `{ ids, tipo }`;
  a função confere a sessão, consulta AniList, MangaDex ou TMDB pelo id
  e só aceita a resposta com id e tipo iguais aos pedidos; grava com
  `registrar_catalogo_verificado`, que só a `service_role` executa.
  - identidade: a linha do id consultado vence; outra fonte que cita um
    id da linha vincula e acrescenta o id (vindo da fonte); MAL e TMDB
    por classe; série/dorama e mangá/livro são a mesma família; ambíguo
    (duas candidatas sem o id consultado) e outra família ficam sem
    vínculo;
  - total e `pub` da linha identificada passam a ser os da fonte (é o
    que conserta um total envenenado antes); título, sinopse, capa,
    gêneros e adulto são refeitos só quando a linha nasceu dessa fonte;
  - custo: obra conferida nas últimas 24 h vincula sem consultar a
    fonte; cota de consulta 60/h e 300/dia por conta; linhas novas no
    mesmo teto do `vincular_midia` (60/h, 300/dia); com cota estourada ou
    fonte fora do ar, a obra que já está no catálogo vincula do mesmo
    jeito (sem atualizar nada);
  - `catalogo-corte.sql` tira `vincular_midia` e `registrar_total` do
    navegador e deixa o marco que impede reabri-las (fase 4 da seção 1).
  - `registrar_busca` e `marcar_busca` continuam com o app: são sinais
    de busca, com limite e mescla, e a leitura do cache confere o título.

### 3.3 Métricas

- `registrar_visita`: sessão obrigatória; não conta a própria estante,
  perfil inexistente nem bloqueio; uma vez por visitante/perfil/dia
  (hash com sal diário, apagado no dia seguinte — nenhum par visitante →
  perfil fica guardado); 120/h.
- `registrar_visita_share`: continua do `anon`; o dono logado não conta;
  30 por hora por link. Métrica aproximada, de propósito.

### 3.4 Privilégios, `search_path` e oráculos

- Matriz explícita (seção 4) em `definer-privilegio-minimo.sql`:
  `revoke` de PUBLIC, `anon` e `authenticated`, e `grant` só ao papel
  certo. `service_role` não perde nada; ganha EXECUTE explícito só nas
  duas da classe `servidor`. A classe `ate_o_corte` lê o marco do
  `catalogo-corte.sql`: rodar a matriz de novo não reabre as duas
  funções antigas do catálogo.
- `search_path = ''` em todas as `security definer` de `public`.
- `atividade_visivel_para` só responde por quem pergunta (era um
  oráculo de "Fulano é amigo de Beltrano?").
- `buscar_por_nick` não devolve mais o começo do e-mail.
- As duas também estão endurecidas no próprio `bloqueio.sql`: reexecutar
  aquele arquivo não reabre nada (provado: reexecutado sobre o banco
  migrado, as provas continuam passando).
- `nao_lidas()` não conta mais mensagem de quem você bloqueou (o selo
  acendia para conversa que a pessoa não consegue abrir).
- `estante_publica` e `resumo_publico` não mostram obra arquivada (como
  a `colecao_publica` e o próprio `EstantePublica.jsx` já diziam).

### 3.5 Storage

As três políticas "leitura pública" viraram "ler a própria pasta"
(`storage-completo.sql` e `storage-sem-listagem.sql`). As imagens
continuam abrindo pela URL pública (balde `public = true`, que não
consulta a RLS); o que fechou foi **listar** o balde. Escrita continua
presa à pasta do `auth.uid()` — nada foi afrouxado.

### 3.6 Instalação limpa e testes

- `00-preludio.sql` passou a ter os privilégios padrão do Supabase —
  sem eles as provas passavam por um motivo que produção não tem.
- `nao-instala.txt` dizia que o `fechar-anon.sql` estava no
  `rodar-tudo.sql`; não estava. A instalação limpa deixava o `anon`
  executando 12 funções `security definer` (medido). Corrigido pela
  matriz.
- `fechar-anon.sql` poupava 5 públicas e esquecia a `aparencia_publica`.
- `politicas-faltantes.sql` não recria mais a leitura de `buscas`.
- `sondar-rls.mjs`: duas sondas anon chamavam RPC com argumentos que não
  existem (404 contava como "fechado") — agora medem.
- Testes: `instalacao/provas-seguranca.sql` (8 blocos; o do catálogo
  em três partes — 4a o navegador sem porta de escrita, 4b o servidor
  gravando só o que a fonte disse, 4c as portas antigas durante a
  transição; testado por mutação: 13 regras do catálogo verificado
  revertidas uma a uma, 13 provas falhando), a instalação limpa rodando
  de novo os arquivos que dão grant depois do corte e repetindo as
  provas, os testes da Edge Function (`fonte.test.ts`, `atender.test.ts`,
  38 casos, 8 mutações pegas),
  **a cadeia inteira rodando localmente** em 24/09 (a função no Deno,
  um gateway que faz o papel do Supabase — `verify_jwt`,
  `/auth/v1/user`, chave `sb_secret_` virando `service_role` —,
  PostgREST 12.2.3, Postgres montado pela `ordem.txt`, e o
  `midiasService` do app chamando `functions.invoke`): 12 cenários com
  as chaves antigas (JWT) e os mesmos 12 com as novas
  (`sb_publishable_`/`sb_secret_`), 12 escolhas simultâneas da mesma
  obra nova resultando em uma linha só, e o app de HOJE (o do `main`)
  vinculando normalmente antes do corte e recebendo `null`, sem quebrar,
  depois dele. As fontes nessa rodada eram um dublê no formato
  documentado — os campos são os mesmos que o app já lê delas em
  produção —; a chamada real às fontes é a fase 3 da seção 1,
  `revisao-de-seguranca.test.js` (matriz × RPCs do app, sem banco),
  `email-nao-confirmado.test.jsx`, `authService.test.js`, e casos novos
  em `buscaCache`, `capitulosService`, `importService` e `erroAuth`.

---

## 4. Matriz das funções `security definer`

Classes: **A** precisa ser definer · **B** poderia ser invoker · **C**
definer, mas não exposta · **D** endpoint público intencional · **E**
interna · **F** só do servidor (`service_role`, pela Edge Function).

Na matriz do `definer-privilegio-minimo.sql` as classes viram papéis:
`visitante` (D), `logado` (A/B), `servidor` (F), `ate_o_corte` (as duas
portas antigas do catálogo: logado até o `catalogo-corte.sql`, ninguém
depois) e `ninguem` (C/E).

Todas com `search_path = ''` depois desta revisão.

| função | quem chama | classe | lê | escreve | `auth.uid()` | limite | ação |
|---|---|---|---|---|---|---|---|
| `estante_publica(uuid)` | anon, logado | D | perfis_share, obras, auth.users (nome) | — | não (o uuid é a credencial) | — | mantida; sem arquivadas |
| `colecao_publica(uuid)` | anon, logado | D | colecoes, obras, auth.users (nome) | — | não | — | mantida |
| `resumo_publico(uuid)` | anon, logado | D | perfis_share, obras, auth.users | — | não | — | contagem sem arquivadas |
| `aparencia_publica(uuid)` | anon, logado | D | perfis_share, perfis | — | não | — | mantida |
| `registrar_visita_share(uuid)` | anon, logado | D | perfis_share | visitas | dono não conta | 30/h por link | teto |
| `nick_disponivel(text)` | anon, logado | D | perfis | — | ignora o próprio | não (ver riscos) | mantida |
| `atividade_visivel_para(uuid, uuid)` | logado (política de `atividades`) | A | atividades, amizades, seguidores, perfis, bloqueios | — | **sim** (novo) | — | oráculo fechado |
| `eh_membro(uuid)` | logado (políticas de grupo) | A | grupo_membros | — | sim | — | mantida |
| `ha_bloqueio(uuid, uuid)` | logado (14 políticas) | A | bloqueios | — | sim (par com quem pergunta) | — | mantida |
| `pode_ver_estante(uuid)` | logado | A | perfis, amizades, grupo_membros, bloqueios | — | sim | — | mantida |
| `bloquear(uuid)` | logado | A | perfis | bloqueios, amizades, seguidores | sim | — | mantida |
| `cancelar_denuncia(uuid)` | logado | A | — | denuncias | sim | — | mantida |
| `denunciar(...)` | logado | A | perfis, obras, mensagens, grupos | denuncias | sim | 10/h (já existia) | mantida |
| `criar_grupo(...)` | logado | A | amizades | grupos, grupo_membros | sim | não | mantida |
| `marcar_lida(text, uuid)` | logado | B | — | conversas_lidas | sim | — | mantida (tem política própria; pode virar invoker) |
| `nao_lidas()` | logado | B | mensagens, grupo_mensagens, conversas_lidas, bloqueios | — | sim | — | **não conta bloqueado** (`nao-lidas-sem-bloqueado.sql`) |
| `estante_do_perfil(uuid)` | logado | A | obras, obras_notas (públicas) | — | via pode_ver_estante | — | mantida |
| `lista_do_perfil` / `listas_do_perfil` | logado | A | colecoes, obras | — | via pode_ver_estante | — | mantidas |
| `estatisticas_publicas(uuid, text)` | logado | A | leituras, obras | — | via pode_ver_estante | — | mantida |
| `em_alta_agora()` | logado | A | em_alta, midias | — | exige sessão | — | mantida |
| `populares_de_sempre(int)` | logado | A | obras, midias | — | exige sessão; piso 3 pessoas | — | mantida |
| `sugestoes_de_perfil(int)` | logado | A | perfis, obras, amizades, seguidores, midias | — | sim | teto interno | mantida |
| `notas_da_comunidade(uuid[])` | logado | A | obras (agregado, piso 3) | — | só grant | teto 50 ids | mantida |
| `buscar_por_nick(text)` | logado | A | perfis | — | sim (bloqueio) | não | **sem e-mail** |
| `busca_em_cache(...)` | logado | A | buscas, midias | — | só grant | não | única leitura de `buscas` |
| `registrar_busca(...)` | logado | A | midias | buscas | **sim** | 60/h | validação + mescla |
| `registrar_total(...)` | logado **até o corte**; depois, ninguém | A | midias, votos | votos, midias.total/pub | **sim** | 60/h | votos; sai do navegador no `catalogo-corte.sql` |
| `marcar_busca(uuid)` | logado | A | — | midias.vezes_buscada | **sim** | 60/h | limite |
| `vincular_midia(...)` | logado **até o corte**; depois, ninguém | A | midias | midias, catalogo_log | sim | 300/h; 60 criações/h | fronteira; sai do navegador no `catalogo-corte.sql` |
| `preparar_consulta_catalogo(uuid, text, text, text)` | só `service_role` (Edge Function) | F | midias, catalogo_verificado | interno.limites | não: o usuário vem do Auth, na função | 60/h, 300/dia por conta | **nova** |
| `registrar_catalogo_verificado(...)` | só `service_role` (Edge Function) | F | midias | midias, catalogo_log, catalogo_verificado | não: idem | 60 criações/h, 300/dia | **nova**; grava só o que a fonte respondeu |
| `registrar_visita(uuid)` | logado | A | perfis, bloqueios | visitas, visitas_vistas | **sim** | 120/h + 1/dia/par | dedupe |
| `perfis_escolhas_sao_suas()` | gatilho | C | obras, colecoes | — | — | — | sem EXECUTE para a API |
| `recalcular_em_alta()` | pg_cron | E | atividades, obras, midias | em_alta | — | — | sem EXECUTE para a API |
| `carimbar_updated_at()` (invoker) | gatilho | E | — | — | — | — | `search_path=''`; sem EXECUTE |
| `contagens_do_feed`, `resumo_dos_amigos`, `ultima_obra_de_cada` (invoker) | logado | B (já são) | via RLS | — | RLS | — | perderam o `anon` |
| `interno.*` (8 funções) | só as de cima | E | — | interno.* | — | — | schema sem USAGE para a API |

---

## 5. Security Advisor — antes e depois

O "antes" vem do que foi relatado e do que a instalação local
reproduz. O "depois" é o **Security Advisor rodado em produção em
24/09/2026**, pelo conector do Supabase, depois do corte (registro na
seção 1). Ele lista hoje quatro avisos: RLS sem política (INFO),
definer executável por `anon`, definer executável por `authenticated`
e a senha vazada; os demais desta tabela não aparecem mais.

| aviso | antes | depois (medido em produção, 24/09) | intencional? | risco residual e por que fica |
|---|---|---|---|---|
| Leaked Password Protection Disabled | sim | **continua** — exige plano Pro (a organização está no Free) | não | configuração de painel; decisão de plano |
| Extension in Public (`unaccent`) | sim | **resolvido** (`unaccent` em `extensions`) | — | nenhum código usa a extensão |
| Public bucket allows listing (3 baldes) | sim | **resolvido** | — | — |
| Function Search Path Mutable | possível no `carimbar_updated_at` numa instalação nova | **nenhum** | — | — |
| RLS enabled, no policy (INFO) | `em_alta`, os dois `_backup` | **12**: esses 3 + `buscas` + as 8 tabelas de `interno` | **sim** | tabelas lidas só por função definer; `interno` sem USAGE para a API; backups sem acesso de cliente |
| Security definer executável por `anon` | as públicas | **6**: estante_publica, colecao_publica, resumo_publico, aparencia_publica, registrar_visita_share, nick_disponivel | **sim** | link público e cadastro; o uuid do link é a credencial |
| Security definer executável por `authenticated` | dezenas | **30** depois do corte (**32** antes dele): as 23 só de quem tem conta (classes A/B da seção 4) + `pode_ver_perfil` (dos depoimentos, que só existem em produção — seção 1) + as 6 públicas; as 2 do servidor e as 2 portas antigas fora. Num banco montado só pelo repositório, sem os depoimentos: 29 (31 antes do corte) | **sim** | são a API do app; cada uma valida `auth.uid()`, é portão de política, ou é pública por link |
| RLS policy always true | `erros` (INSERT para qualquer um) | **não listado** pelo Advisor de 24/09 — a política continua `with check (true)` para INSERT | **sim** | registro de erro antes do login; tem teto de tamanho. A retenção de 90 dias está escrita no `erros-retencao.sql`, mas **não estava agendada** em 22/10/2026 (`PENDENTE.md` item 19) |

Reconferido em 21/10/2026: os mesmos quatro avisos de segurança, com a
contagem de "RLS sem política" em 13. Os números de desempenho estão no
registro de 21–22/10/2026, na seção 1.

Os dois `_backup` (`leituras_invalidas_backup`,
`obras_capitulo_invalido_backup`) **não são vazamento**: RLS ligada e
nenhuma política = nenhum cliente lê. Higiene sugerida, sem pressa:
decidir a retenção e então `alter table ... set schema archive` (schema
sem USAGE para a API) ou apagar — **nunca automaticamente**.

---

## 6. Riscos residuais

1. ~~**Catálogo: até a fase 4 da seção 1, a porta antiga continua aberta.**~~
   **Fechada em produção em 24/09/2026** (registro na seção 1). Até o
   corte, `vincular_midia` e `registrar_total` aceitavam o que o
   navegador mandava (com a fronteira: votos, classe, capa, limites), e
   duas contas combinadas ainda conseguiam votar um total. **Depois do
   corte, o catálogo só aceita o que a fonte respondeu.** Vale para
   qualquer outro banco: até o `catalogo-corte.sql` rodar nele, a porta
   continua aberta lá.
2. **O que o servidor ainda não resolve.**
   - Totais envenenados ANTES do corte em obra em lançamento: a fonte
     costuma não dar total de mangá em andamento (AniList `chapters`
     nulo, MangaDex sem `lastChapter`), então a resposta dela não
     substitui o número. Para achar os suspeitos (só leitura):
     `select id, tipo, titulo, total from public.midias where total > 3000 order by total desc;`
     — corrigir à mão, com a fonte aberta.
   - Mangá em andamento raramente ganha total no catálogo (pelo mesmo
     motivo). Não é regressão de segurança: a conferida diária cai na
     busca pela rede quando o catálogo não tem número, como sempre.
   - Sugestão que só tem id do MangaUpdates (ou só da Open Library)
     deixa de ser catalogada depois do corte — a obra salva sem vínculo.
     Verificar pelo MangaUpdates é um próximo passo, e não foi feito
     sem poder testar contra a API real.
   - Os links entre fontes (`links.al` do MangaDex) são editados pela
     comunidade da própria fonte. Um link errado lá pode LIGAR uma
     escolha a uma linha existente, mas não troca o título, a capa nem
     o total dela (esses só mudam pela fonte de origem da linha).
   - O limite do AniList é por IP, e o IP da Edge Function é de todo o
     projeto. O atalho de 24 h e a cota por conta seguram o uso normal;
     num 429 da fonte, a obra já catalogada vincula do mesmo jeito.
   - As chamadas reais às fontes não foram feitas no ambiente da
     revisão (a rede dele bloqueia AniList, MangaDex e TMDB). As
     respostas foram testadas pelo formato documentado e pelo que o app
     já lê delas. Em produção, na fase 3 (24/09), **as três
     responderam e gravaram certo**: AniList, MangaDex e TMDB (série e
     filme, sinopse em português). Uma falha futura de fonte salva a
     obra sem vínculo, como toda falha do `midiasService`.
3. **Linhas já misturadas pelo defeito do MAL/TMDB** continuam como
   estão até alguém decidir (consulta no fim do `catalogo-com-fronteira.sql`).
4. **`nick_disponivel` e `buscar_por_nick`** respondem se um @nick existe
   — é o recurso. Sem limite por conta (o primeiro roda sem sessão).
5. ~~`nao_lidas()` contava mensagem de quem você bloqueou~~ — corrigido
   em `nao-lidas-sem-bloqueado.sql`, com prova (seção 8 do
   `provas-seguranca.sql`).
6. **Contadores de visita** continuam aproximados: 30/h por link público
   é o teto, não uma deduplicação.
7. **Sem CAPTCHA** até a mudança de código da seção 2.4.
8. **Reexecutar arquivo antigo** — o `bloqueio.sql` já traz as versões
   endurecidas (e um teste cobra isso). Os que continuam recriando
   versões antigas são os HISTÓRICOS, fora da instalação:
   `esquema-atual.sql` (retrato gerado, não se edita à mão),
   `busca-cache.sql`, `midias.sql`, `midias-tmdb.sql`, `nao-lidas.sql`.
   Dois deles também devolvem EXECUTE ao `authenticated` — o
   `busca-cache.sql` à `registrar_total` e o `midias.sql` à
   `vincular_midia` — e reabririam a porta antiga depois do corte (os
   arquivos da ordem não reabrem: leem o marco). Rodar um deles
   em produção depois desta revisão exige rodar de novo o arquivo
   correspondente da seção 1; as provas pegam a regressão num banco de
   teste.

---

## 7. Nenhum dado foi apagado

As migrações desta revisão não têm `truncate`, `delete` em tabela do app,
`drop table` nem `drop column` — o `revisao-de-seguranca.test.js` cobra
isso arquivo por arquivo. O que muda de linha existente: nada no ato da
migração. Depois dela, `midias.total`/`pub` passam a ser recalculados
pelos votos à medida que chegam (até o corte) e pela resposta da fonte
(a partir da Edge Function), e as faxinas apagam só linhas das tabelas
novas de `interno` (contadores com mais de 7 dias, sal de ontem). A
gravação verificada pode acrescentar ids a uma linha (os que a fonte
confirmou, sem trocar nenhum existente) e refazer título, sinopse e capa
de uma linha pela fonte de onde ela veio — nunca apaga linha.

---

## 8. O relatório externo de 15–16/09/2026 — o que confere, e o que NÃO aplicar

Um teste não destrutivo feito pela API pública (anon e uma conta criada
pelo próprio testador). Cruzado item a item com esta revisão:

| # do relatório | achado | confere? | situação |
|---|---|---|---|
| 1 | qualquer conta lista `buscas` inteira (189 linhas) | **sim** — é o S3 desta revisão | fechado pelo `buscas-so-pela-funcao.sql` (seção 1, passo 2) |
| 2 | cadastro com autoconfirmação de e-mail | **sim** — S1 | painel (seção 2.2), com o app já pronto (seção 3.1) |
| 3 | nomes de tabela nas mensagens de erro do PostgREST | sim, e é informativo | comportamento do PostgREST, sem opção para desligar no Supabase; o esquema também está no repositório. Fica |
| 4 | 6 logins errados sem bloqueio | sim, mas 6 é pouco para concluir | o Auth tem limite por IP, e ele é mais alto; revisar em Authentication → Rate Limits (seção 2.4) |
| 5 | `estante_publica` devolve `dono` | sim, e é intencional | é o nome de exibição do cabeçalho da estante pública |

### Onde o relatório erra — e por que as recomendações dele NÃO se aplicam

- **"Histórico de busca de todos os usuários" (seção 5.6) e a correção da
  seção 7.1.** `buscas` não tem dono: é o cache GLOBAL do app (termo →
  obras), sem `user_id`, sem e-mail, sem sessão. O que vazava era a lista
  de termos que a comunidade procura, com data — sério o bastante para
  fechar, e fechado. Mas a correção proposta (acrescentar `user_id`,
  política por dono e, "se inviável, `truncate public.buscas`") faria o
  CONTRÁRIO do que protege a privacidade: passaria a guardar quem procurou
  o quê, quebraria o cache compartilhado (a `busca_em_cache` perderia o
  sentido) e o `truncate` apagaria dado. **Não aplicar.** A correção
  certa é a desta revisão: tirar a leitura direta e deixar só a função
  que responde a um termo exato.
- **"A estante inteira (itens, notas, tags) fica pública para quem tem o
  link" (seção 5.7).** Notas (as anotações privadas, `obras_notas`) NÃO
  saem: a `estante_publica` nunca as devolveu, e a sonda de RLS confere
  isso a cada execução. Saem título, capítulo, status, favorito, nota
  numérica (rating), capa, tags, pasta e tipo. O que saía e não devia era
  a obra ARQUIVADA — corrigido nesta revisão (`definer-privilegio-minimo.sql`).
- **"`ha_bloqueio` é a defesa customizada … pode cobrir login" (seções 4.1
  e 7.3).** A `ha_bloqueio` é o BLOQUEIO ENTRE PESSOAS (o recurso
  "bloquear usuário", `bloqueio.sql`), não um limitador de tentativas.
  O erro "permission denied for function ha_bloqueio" que o anon recebe é
  só a política negando a leitura. Ela não tem relação com login.
- **"Rate limiting na borda (Cloudflare) sobre `/auth/v1/token`".** O Auth
  mora no domínio do Supabase, não atrás do Cloudflare Pages do app; não
  há onde pôr essa regra sem um domínio próprio para o Supabase. O
  caminho é o do próprio Supabase: Rate Limits, senha vazada, política de
  senha e, depois da mudança de código, CAPTCHA.
- **"Habilitar CAPTCHA no signup" (seção 7.2).** Não ligar ainda: o app não
  manda o `captchaToken`, e ligar só no painel derruba cadastro e login
  (seção 2.4).
- **Storage: "listagem de objetos do bucket negada" (seção 5.5).** Diverge
  do SQL do repositório, em que a política "leitura pública" permite
  listar. Ou o teste usou outro endpoint, ou produção difere do
  repositório. O `storage-sem-listagem.sql` é idempotente e mostra o
  estado real no relatório que imprime; e a sonda "anon lista o balde de
  capas" mede isso no CI, contra produção.

### O que o relatório não alcançou

Ele testou 10 tabelas e a `estante_publica`. Ficaram de fora — e foram
achados desta revisão — as RPCs de escrita no catálogo (`registrar_total`,
`vincular_midia`, `registrar_busca`), o defeito de identidade do MAL/TMDB,
o oráculo da `atividade_visivel_para`, o começo do e-mail na
`buscar_por_nick`, a obra arquivada no link público, o contador de visitas
e a contagem de não lidas de quem foi bloqueado.

### Pendente do relatório

- **Apagar a conta de teste** que ele criou (e-mail em `example.invalid`,
  id na seção 7.5 do relatório): Authentication → Users. Enquanto o
  "Confirm email" estiver desligado, ela é uma conta ativa.

---

## 9. O pacote de 23/09/2026 (a Edge Function `catalogo-verificado`) — o que entrou e o que mudou

O pacote propunha a raiz do risco 1 da seção 6 da versão anterior deste
arquivo: o servidor consulta a fonte e grava o que ela disser. A ideia
entrou inteira; o código foi revisado, medido contra esta revisão e
corrigido onde falhava.

**Entrou:** a Edge Function (reescrita no padrão das outras:
`fonte.ts` e `atender.ts` sem `Deno`, `index.ts` como casca), o cliente
novo (`midiasService` chama a função; `buscaCompartilhadaService` não
chama mais `registrar_total`), a gravação só pelo servidor e o corte das
duas portas antigas — como `catalogo-verificado.sql` e
`catalogo-corte.sql`, na convenção do repositório (arquivo plano +
`instalacao/ordem.txt`).

**Não entrou, e por quê:**

- As migrações 1 e 2 do pacote refaziam o que esta revisão já faz
  (limites, total, cache, visitas) com outro desenho. Aplicadas junto,
  uma desfazia a outra — medido nas duas ordens: numa, as provas desta
  revisão falhavam ("permission denied for function vincular_midia");
  na outra, as do pacote ("marcar_busca contou repetição").
- O limitador `estanty_internal.consumir_quota`: ficou um só,
  `interno.consumir_limite`.
- A pasta `supabase/migrations/` com carimbo de data: o histórico de
  produção não corresponde a ela, e `db push` não se aplica aqui.
- `supabase/config.toml`: sem ele o `verify_jwt` já é o padrão, e um
  config parcial mudaria o comportamento do CLI para as outras funções.
- A deduplicação de visita do pacote guardava o par visitante → perfil
  em claro por 3 dias e ignorava o bloqueio; a desta revisão usa hash
  com sal diário. O `registrar_busca` do pacote segurava o primeiro
  apontamento por 7 dias; o desta revisão mescla.

**Corrigido em relação ao pacote (cada item com teste):**

| # | no pacote | agora |
|---|---|---|
| 1 | filme gravava total `1` | a duração em minutos, como o `lerFilme` do app |
| 2 | obra catalogada por uma fonte ficava sem vínculo para sempre quando escolhida por outra (Berserk: linha do AniList, escolha pelo MangaDex) | vincula, e o id confirmado pela fonte entra na linha |
| 3 | MAL e TMDB sem classe; série escolhida como dorama recusada | busca por classe; série/dorama e mangá/livro na mesma família |
| 4 | id de 10 dígitos passava para o `Int!` (32 bits) do AniList | até 9 dígitos, o mesmo formato do banco |
| 5 | `midiasService.js` fora do Prettier (o `format:check` do CI falhava) | formatado |
| 6 | livro e série vinda do AniList nunca vinculavam | o AniList responde pelos tipos que o app busca nele |
| 7 | total "maior ganha": um total envenenado antes ficava para sempre | o da fonte, na linha identificada pelo id consultado |
| 8 | cota estourada ou fonte fora do ar = obra sem vínculo, mesmo já catalogada | a obra catalogada vincula do mesmo jeito; conferida nas últimas 24 h, nem gasta cota |
| 9 | cota de 20 consultas/h e 5 obras novas/h | 60/h e 300/dia de consulta; obras novas no teto de sempre (60/h) |
| 10 | rodar a matriz de privilégios depois do corte reabria as duas portas | classe `ate_o_corte` + marco `catalogo_so_servidor`; provado rodando de novo na instalação limpa |
| 11 | título e capa envenenados antes não eram refeitos | refeitos pela resposta da fonte de onde a linha veio |
| 12 | a função não estava no botão de publicar | `publicar-funcoes.yml` |
| 13 | testes da função em `node:test`, fora do `npm test` e do CI | Vitest (entram na suíte) e `deno check` nas fontes |
| 14 | MangaDex: título principal no idioma original ("Oemo Jisangjuui") | o inglês, procurado também nos alternativos ("Lookism"), como o app |
