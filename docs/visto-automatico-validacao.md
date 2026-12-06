# "Visto automático" de episódio: validação e arquitetura

Documento de **validação**. Nada foi implementado, e nenhum arquivo do projeto
foi alterado além deste. Ele junta o que foi conferido (na documentação do
Trakt, em outros apps e no código do `minha-estante`), o desenho proposto e o
que ainda não foi validado.

Data da validação: 06/12/2026.

---

## 1. Como o Trakt registra um episódio como visto

O Trakt **não detecta nada sozinho**. Quem detecta é o app cliente (Plex, Kodi,
Emby, Infuse, extensões de navegador), que avisa o Trakt pela API de *scrobble*.

### 1.1 Confirmado na fonte oficial

Fonte: repositório `trakt/trakt-api`, guias do portal do desenvolvedor e
contratos da API (de onde a documentação é gerada).

| Ponto | O que está escrito |
|---|---|
| Endpoints | `POST /scrobble/start`, `/scrobble/pause`, `/scrobble/stop`. Todos exigem OAuth. |
| `start` | "Usar quando o vídeo começa ou volta de uma pausa. Remove qualquer progresso salvo." O status "assistindo" **expira sozinho** quando o tempo restante acaba, e não é preciso chamar de novo enquanto continua no mesmo item. |
| `pause` | Manda o item e o `progress` atual; o servidor guarda o estado. |
| `stop` acima de 80% | O vídeo é registrado como visto (`action` = `scrobble`) e a resposta traz um `id` único de histórico. |
| `stop` de 1% a 79% | Tratado como **pausa**; a posição fica em `/sync/playback` para retomar. |
| `stop` abaixo de 1% | Responde `422` e o scrobble é ignorado. |
| Duplicata | Se o mesmo item acabou de ser registrado, responde `409`. O texto diz que a resposta traz `watched_at` e `expires_at` (quando dá para registrar de novo). |
| Corpo, filme | `movie: { title, year, ids }` e `progress` (número decimal). |
| Corpo, episódio | `episode: { ids }` e `progress`. **Só IDs**, sem título nem ano. |
| Resposta, episódio | `id`, `progress`, `action`, `episode`, `show`. |
| `/checkin` | Manual. Aceita `sharing` e `message`. Seu `409` traz só `expires_at`. Ao acabar a duração, o item passa de "assistindo" para "visto". |
| `/checkin` de série | Três formas: `episode.ids`; `show` + `episode.number_abs`; `show` + `episode.season` e `episode.number`. |
| `POST /sync/history` | Envia `watched_at` em UTC para marcar itens como vistos no passado. Resposta: `added`, `updated`, `not_found`. **Não verifica duplicata** de item + `watched_at`. O teste do contrato aceita `released`, `unknown`, `now` ou um ISO completo (`2021-01-01T00:00:00Z`); rejeita data sem hora e texto livre. |
| `GET /sync/playback` | Itens em progresso: `id`, `progress` (0 a 100), `paused_at`; episódios trazem `show`. |
| Limites | `POST`/`PUT`/`DELETE` autenticado: **1 chamada por segundo**. `GET`: 500 a cada 5 minutos. Respeitar `Retry-After` quando presente. |
| Cabeçalhos | `Content-Type: application/json`, `User-Agent` (sugerido `App/1.0.0`), `trakt-api-key` (client_id), `trakt-api-version: 2`, `Authorization: Bearer <token>`. |

### 1.2 Divergências e lacunas na própria documentação

- O texto do `stop` diz que a ação devolvida é `scrobble` ou `pause`, mas o enum
  do código lista `start`, `pause` e `stop`. A doc e o contrato divergem.
- A doc fala em `item`; os schemas usam as chaves `movie` e `episode`. Vale o
  código.
- **Em exatamente 80%** o comportamento não está definido ("acima de 80%" e "de
  1% a 79%"). Tratar 80% como pausa.
- A fórmula exata da expiração do `start` não aparece.
- O `409` do scrobble só está descrito em texto, sem schema no contrato.
  `Retry-After` não aparece nos contratos, só na regra geral de limite.
- Não existem testes de scrobble na pasta de contratos.
- Não foram lidos: `_internal/request/historyItemsRequestSchema.ts` (corpo
  completo do `POST /sync/history`) e os schemas de remoção do histórico.

### 1.3 Pontos fracos do desenho do Trakt (inferidos)

- **O cliente decide o "visto".** Cada player calcula o `progress` do seu jeito
  e envia o `stop`. Por isso o autoplay sem `stop` e a duração errada geram falhas.
- **Não há ID de sessão.** A deduplicação depende só do `409` por tempo.
- **`start` apaga o progresso salvo.** Um `start` acidental destrói a posição de
  retomada.

---

## 2. Outros apps (comparação)

Fontes de terceiros e fóruns; os números são indicativos.

| App | Como detecta | Regra de "visto" |
|---|---|---|
| Simkl | Mesma API de scrobble | `stop` com `progress` de 80 ou mais marca como visto; abaixo disso guarda a posição. Só o `stop` dispara a marcação. |
| Simkl no Kodi/Jellyfin | Plugin do player | Limite configurável; padrão citado: 70%, com recomendação de 80 a 90%. |
| Plex (nativo) | O servidor | Padrão de 90%, ajustável (*Video played threshold*). Passar do marcador de créditos também conta; o percentual vale quando não há marcador. |
| Jellyfin | O servidor | Percentual numérico não documentado nos resultados. |
| Universal Trakt Scrobbler | Extensão de navegador; lê título e episódio do HTML do player (a Netflix não tem API pública) | Limite não confirmado. |
| MAL-Sync, Taiga (anime) | Extensão e detecção da janela do player | Atraso e limite não confirmados. |

### 2.1 Problemas recorrentes relatados no scrobble do Trakt

- **Duplicatas:** Stremio manda um scrobble novo a cada abertura/retomada;
  Emby tem vários relatos de duas reproduções para um arquivo.
- **Rewatch:** em alguns plugins, o rewatch apaga o histórico anterior; em
  outros, soma uma nova reprodução. Marcar como não visto para rever também
  apagou todo o histórico do item.
- **Autoplay:** o `stop` do episódio anterior às vezes não é enviado, e o
  episódio nunca vira visto.
- **Horários:** início e fim gravados com o mesmo horário (o final).
- **Marcação indevida:** episódio marcado como visto no histórico com o
  scrobbler desligado (Infuse).

### 2.2 Melhorias que os outros já mostram

1. Limite configurável (Plex; Simkl no Kodi).
2. Marcador de créditos antes do percentual (Plex).
3. Tratar o `409 Already Exists` e usar prévia para arquivos que começam depois
   dos 80% (changelog do `trakt-scrobbler`).
4. Um scrobble por sessão de reprodução, e não um por abertura.
5. Fechar a sessão ao trocar de episódio (autoplay).
6. Rewatch como nova reprodução, sem apagar o histórico.

---

## 3. O que o código do `minha-estante` já tem

### 3.1 Dados (lido em `supabase/esquema-atual.sql`)

- `obras`: `chapter` (numérico), `status`, `serie`, `temporada`, `releituras` e
  `finalizacoes` (listas de datas em `jsonb`, com teto de 100), `midia_id`.
  **Cada temporada é uma obra**, agrupada por `serie`.
- `leituras`: `id`, `user_id`, `obra_id`, `delta`, `created_at`. Uma linha por
  capítulo marcado. Políticas só de `select` e `insert`
  (`auth.uid() = user_id`); não há `update` nem `delete`. A restrição
  `delta > 0 and delta <= 999999` existe. **Não há teto de linhas.** A política
  não limita o `created_at` enviado pelo cliente. FK com `on delete cascade`
  para `obras` e `auth.users`.

### 3.2 Peças reaproveitáveis

| Peça | Web (`app-react/src`) | Mobile (`app-mobile/src`) |
|---|---|---|
| Fila offline | `lib/fila.js`, em localStorage, uma gaveta por conta (`sync:fila:<dono>`); recusa enfileirar sem conta | `sync/fila.ts`, em SQLite, tabela `fila` com `user_id`; até 7 tentativas, espera de 30 s a 30 min |
| Tipos de operação | `insert`, `update`, `delete`, `leitura`, `atividade` | os mesmos (`nucleo/fila-regras.ts`) |
| Idempotência | `leitura` com o mesmo `opId` é fundida; a chave primária no servidor impede duplicata | o `opId` vira a chave primária; `ehDuplicata` trata `23505` |
| Despacho | `filaEnviar` e `filaExecutar` | `sync/enviar.ts`, com `decidirDespacho`: `leitura` é adiada se o id da obra for temporário (`tmp_`) |
| Registro do avanço | `mudarCap` e `definirCap` no `store/estanteSlice.js` | bloco de `update` do `chapter` + `leitura` em `recursos/estante/repositorio.ts` |
| Histórico, meta, streak | `registrarNoHistorico` (ignora `delta <= 0`), `mexerNaMeta` | `leituras.registrar` local, com o mesmo `opId` |
| Fim e releitura | `lib/releitura.js` | `nucleo/releitura.ts` (porte conferido por vetores, ex.: `vetores/releitura.json`) |
| Sessão de leitura | `lib/sessaoLeitura.js` (localStorage; descarta com mais de 7 dias, pergunta com mais de 24 h) | `nucleo/sessaoLeitura.ts` (máquina pura) e `recursos/sessao/` (SQLite, tabela `sessao_leitura`) |
| Eco do realtime | `lib/capitulo-em-voo.js` ignora o `chapter` que volta do servidor por até 15 s | **não há realtime no mobile** |

### 3.3 Regras de domínio já existentes (cabeçalho de `nucleo/releitura.ts`)

`chegouAoFim` (bater no último capítulo finaliza a obra), `limitarAoTotal` (o
`+` não passa do total e nunca rebaixa), `capTravado`, `statusTravado`,
`carimbarFim`, `completarProgresso`, `reler`.

---

## 4. Pontos validados no código

| # | Ponto | Veredito |
|---|---|---|
| 1 | Tipos de operação da fila web | Confirmado: os mesmos do mobile. |
| 2 | Idempotência da `leitura` | Confirmado nos dois lados (`opId`). |
| 3 | Duas abas na sessão de leitura | **Sem proteção.** `sessaoLeitura.js` só usa localStorage; não há `storage`, `BroadcastChannel` nem `navigator.locks` em arquivo de produção do `app-react`. |
| 4 | Teto de linhas em `leituras` | **Não existe.** O teto de 100 é só das listas em `jsonb`. |
| 5 | Política de `leituras` | Só `select` e `insert`; não limita `created_at`. |
| 6 | Fonte de progresso de vídeo | **Não existe no app.** O único `<video>` está em `lib/janelinha.js` e captura um canvas do cronômetro. |
| 7 | Realtime no mobile | Não há. O eco do `chapter` é um problema só da web. |

---

## 5. Arquitetura proposta (sem depender do Trakt)

### 5.1 Princípio

O "visto automático" é **um novo gatilho sobre o fluxo que já existe**, e não um
sistema paralelo. Ele chama o mesmo caminho do botão `+`, e herda meta, streak,
finalização automática, fila offline e dedup.

Idempotência natural: marcar o episódio N quando `chapter` já é N ou maior gera
`delta <= 0`, e `registrarNoHistorico` ignora. `limitarAoTotal` nunca rebaixa.

### 5.2 Fluxo

```
Fonte de progresso (ver 5.4)
  └─ eventos: iniciou, batida(posição), pausou, parou, trocou
        │
        ▼
Máquina pura  sessaoAssistir  (web: lib/, mobile: nucleo/, com vetores)
  ├─ regra do "visto": progresso acima do limite configurável (padrão 80%)
  │    ou passou do marcador de créditos, o que vier primeiro
  ├─ abaixo de 1%: ignora
  ├─ iniciou de outro episódio fecha o anterior (cobre o autoplay sem stop)
  └─ devolve passos puros; um "marcar episódio N" por sessão, no máximo
        │
        ▼
Persistência local da sessão
  ├─ web: localStorage (padrão de estante:sessao-leitura:v1, com validação)
  └─ mobile: SQLite, tabela sessao_assistir (padrão de sessao_leitura)
        │
        ▼
Fluxo atual de capítulo (sem regra nova de gravação)
  ├─ web: definirCap/mudarCap  (+ anotarCapEmVoo, agendarSalvarCap, meta)
  ├─ mobile: update do chapter + operação "leitura" com opId
  └─ regras de releitura.js/.ts: chegouAoFim, limitarAoTotal, capTravado...
        │
        ▼
Supabase: obras.chapter e leituras (insert, com opId como chave primária)
```

### 5.3 Defesas contra "visto" falso

- Posição que pula (arrastar a barra até o fim) só conta com tempo real mínimo
  assistido.
- Posição maior que a duração é descartada.
- Sessão com mais de 24 h pergunta antes de retomar; mais de 7 dias é descartada
  (mesmo padrão do `sessaoLeitura`).

### 5.4 Fonte de progresso: o ponto decisivo

O app é uma estante, não um player. "Automático" precisa de uma fonte:

| Fonte | Onde | Esforço | Observação |
|---|---|---|---|
| Cronômetro por duração do episódio | web e mobile | baixo | Reaproveita `sessaoLeitura` e as notificações. Prova que o tempo passou, não que foi assistido. |
| Endpoint próprio de scrobble (Edge Function) | qualquer cliente | médio | `start`/`pause`/`stop` no seu Supabase, traduzidos para o fluxo atual. Porta de entrada para qualquer integração futura. |
| Webhooks de Plex/Jellyfin/Kodi para esse endpoint | quem usa esses servidores | médio | **Não validado**: como cada um envia o evento e se exige plano pago. |
| Extensão de navegador própria | só web | alto | Projeto à parte; depende do HTML de cada site. |
| Player embutido | web e mobile | alto | Só para o que o próprio app toca. |
| Marcação com um clique | web e mobile | zero | Já existe. |

### 5.5 Tabela `episodios_vistos` (opcional)

Não é necessária para o gatilho funcionar. Passa a fazer sentido para guardar
**qual** episódio foi visto e **quando**, tratar episódios fora de ordem e ter
histórico por episódio (estatística, rewatch).

Se entrar: `episodios_vistos(id, user_id, obra_id, episodio, assistido_em,
origem)`, só `insert` (mesma política de `leituras`), com o `opId` como chave
primária. Não precisa de coluna de temporada, porque `obras` já tem `serie` e
`temporada`. Se `leituras` ganhar teto de linhas no futuro, esta tabela precisa
do mesmo.

### 5.6 Decisão registrada: o `chapter` não vira "derivado por trigger"

Um trigger passaria por cima de `chegouAoFim`, `capTravado` e `statusTravado`,
que hoje vivem no cliente com vetores de teste. O `chapter` continua sendo
gravado pelo fluxo atual.

### 5.7 Trakt

Fica **fora** do escopo. Se um dia for desejado, entra como adaptador de saída
sobre o endpoint próprio, usando `POST /sync/history` com `watched_at` em ISO
completo, fila a 1 POST por segundo e tratamento de `409`/`429`. Hoje depende de
chave de API; o README do projeto diz que o Trakt passou a exigir assinatura
VIP para chave de API em 30/07/2026 (não confirmado na documentação do Trakt).

---

## 6. Web e mobile: diferenças

### 6.1 Web

- Sem player embutido, a web fica com marcação manual ou cronômetro.
- Persistência da sessão em localStorage, com o mesmo cuidado de
  `validarSessaoLeitura` (o armazenamento é editável à mão).
- Fila: `filaAdd` com `idOperacao()`; herda a gaveta por conta.
- **Aba dona:** a sessão não tem proteção contra duas abas. Duas abas mandariam
  duas marcações do mesmo episódio; o `opId` protege o banco, mas `delta` e meta
  seriam somados na tela de cada aba. Precisa de aba dona (por exemplo
  `navigator.locks`).
- **Eco do realtime:** o "visto" automático escreve `chapter` sem clique;
  precisa chamar `anotarCapEmVoo`, senão o aviso do servidor devolve o número
  antigo.
- Aba em segundo plano atrasa timers: a posição deve vir de instantes
  absolutos, como o `sessaoLeitura` já faz.

### 6.2 Mobile

- Sem player embutido, a fonte é marcação manual ou cronômetro por duração.
- Persistência em SQLite, tabela `sessao_assistir`, nos moldes de
  `sessao_leitura` (uma linha por conta, JSON validado na volta).
- Se o "visto" reaproveitar a operação `leitura` existente, a fila não muda.
  Um tipo novo exigiria mexer em `fila-regras.ts`, `enviar.ts` e nos testes de
  consolidação.
- O cronômetro sobrevive à morte do app porque guarda instantes absolutos; a
  sessão de assistir precisa do mesmo.
- O `planoDeAvisos` já agenda avisos de fim de leitura; dá para ter um "marcar
  episódio como visto?" ao fim da duração, mais seguro onde não há posição real.
- Não há realtime no mobile, então não há eco do `chapter`.
- Toda regra nova nasce na web e ganha vetor para o porte do mobile.

---

## 7. Riscos

1. **Duas abas (web):** soma duplicada de `delta` e meta na tela.
2. **Eco do realtime (web):** o `chapter` volta ao valor antigo se o voo não for
   registrado.
3. **`created_at` vindo do cliente:** uma sessão que volta tarde carimba o
   instante original (desejado para offline), mas o carimbo é forjável. Para o
   histórico privado o risco é baixo.
4. **Regra nos dois lados:** o mobile é porte conferido por vetor; regra sem
   vetor diverge.
5. **Episódio fora de ordem:** se `chapter` está em 3 e o usuário vê o 7, o
   `delta` seria 4, o que inflaria streak e meta. Precisa de decisão (seção 8).
6. **Esperas da fila:** `leitura` depende de escritas anteriores da mesma obra
   (web: `dependeDe`) e é adiada com id temporário (mobile). A marcação
   automática herda isso, o que é bom, mas precisa de teste.

---

## 8. Decisões pendentes

1. **Fonte do "automático":** cronômetro por duração, endpoint próprio,
   webhooks de servidor de mídia, extensão ou só clique?
2. **Episódio fora de ordem:**
   - (a) avançar o `chapter` até N e registrar `delta = 1`;
   - (b) avançar até N e registrar `delta = N - antes` (como digitar o capítulo);
   - (c) não mexer no `chapter` e só guardar o episódio visto (exige a tabela).
3. **Guardar cada episódio?** Se sim, entra `episodios_vistos`.
4. **Limite do "visto":** padrão de 80%, configurável? Por usuário ou por obra?

---

## 9. O que ainda não foi validado

- Webhooks de Plex, Jellyfin e Kodi (formato, condições, plano pago).
- Autenticação do endpoint próprio: o player externo não tem a sessão do
  usuário. Existe um `porteiro` em `supabase/functions/_compartilhado/` usado
  por `buscar-trakt` e `avisar-capitulos`, mas não foi lido.
- Se o mobile consegue observar a mídia que toca no aparelho.
- Como a fila web se protege com duas abas (existe `fila-duas-abas.test.js`;
  não foi lido).
- Linha de base dos testes (a suíte não foi executada).
- ADRs de leitura e finalização.
- Do lado do Trakt: o limite exato (80%), `Retry-After` do `409`, e o corpo
  completo do `POST /sync/history`.

---

## 10. Plano sugerido (depois das decisões)

1. Rodar a suíte para ter a linha de base.
2. Núcleo puro `sessaoAssistir` na web, com testes e vetores.
3. Porte para o mobile, consumindo os mesmos vetores.
4. Persistência da sessão (localStorage na web, SQLite no mobile).
5. Ligar ao fluxo atual de capítulo (`definirCap` na web; `update` + `leitura`
   no mobile), incluindo `anotarCapEmVoo` e a aba dona na web.
6. Endpoint próprio de scrobble, se escolhido na decisão 1.
7. Tabela `episodios_vistos`, se escolhida na decisão 3.

---

## 11. Fontes

Documentação oficial do Trakt (repositório `trakt/trakt-api`):

- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/about-scrobble.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/about-checkin.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/rate-limiting.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/required-headers.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/status-codes.md
- https://github.com/trakt/trakt-api/tree/master/projects/api/src/contracts
- https://github.com/trakt/trakt-api/blob/master/projects/api/src/contracts/scrobble/schema/request/episodeScrobbleRequestSchema.ts
- https://github.com/trakt/trakt-api/blob/master/projects/api/src/contracts/sync/HistoryRequest.test.ts

Terceiros e fóruns:

- Simkl, guia de scrobble: https://api.simkl.org/guides/scrobble
- Simkl no Kodi: https://simkl.com/apps/kodi/
- Simkl no Jellyfin: https://simkl.com/apps/jellyfin/
- Plex, limite de "visto" configurável: https://forums.plex.tv/t/user-configurable-watched-percentage/799404
- trakt.py, interface de scrobble: https://traktpy.readthedocs.io/en/stable/sourcecode/trakt/trakt.interfaces.scrobble.html
- Universal Trakt Scrobbler: https://www.github.com/trakt-tools/universal-trakt-scrobbler
- traktflix: https://github.com/pikax/traktflix
- MAL-Sync: https://github.com/MALSync/MALSync
- Stremio, duplicatas no Trakt: https://forums.trakt.tv/t/stremio-creating-duplicate-trakt-history-entries-for-the-same-movie-episode/106814
- Emby, autoplay não marca como visto: https://emby.media/community/topic/61238-trakt-not-marking-as-watched-when-auto-playing-next-episode
- Emby, histórico removido em rewatch: https://emby.media/community/topic/75751-trakt-history-being-removed-multiple-plays
- Infuse, marcado como visto com o scrobbler desligado: https://community.firecore.com/t/bug-show-marked-as-watched-is-added-to-trakt-history-while-scrobbler-off/32526.md
- Changelog do trakt-scrobbler: https://data.safetycli.com/packages/pypi/trakt-scrobbler/changelog?page=4

Código do projeto consultado: `supabase/esquema-atual.sql`,
`supabase/politicas-atuais.sql`, `supabase/integridade.sql`,
`app-react/src/lib/fila.js`, `app-react/src/lib/sessaoLeitura.js`,
`app-react/src/lib/capitulo-em-voo.js`, `app-react/src/lib/janelinha.js`,
`app-react/src/services/statsService.js`, `app-react/src/store/estanteSlice.js`,
`app-mobile/src/nucleo/fila-regras.ts`, `app-mobile/src/nucleo/releitura.ts`,
`app-mobile/src/nucleo/sessaoLeitura.ts`, `app-mobile/src/sync/fila.ts`,
`app-mobile/src/sync/enviar.ts`, `app-mobile/src/recursos/estante/repositorio.ts`,
`app-mobile/src/recursos/sessao/`.
