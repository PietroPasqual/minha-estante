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

O app publicado e o novo funcionam com o banco antigo **e** com o novo:
nenhuma assinatura de função muda, nenhum tipo de retorno muda, e o app
nunca leu `buscas` direto. A ordem entre "publicar o app" e "rodar o SQL"
é livre.

No **SQL Editor** do painel, um arquivo por vez, conferindo o relatório
que cada um imprime no fim (o "Esperado" está escrito no próprio arquivo):

| # | arquivo | o que faz | relatório esperado |
|---|---|---|---|
| 1 | `supabase/limites-de-uso.sql` | schema `interno` + `interno.consumir_limite` | `anon_usa_schema false`, `logado_executa false` |
| 2 | `supabase/buscas-so-pela-funcao.sql` | tira o SELECT direto de `buscas` | `politicas 0`, `logado_le false`, `cache_le true`, `termos_guardados` igual ao de antes |
| 3 | `supabase/catalogo-com-fronteira.sql` | catálogo e cache com fronteira | `indices_por_classe 2`, `anon_executa 0`, `logado_executa 5`, `telemetria_legivel false` |
| 4 | `supabase/metricas-com-limite.sql` | visitas deduplicadas e com teto | `anon_visita false`, `anon_share true` |
| 5 | `supabase/nao-lidas-sem-bloqueado.sql` | "não lidas" não conta quem foi bloqueado | `costurada true`, `anon_executa false` |
| 6 | `supabase/definer-privilegio-minimo.sql` | a matriz de grants + `search_path` | nenhuma linha `nao_classificada`; `anon_executa` só nas 6 "visitante" |
| 7 | `supabase/storage-sem-listagem.sql` | leitura pela API só da própria pasta | `leituras_sem_pasta 0` nos três baldes |
| 8 | `supabase/unaccent-fora-do-public.sql` | move a extensão se nada depender dela | `schema_atual = extensions` (ou aviso dizendo o que depende) |

Depois do passo 3, rode (só leitura) a consulta "as linhas que o defeito
do MAL/TMDB pode ter juntado", que está no fim do
`catalogo-com-fronteira.sql`. Ela lista as linhas do catálogo em que
pessoas guardaram obras de classes diferentes (anime e mangá, filme e
série). **Nenhuma é separada automaticamente**: decidir qual obra cada
pessoa quis exige a fonte.

**Se o passo 6 listar alguma função `nao_classificada`:** é uma função
`security definer` que existe em produção e não no repositório. Não é
erro do arquivo; é uma pergunta aberta — classifique-a na matriz do
`definer-privilegio-minimo.sql` e rode de novo.

**A sonda de RLS do CI** (`supabase/sondar-rls.mjs`, job "Sonda de RLS")
ganhou três sondas desta revisão: "B lista os termos do cache", "B lê a
telemetria de busca do catálogo" e "anon lista o balde de capas". Elas
ficam **vermelhas até os passos 2, 3 e 7 rodarem em produção**, e é o
certo: são portas que continuam abertas lá até lá.

A sonda foi rodada de ponta a ponta com PostgREST 12.2.3 de verdade
(`supabase/sonda-local/`): banco montado pela `ordem.txt` = **48 sondas,
0 portas abertas**; o mesmo banco sem os arquivos desta revisão = **9
portas abertas** acusadas. A de Storage só mede contra o Supabase real
(o gateway local não encaminha `/storage`).

### Desfazer

Cada arquivo termina com a seção "para desfazer", com os comandos
exatos. Resumo:

| arquivo | desfazer |
|---|---|
| `limites-de-uso.sql` | só depois dos outros: `drop function interno.consumir_limite(...)`; `drop table interno.limites` |
| `buscas-so-pela-funcao.sql` | `grant select on public.buscas to authenticated` + recriar a política (não recomendado) |
| `catalogo-com-fronteira.sql` | rodar de novo as funções de `midias-tmdb.sql` e `busca-cache.sql`; recriar os índices antigos; `grant select on public.midias to authenticated` |
| `metricas-com-limite.sql` | colar as duas `registrar_visita*` do `esquema-atual.sql` |
| `nao-lidas-sem-bloqueado.sql` | rodar de novo a `nao_lidas` do `nao-lidas.sql` |
| `definer-privilegio-minimo.sql` | corpos antigos no `bloqueio.sql` de antes da revisão (`git show d93c11e:supabase/bloqueio.sql`) e no `esquema-atual.sql`; `alter function ... set search_path = 'public'` |
| `storage-sem-listagem.sql` | recriar as três políticas "leitura pública" |
| `unaccent-fora-do-public.sql` | `alter extension unaccent set schema public` |

Nenhum "desfazer" apaga dado do app. Os únicos `drop table` possíveis
são das tabelas novas em `interno` (contadores, votos, registro).

---

## 2. AÇÃO MANUAL NECESSÁRIA — painel do Supabase

Os caminhos são os do painel atual (Dashboard → projeto). Se um nome
tiver mudado, a documentação do Supabase é a referência.

### 2.1 SMTP próprio — ANTES de ligar a confirmação de e-mail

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

**Authentication → Attack Protection → "Prevent use of leaked passwords" = ON**
(segundo a documentação do Supabase, é recurso dos planos pagos. Se a
opção não aparecer, o plano não a inclui.) O app já traduz a recusa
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
  certo. `service_role` não é tocado.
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
- Testes: `instalacao/provas-seguranca.sql` (8 blocos, testado por
  mutação: cada correção revertida faz uma prova falhar),
  `revisao-de-seguranca.test.js` (matriz × RPCs do app, sem banco),
  `email-nao-confirmado.test.jsx`, `authService.test.js`, e casos novos
  em `buscaCache`, `capitulosService`, `importService` e `erroAuth`.

---

## 4. Matriz das funções `security definer`

Classes: **A** precisa ser definer · **B** poderia ser invoker · **C**
definer, mas não exposta · **D** endpoint público intencional · **E**
interna.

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
| `registrar_total(...)` | logado | A | midias, votos | votos, midias.total/pub | **sim** | 60/h | votos |
| `marcar_busca(uuid)` | logado | A | — | midias.vezes_buscada | **sim** | 60/h | limite |
| `vincular_midia(...)` | logado | A | midias | midias, catalogo_log | sim | 300/h; 60 criações/h | fronteira |
| `registrar_visita(uuid)` | logado | A | perfis, bloqueios | visitas, visitas_vistas | **sim** | 120/h + 1/dia/par | dedupe |
| `perfis_escolhas_sao_suas()` | gatilho | C | obras, colecoes | — | — | — | sem EXECUTE para a API |
| `recalcular_em_alta()` | pg_cron | E | atividades, obras, midias | em_alta | — | — | sem EXECUTE para a API |
| `carimbar_updated_at()` (invoker) | gatilho | E | — | — | — | — | `search_path=''`; sem EXECUTE |
| `contagens_do_feed`, `resumo_dos_amigos`, `ultima_obra_de_cada` (invoker) | logado | B (já são) | via RLS | — | RLS | — | perderam o `anon` |
| `interno.*` (5 funções) | só as de cima | E | — | interno.* | — | — | schema sem USAGE para a API |

---

## 5. Security Advisor — antes e depois

O Advisor não foi executado por esta revisão (sem acesso ao painel). O
"antes" vem do que foi relatado e do que a instalação local reproduz; o
"depois" é o que se espera — **confira no painel depois dos passos da
seção 1**.

| aviso | antes | depois | intencional? | risco residual e por que fica |
|---|---|---|---|---|
| Leaked Password Protection Disabled | sim | **até o passo 2.3** | não | configuração de painel |
| Extension in Public (`unaccent`) | sim | resolvido pelo passo 7 (ou aviso dizendo o que depende) | — | nenhum código usa a extensão |
| Public bucket allows listing (3 baldes) | sim | resolvido | — | — |
| Function Search Path Mutable | possível no `carimbar_updated_at` numa instalação nova | nenhum | — | — |
| RLS enabled, no policy (INFO) | `em_alta`, os dois `_backup` | + `buscas` | **sim** | tabelas lidas só por função definer; backups sem acesso de cliente |
| Security definer executável por `anon` | as públicas | 6: estante_publica, colecao_publica, resumo_publico, aparencia_publica, registrar_visita_share, nick_disponivel | **sim** | link público e cadastro; o uuid do link é a credencial |
| Security definer executável por `authenticated` | dezenas | 31: as 25 só de quem tem conta (classes A/B da seção 4) + as 6 públicas | **sim** | são a API do app; cada uma valida `auth.uid()`, é portão de política, ou é pública por link |
| RLS policy always true | `erros` (INSERT para qualquer um) | igual | **sim** | registro de erro antes do login; tem teto de tamanho e retenção de 90 dias |

Os dois `_backup` (`leituras_invalidas_backup`,
`obras_capitulo_invalido_backup`) **não são vazamento**: RLS ligada e
nenhuma política = nenhum cliente lê. Higiene sugerida, sem pressa:
decidir a retenção e então `alter table ... set schema archive` (schema
sem USAGE para a API) ou apagar — **nunca automaticamente**.

---

## 6. Riscos residuais

1. **Catálogo com duas contas.** A fronteira do banco segura UMA conta.
   Duas contas combinadas (com e-mail confirmado) ainda conseguem votar
   um total e criar uma linha falsa com título correto. Mitigações: e-mail
   confirmado, limites, registro de origem (`interno.catalogo_log`) para
   desfazer. **A solução de raiz é server-side**: uma Edge Function
   `catalogar` que recebe `{fonte, id}`, consulta a fonte oficial
   (AniList por id, MangaDex `/manga/{id}`, TMDB com a chave que já mora
   no servidor) e grava o que ELA disser, com `service_role` só dentro da
   função. Não foi feita agora porque o total de obra em lançamento sai
   de um cruzamento de quatro fontes no `capitulosService`, e refazê-lo
   no servidor sem poder testar contra as APIs reais trocaria um risco
   de integridade por um de regressão na busca de capítulos.
2. **Conteúdo "primeiro que escreve ganha".** Título e sinopse de obra
   ainda não catalogada vêm do navegador de quem catalogou primeiro. A
   capa agora só vem de host conhecido. Mesma solução de raiz do item 1.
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
   `busca-cache.sql`, `midias-tmdb.sql`, `nao-lidas.sql`. Rodar um deles
   em produção depois desta revisão exige rodar de novo o arquivo
   correspondente da seção 1; as provas pegam a regressão num banco de
   teste.

---

## 7. Nenhum dado foi apagado

As migrações desta revisão não têm `truncate`, `delete` em tabela do app,
`drop table` nem `drop column` — o `revisao-de-seguranca.test.js` cobra
isso arquivo por arquivo. O que muda de linha existente: nada no ato da
migração. Depois dela, `midias.total`/`pub` passam a ser recalculados
pelos votos à medida que chegam, e as faxinas apagam só linhas das
tabelas novas de `interno` (contadores com mais de 7 dias, sal de
ontem).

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
