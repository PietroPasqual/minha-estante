# "Visto automático" de episódio: validação ampliada, arquitetura e guia de implementação

Documento de **validação técnica e especificação**. Reúne a pesquisa validada sobre Trakt, servidores de mídia (Plex, Tautulli, Jellyfin, Emby, Kodi), Stremio (*Tracking Addons*), trackers open-source modernos (Yamtrack, Scrob, Sofa, CrossWatch), mapeamento de IDs de anime, APIs web/mobile (Web Locks API, Expo Notifications, Android/iOS) e limites reais de Supabase Edge Functions, cruzados com o código atual do `minha-estante`.

Data da validação e revisão: 06/12/2026.

**Revisão de conferência:** esta versão corrige três erros encontrados ao cruzar o texto com o código (formato do `opId`, janela de deduplicação e retomada do mesmo episódio), troca os links embrulhados em busca do Google pelas URLs diretas e marca como *não reconferido* o que não foi verificado contra a fonte primária (ver a nota depois da matriz da seção 4).

## 1. Como o Trakt registra um episódio como visto

O Trakt **não detecta nada sozinho**. Quem detecta é o app cliente (Plex, Kodi, Emby, Infuse, extensões de navegador), que avisa o Trakt pela API de *scrobble*.

### 1.1 Confirmado na fonte oficial

Fontes: repositório `trakt/trakt-api`, portal oficial `developer.trakt.tv`, documentação `trakt.docs.apiary.io` e contratos da API.

| Ponto | O que está confirmado |
|---|---|
| Endpoints de scrobble | `POST /scrobble/start`, `/scrobble/pause`, `/scrobble/stop`. Todos exigem OAuth. |
| `start` | Usar quando o vídeo começa ou volta de uma pausa. Remove qualquer progresso salvo. O status "assistindo" **expira sozinho** ao fim do tempo restante. |
| `pause` | Envia o item e o `progress` atual; o servidor guarda o estado para retomada. |
| `stop` acima de 80% | O vídeo é registrado como visto (`action` = `scrobble`) e a resposta traz um `id` único de histórico (inteiro de 64 bits). |
| `stop` de 1% a 79% | Tratado como **pausa**; a posição fica em `/sync/playback` para retomar. |
| `stop` abaixo de 1% | Responde `422` e o scrobble é ignorado. |
| Duplicata (`409`) | Se o mesmo item acabou de ser registrado, responde `409` com corpo JSON contendo `watched_at` e `expires_at` (quando pode registrar de novo). O `Retry-After` **não aparece** nos contratos do `409` (só na regra geral de limite, do `429`); tratar `expires_at` como a espera. |
| Corpo, filme | `movie: { title, year, ids }` e `progress` (número decimal). |
| Corpo, episódio | `episode: { ids }` e `progress`. **Só IDs**, sem título nem ano. |
| Resposta, episódio | `id`, `progress`, `action`, `episode`, `show`. |
| `/checkin` | Manual. Aceita `sharing` e `message`. Seu `409` traz só `expires_at`. Ao acabar a duração, o item passa de "assistindo" para "visto". |
| `/checkin` de série | Três formas: `episode.ids`; `show` + `episode.number_abs`; `show` + `episode.season` e `episode.number`. |
| `POST /sync/history` | Aceita arrays de `movies`, `shows` (inteiro ou com `seasons`/`episodes` aninhados), `seasons` e `episodes`, com `watched_at` em UTC (`released`, `unknown`, `now` ou ISO completo `2021-01-01T00:00:00Z`). Resposta: `added`, `updated`, `not_found`. **Não deduplica** item + `watched_at`. |
| `POST /sync/history/remove` | Remove itens do histórico aceitando `movies`, `shows`, `seasons`, `episodes` ou `ids` específicos de eventos de histórico (inteiros de 64 bits) para apagar apenas uma reprodução sem destruir rewatches. |
| `GET /sync/playback` | Itens em progresso: `id`, `progress` (0 a 100), `paused_at`; episódios trazem `show`. |
| Limites (`429`) | `POST`/`PUT`/`DELETE` autenticado: **1 chamada por segundo**. `GET`: 500 a cada 5 minutos. Respeitar `X-Ratelimit` e `Retry-After` (em segundos) quando presentes. |
| Criação de app e VIP (2026) | O README do projeto registra que, em 30/07/2026, o Trakt passou a exigir assinatura VIP para criar chave de API. Há relato de que a exigência teria sido revertida até outubro de 2026, com apps novos somente PKCE, mas isso **não foi confirmado na fonte oficial** e o prazo já passou (hoje é 06/12/2026). Conferir o estado atual no portal do desenvolvedor antes de depender do Trakt. Endpoints *VIP Only* retornariam `426` com `X-Upgrade-URL` (não reconferido). |
| Cabeçalhos | `Content-Type: application/json`, `User-Agent` (sugerido `App/1.0.0`), `trakt-api-key` (`client_id`), `trakt-api-version: 2`, `Authorization: Bearer <token>`. |

### 1.2 Divergências residuais e pontos fracos do Trakt

- O texto do `stop` diz que a ação devolvida é `scrobble` ou `pause`, mas o enum do código lista `start`, `pause` e `stop`; a doc fala em `item`, mas os schemas usam `movie` e `episode`.
- **Em exatamente 80.0%** o texto oficial continua ambíguo ("acima de 80%" e "de 1% a 79%").
- **Sem ID de sessão:** a deduplicação depende só do `409` por janela temporal; um `start` acidental apaga o progresso salvo; autoplay sem `stop` deixa o episódio sem marcar.

## 2. Ecossistema externo: servidores, players e trackers modernos

### 2.1 Comparativo de fontes externas de progresso

| Origem | Custo / Requisito | Limite padrão de "visto" | Como entrega o evento |
|---|---|---|---|
| **Jellyfin** | **Gratuito** (plugin oficial *Webhook* no catálogo) | **90%** (`MaxResumePct` em `ServerConfiguration`, configurável) | HTTP POST `application/json` (template customizável em *Generic Destination*) no evento `PlaybackStop`, trazendo `PlayedToCompletion`, `PlaybackPositionTicks`, `RunTimeTicks` e `Provider_tmdb`/`Provider_imdb`/`Provider_tvdb`. |
| **Plex (nativo)** | Exige **Plex Pass** ativo no admin do servidor | **90%** (*Video played threshold*, configurável) ou marcador de créditos | HTTP POST `multipart/form-data` com campo JSON `payload` (e miniatura JPEG opcional em `media.play`/`media.rate`). Evento `media.scrobble` traz `Metadata.Guid`, `parentIndex` (temporada) e `index` (episódio). |
| **Plex via Tautulli** | **Gratuito** (contorna a exigência de Plex Pass) | Segue o gatilho *Watched* do Tautulli/Plex | HTTP POST `application/json` configurável no *Notification Agent* do Tautulli (evita `multipart/form-data` e funciona para qualquer usuário Plex). |
| **Emby** | Exige **Emby Premiere** + Emby Server 4.7.9+ | **90%–95%** (`LibraryOptions.MaxResumePct`) | HTTP POST `application/json` no evento `playback.stop` com `PlaybackInfo.PlayedToCompletion: true` e IDs externos. Atenção: relatos da comunidade indicam disparo triplo (`Pause`/`Stop`/`Scrobble`), exigindo dedup de 5 min. |
| **Stremio** | **Gratuito** (novo protocolo oficial *Tracking Addons* lançado em 13/11/2026) | Definido pelo tracking addon a partir dos eventos reais | Addon de tracking oficial (`definePlayerHandler` e `defineLibraryHandler`) com aprovação explícita de privacidade pelo usuário na instalação. Envia eventos reais de reprodução em Stremio Web/Desktop e biblioteca em todas as plataformas. |
| **Kodi** | **Gratuito** (requer add-on terceiro ou JSON-RPC) | **90%** (`playcountminimumpercent`, configurável) | Sem webhook nativo; exige add-on como `KodiAddon-HttpScrobbler` (POST JSON em `start`/`pause`/`resume`/`stop` com fila local) ou script ouvindo a `JSON-RPC API`. |
| **Simkl** | Gratuito (API própria) | **80%** no `stop` (plugins Kodi/Jellyfin: 70–90%) | Mesmo modelo de scrobble do Trakt; só `stop` marca como visto. |
| **Extensões (Universal Trakt Scrobbler / MAL-Sync)** | Gratuito (só navegador desktop) | Configurável pela extensão | Scraping de DOM ou APIs internas de Netflix, Prime, Disney+, HBO Max e sites de anime; sujeitas a quebras frequentes quando o streaming muda o front-end. |

### 2.2 O que os trackers open-source modernos (Sofa, Yamtrack, Scrob, CrossWatch) fazem bem

- **Sofa e Yamtrack:** adotam URL de webhook única por usuário/integração (`/webhooks/{token}`), deduplicação por janela de **5 minutos**, validação estrita de `PlayedToCompletion` e log de eventos na tela de configurações para depuração (mostrando eventos ignorados ou IDs não resolvidos).
- **Scrob:** combina webhooks em tempo real (Jellyfin, Plex, Emby, Kodi) com **sessão manual de "assistindo agora"** (iniciar/pausar/retomar/parar direto na página do episódio) — exatamente o padrão híbrido ideal para o `minha-estante`.
- **CrossWatch:** separa a camada de sincronização da camada de **tradução de IDs de anime** (ver seção 5.6), tratando diferenças entre séries com múltiplas temporadas (TMDB/TVDB) e entradas separadas por *cour* ou numeração absoluta (AniList/MAL).

### 2.3 Problemas recorrentes no ecossistema que o desenho precisa bloquear

1. **Duplicatas de rede ou player** (Stremio antigo, disparo triplo do Emby).
2. **Rewatch destrutivo** (sobrescrever ou apagar histórico anterior ao rever).
3. **Autoplay sem `stop`** (troca de episódio sem encerrar a sessão anterior).
4. **Seek falso** (arrastar a barra até o fim sem tempo real assistido).
5. **Divergência de numeração em animes** (TMDB S02E01 vs. AniList temporada separada ou episódio absoluto 25).

## 3. O que o código do `minha-estante` já tem

### 3.1 Dados (`supabase/esquema-atual.sql`)

- `obras`: `chapter` (numérico), `status`, `serie`, `temporada`, `releituras` e `finalizacoes` (listas de datas em `jsonb`, com teto de 100), `midia_id`. **Cada temporada é uma obra**, agrupada por `serie`.
- `leituras`: `id`, `user_id`, `obra_id`, `delta`, `created_at`. Uma linha por capítulo marcado. Políticas só de `select` e `insert` (`auth.uid() = user_id`); não há `update` nem `delete`. Restrição `delta > 0 and delta <= 999999`. **Não há teto de linhas.** Não limita `created_at` enviado pelo cliente. FK com `on delete cascade` para `obras` e `auth.users`.

### 3.2 Peças reaproveitáveis

| Peça | Web (`app-react/src`) | Mobile (`app-mobile/src`) |
|---|---|---|
| Fila offline | `lib/fila.js`, em `localStorage`, uma gaveta por conta (`sync:fila:<dono>`); recusa enfileirar sem conta | `sync/fila.ts`, em SQLite, tabela `fila` com `user_id`; até 7 tentativas, espera de 30 s a 30 min |
| Tipos de operação | `insert`, `update`, `delete`, `leitura`, `atividade` | os mesmos (`nucleo/fila-regras.ts`) |
| Idempotência | `leitura` com o mesmo `opId` é fundida; a chave primária no servidor impede duplicata | o `opId` vira a chave primária; `ehDuplicata` trata `23505` |
| Despacho | `filaEnviar` e `filaExecutar` | `sync/enviar.ts`, com `decidirDespacho`: `leitura` é adiada se o id da obra for temporário (`tmp_`) |
| Registro do avanço | `mudarCap` e `definirCap` no `store/estanteSlice.js` | bloco de `update` do `chapter` + `leitura` em `recursos/estante/repositorio.ts` |
| Histórico, meta, streak | `registrarNoHistorico` (ignora `delta <= 0`), `mexerNaMeta` | `leituras.registrar` local, com o mesmo `opId` |
| Fim e releitura | `lib/releitura.js` | `nucleo/releitura.ts` (porte conferido por vetores, ex.: `vetores/releitura.json`) |
| Sessão de leitura | `lib/sessaoLeitura.js` (`localStorage`; descarta > 7 dias, pergunta > 24 h) | `nucleo/sessaoLeitura.ts` (máquina pura) e `recursos/sessao/` (SQLite, tabela `sessao_leitura`) |
| Eco do realtime | `lib/capitulo-em-voo.js` ignora o `chapter` que volta do servidor por até 15 s | **não há realtime no mobile** |

### 3.3 Regras de domínio já existentes (`nucleo/releitura.ts`)

`chegouAoFim` (bater no último capítulo finaliza a obra), `limitarAoTotal` (o `+` não passa do total e nunca rebaixa), `capTravado`, `statusTravado`, `carimbarFim`, `completarProgresso`, `reler`.

## 4. Matriz consolidada de validação

| # | Ponto | Veredito |
|---|---|---|
| 1 | Tipos de operação da fila web | Confirmado: os mesmos do mobile. |
| 2 | Idempotência da `leitura` | Confirmado nos dois lados (`opId`). |
| 3 | Duas abas na web | **Corrigido nesta rodada.** A **fila** já usa `navigator.locks` (`lib/fila.js`, linhas 485-487, com `globalThis.navigator?.locks` e fallback que executa direto quando a API não existe), somada a uma chave de idempotência; o comportamento é testado em `fila-duas-abas.test.js`. A **sessão de leitura** (`lib/sessaoLeitura.js`) continua **sem** proteção entre abas. (A conclusão anterior de que não havia `navigator.locks` em código de produção vinha de uma busca por texto que não casava com `navigator?.locks`.) |
| 4 | Teto de linhas em `leituras` | **Não existe.** Teto de 100 é só nas listas `jsonb`. |
| 5 | Política de `leituras` | Só `select` e `insert`; não limita `created_at`. |
| 6 | Fonte de progresso de vídeo | **Não existe no app.** O único `<video>` em `lib/janelinha.js` captura um canvas do cronômetro. |
| 7 | Realtime no mobile | Não há. Eco do `chapter` é problema exclusivo da web. |
| 8 | Webhooks de servidores (Plex, Tautulli, Jellyfin, Emby, Kodi) | Validado: Jellyfin e Tautulli são gratuitos em JSON; Plex nativo (Plex Pass) usa `multipart/form-data`; Emby exige Premiere; Kodi requer add-on HTTP/JSON-RPC. Todos usam padrão de **90%**. |
| 9 | Stremio sem Trakt | Validado: desde 13/11/2026 o Stremio oferece **Tracking Addons** oficiais (`definePlayerHandler` / `defineLibraryHandler`), permitindo integração direta com o `minha-estante` sem depender do Trakt. |
| 10 | Observar mídia tocando no celular | Parcial: no Android, `MediaSessionManager.getActiveSessions` aceita um `NotificationListenerService` habilitado (doc do Android). **Não há fonte dizendo o que a Netflix publica** na sessão de mídia (título, episódio, posição); é preciso testar no aparelho (ver 8.2). No iOS a API pública não permite ler a mídia de outros apps. |
| 11 | Notificação acionável no mobile (Expo) | Validado: `expo-notifications` suporta botões em background (`opensAppToForeground: false`), mas proíbe `:` e `-` no `categoryIdentifier` e exige `registerTaskAsync` + `expo-task-manager` para confiabilidade no Android com app encerrado. |
| 12 | Limites da Supabase Edge Function | Validado: 256 MB de RAM, 2 s de CPU por worker (I/O assíncrono não conta), 150 s wall clock (Free) / 400 s (Pro+), sem escrita em disco. Requer rejeitar payloads > 2 MB antes de ler `formData()` e consultar mapeamento de anime via Postgres indexado (nunca JSON gigante em memória). |
| 13 | Trakt 2026 (VIP, PKCE, `409` vs `429`) | Parcial: o `409` traz `watched_at` e `expires_at` (em texto da doc; sem schema no contrato) e o `Retry-After` não está documentado para ele. A situação de VIP/PKCE não foi confirmada na fonte oficial. Segue fora do escopo. |

**Nota de conferência.** Os itens 8, 9, 10 (parcialmente, ver 8.2), 11 e 12 vêm de pesquisa externa e **não foram reconferidos** contra as fontes primárias nesta revisão: webhooks de Plex/Jellyfin/Emby/Kodi, o protocolo *Tracking Addons* do Stremio (13/11/2026), o `MediaSessionManager` no Android, o `expo-notifications` e os limites das Edge Functions. Tratar como plausíveis e confirmar na documentação de cada um antes de implementar.

## 5. Arquitetura proposta e guia de implementação

### 5.1 Princípio

O "visto automático" é **um novo gatilho sobre o fluxo que já existe**, e não um sistema paralelo. Ele chama o mesmo caminho do botão `+`, herdando meta, streak, finalização automática, fila offline e deduplicação.

### 5.2 Fluxo de ponta a ponta

```mermaid
flowchart TD
    A["Fonte de progresso (cronômetro, webhook Jellyfin/Plex/Tautulli/Emby ou Stremio Tracking Addon)"] --> B["Máquina pura sessaoAssistir (web: lib/, mobile: nucleo/)"]
    B --> C["Persistência local (web: localStorage, mobile: SQLite)"]
    B --> D["Efeito MARCAR_EPISODIO_VISTO com opId determinístico"]
    D --> E["Fluxo atual de capítulo (web: definirCap + anotarCapEmVoo, mobile: update + leitura)"]
    E --> F["Regras de domínio releitura.js/.ts (chegouAoFim, limitarAoTotal, capTravado)"]
    F --> G["Supabase: obras.chapter + leituras (+ episodios_vistos opcional)"]
```

### 5.3 Implementação de referência: núcleo puro `sessaoAssistir`

A máquina não acessa armazenamento, relógio global nem rede. Toda transição recebe `(estado, evento, agoraMs, config)` e devolve `{ estado, efeitos }`.

```ts
export interface EstadoSessaoAssistir {
  sessaoId: string;
  obraId: string;
  episodio: number;
  duracaoMs: number;
  posicaoMs: number;
  tempoRealAssistidoMs: number;
  ultimoTickMs: number;
  emPausa: boolean;
  marcadoNestaSessao: boolean;
  criadoEmMs: number;
}

export interface ConfigSessaoAssistir {
  limitePercentual: number;   // padrão: 0.80
  pisoTempoReal: number;      // padrão: 0.50
  pisoAutoplay: number;       // padrão: 0.75
  fatorVelocidadeMax: number; // padrão: 2.2
}

const HORA_MS = 60 * 60 * 1000;

function avaliarMarcacao(
  s: EstadoSessaoAssistir,
  agoraMs: number,
  config: ConfigSessaoAssistir,
  opts: { passouCreditos?: boolean; usarPisoAutoplay?: boolean } = {}
) {
  if (s.marcadoNestaSessao || s.duracaoMs <= 0) return null;
  const progresso = s.posicaoMs / s.duracaoMs;
  const limite = opts.usarPisoAutoplay ? config.pisoAutoplay : config.limitePercentual;
  const atingiuPosicao = progresso >= limite || opts.passouCreditos === true;
  const atingiuTempoReal = s.tempoRealAssistidoMs >= s.duracaoMs * config.pisoTempoReal;

  if (!atingiuPosicao || !atingiuTempoReal) return null;

  return {
    tipo: 'MARCAR_EPISODIO_VISTO' as const,
    obraId: s.obraId,
    episodio: s.episodio,
    // `leituras.id` é uuid (esquema-atual.sql): o opId PRECISA ser um UUID válido.
    // UUIDv5 com namespace fixo do app, derivado de sessaoId + obraId + episodio.
    opId: uuidV5(`${s.sessaoId}:${s.obraId}:${s.episodio}`),
    assistidoEmIso: new Date(agoraMs).toISOString(),
  };
}

export function transicionarSessaoAssistir(
  atual: EstadoSessaoAssistir | null,
  evento:
    | { tipo: 'INICIOU'; sessaoId: string; obraId: string; episodio: number; duracaoMs: number; posicaoInicialMs?: number }
    | { tipo: 'BATIDA'; posicaoMs: number; passouCreditos?: boolean }
    | { tipo: 'PAUSOU'; posicaoMs?: number }
    | { tipo: 'RETOMOU'; posicaoMs?: number }
    | { tipo: 'PAROU'; posicaoMs?: number }
    | { tipo: 'RESTAUROU_DO_DISCO' },
  agoraMs: number,
  config: ConfigSessaoAssistir = {
    limitePercentual: 0.8,
    pisoTempoReal: 0.5,
    pisoAutoplay: 0.75,
    fatorVelocidadeMax: 2.2,
  }
) {
  const efeitos: Array<Record<string, unknown>> = [];

  if (evento.tipo === 'RESTAUROU_DO_DISCO') {
    if (!atual) return { estado: null, efeitos };
    const inativoMs = Math.max(0, agoraMs - atual.ultimoTickMs);
    if (inativoMs > 7 * 24 * HORA_MS) {
      return { estado: null, efeitos: [{ tipo: 'LIMPAR_SESSAO' }] };
    }
    if (inativoMs > 24 * HORA_MS) {
      return { estado: atual, efeitos: [{ tipo: 'PERGUNTAR_RETOMADA', estado: atual }] };
    }
    return { estado: atual, efeitos };
  }

  if (evento.tipo === 'INICIOU') {
    // Mesmo episódio com sessão viva = retomada: mantém sessaoId, tempo real e a
    // trava de marcação. Sem isso, reabrir geraria outro opId e outra marcação.
    if (atual && atual.obraId === evento.obraId && atual.episodio === evento.episodio) {
      const retomado: EstadoSessaoAssistir = {
        ...atual,
        posicaoMs: Math.max(0, evento.posicaoInicialMs ?? atual.posicaoMs),
        emPausa: false,
        ultimoTickMs: agoraMs,
      };
      efeitos.push({ tipo: 'PERSISTIR_SESSAO', estado: retomado });
      return { estado: retomado, efeitos };
    }
    if (atual && (atual.obraId !== evento.obraId || atual.episodio !== evento.episodio)) {
      const efeitoAutoplay = avaliarMarcacao(atual, agoraMs, config, { usarPisoAutoplay: true });
      if (efeitoAutoplay) efeitos.push(efeitoAutoplay);
    }
    const novoEstado: EstadoSessaoAssistir = {
      sessaoId: evento.sessaoId,
      obraId: evento.obraId,
      episodio: evento.episodio,
      duracaoMs: Math.max(1, evento.duracaoMs),
      posicaoMs: Math.max(0, evento.posicaoInicialMs ?? 0),
      tempoRealAssistidoMs: 0,
      ultimoTickMs: agoraMs,
      emPausa: false,
      marcadoNestaSessao: false,
      criadoEmMs: agoraMs,
    };
    efeitos.push({ tipo: 'PERSISTIR_SESSAO', estado: novoEstado });
    return { estado: novoEstado, efeitos };
  }

  if (!atual) return { estado: null, efeitos };

  if (evento.tipo === 'BATIDA') {
    if (evento.posicaoMs < 0 || evento.posicaoMs > atual.duracaoMs * 1.05) {
      return { estado: atual, efeitos };
    }
    const deltaRelogio = Math.max(0, agoraMs - atual.ultimoTickMs);
    const deltaPosicao = evento.posicaoMs - atual.posicaoMs;
    const incrementoValido =
      !atual.emPausa && deltaPosicao > 0 && deltaPosicao <= deltaRelogio * config.fatorVelocidadeMax
        ? deltaPosicao
        : 0;

    let proximo: EstadoSessaoAssistir = {
      ...atual,
      posicaoMs: evento.posicaoMs,
      tempoRealAssistidoMs: atual.tempoRealAssistidoMs + incrementoValido,
      ultimoTickMs: agoraMs,
    };

    const efeitoVisto = avaliarMarcacao(proximo, agoraMs, config, {
      passouCreditos: evento.passouCreditos,
    });
    if (efeitoVisto) {
      proximo = { ...proximo, marcadoNestaSessao: true };
      efeitos.push(efeitoVisto);
    }
    efeitos.push({ tipo: 'PERSISTIR_SESSAO', estado: proximo });
    return { estado: proximo, efeitos };
  }

  if (evento.tipo === 'PAUSOU') {
    const proximo = { ...atual, emPausa: true, ultimoTickMs: agoraMs };
    efeitos.push({ tipo: 'PERSISTIR_SESSAO', estado: proximo });
    return { estado: proximo, efeitos };
  }

  if (evento.tipo === 'RETOMOU') {
    const proximo = { ...atual, emPausa: false, ultimoTickMs: agoraMs };
    efeitos.push({ tipo: 'PERSISTIR_SESSAO', estado: proximo });
    return { estado: proximo, efeitos };
  }

  if (evento.tipo === 'PAROU') {
    const posFinal = evento.posicaoMs ?? atual.posicaoMs;
    if (posFinal / atual.duracaoMs >= 0.01) {
      const efeitoVisto = avaliarMarcacao({ ...atual, posicaoMs: posFinal }, agoraMs, config);
      if (efeitoVisto) efeitos.push(efeitoVisto);
    }
    efeitos.push({ tipo: 'LIMPAR_SESSAO' });
    return { estado: null, efeitos };
  }

  return { estado: atual, efeitos };
}
```

#### Vetores obrigatórios (`vetores/sessaoAssistir.json`)
- Reprodução contínua até 80% → emite exatamente 1 `MARCAR_EPISODIO_VISTO` e ignora batidas posteriores (85%, 95%, `PAROU`).
- Seek direto de 5% para 95% em 2 segundos → bloqueado por `tempoRealAssistidoMs`.
- Reprodução em 2x até 85% → marca (coberto por `fatorVelocidadeMax: 2.2`).
- Marcador de créditos aos 76% com tempo real >= 50% → marca.
- `PAROU` abaixo de 1% → limpa sessão sem marcar.
- `INICIOU` do episódio N+1 aos 78% do episódio N sem `PAROU` → marca episódio N e inicia N+1.
- `RESTAUROU_DO_DISCO` após 25 h (`PERGUNTAR_RETOMADA`) e após 8 dias (`LIMPAR_SESSAO`).
- Posição acima de 105% da duração → ignorada.
- `INICIOU` do mesmo episódio com a sessão viva → retomada: mesmo `sessaoId`, tempo real preservado e **nenhuma segunda marcação**.
- O `opId` emitido é um UUID válido e é o mesmo em duas execuções com a mesma entrada.

#### Formato do `opId`

`leituras.id` é `uuid` (`supabase/esquema-atual.sql`, linha 107), e `idOperacao()` na web já devolve UUID. Um id como `assistir:...` seria recusado pelo Postgres com `22P02`, que a fila classifica como erro **permanente** (`validacao`) e manda para a quarentena em vez de reenviar. Por isso o `opId` determinístico é um UUIDv5 de `sessaoId:obraId:episodio`. Depois que a sessão termina (`PAROU`), um novo episódio ou um rewatch ganha novo `sessaoId` e, portanto, novo `opId`.

### 5.4 Implementação da aba dona na Web e notificação acionável no Mobile

> **Nota (rodada de conferência):** `lib/fila.js` já tem um helper de lock (linhas 485-487) que usa `globalThis.navigator?.locks` e, sem a API, executa a tarefa direto. A aba dona da sessão deve seguir o mesmo padrão de detecção e fallback. O lock da fila serve para **o envio**, e não para decidir qual aba é dona da sessão; as duas travas são independentes.

#### Web (`app-react/src/lib/abaDonaSessao.js`)
```js
export function tentarAssumirAbaDona(aoAssumir, aoPerder) {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    let liberar;
    navigator.locks.request(
      'estante:sessao-assistir',
      { mode: 'exclusive', ifAvailable: true },
      (lock) => {
        if (!lock) {
          aoPerder?.();
          return;
        }
        aoAssumir();
        return new Promise((resolve) => {
          liberar = resolve;
        });
      }
    );
    return () => liberar?.();
  }
  aoAssumir();
  return () => {};
}
```
Ao executar `MARCAR_EPISODIO_VISTO` na aba dona: chamar `anotarCapEmVoo(obraId, novoCap)` **antes** de `definirCap`/`mudarCap` e enfileirar com o `opId` determinístico. Abas passivas escutam `window.addEventListener('storage', ...)` apenas para atualizar a UI.

#### Mobile (`app-mobile`, Expo Notifications + `planoDeAvisos`)
```ts
// Não usar ':' nem '-' no categoryIdentifier (restrição documentada do Expo)
export const CAT_SESSAO_ASSISTIR = 'sessaoAssistir';
export const ACAO_MARCAR_VISTO = 'marcarEpisodioVisto';

await Notifications.setNotificationCategoryAsync(CAT_SESSAO_ASSISTIR, [
  {
    identifier: ACAO_MARCAR_VISTO,
    buttonTitle: 'Marcar como visto',
    options: { opensAppToForeground: false },
  },
]);
```
- No handler da resposta, **sempre verificar** `response.actionIdentifier === ACAO_MARCAR_VISTO` (para não marcar quando o usuário apenas toca na notificação, que dispara `DEFAULT_ACTION_IDENTIFIER`).
- Para confiabilidade quando o app está completamente encerrado (*killed*) no Android, registrar a task em segundo plano via `Notifications.registerTaskAsync` com `expo-task-manager`, gravando diretamente na tabela `fila` do SQLite com o `opId` determinístico.

### 5.5 Endpoint próprio de Scrobble (`supabase/functions/scrobble/index.ts`)

#### Tabelas SQL + RLS (migração)
```sql
create table tokens_scrobble (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  nome text not null,
  origem text not null check (origem in ('jellyfin', 'plex', 'tautulli', 'emby', 'stremio', 'kodi', 'generico')),
  token_hash text not null unique,
  ativo boolean not null default true,
  ultimo_uso_em timestamptz,
  created_at timestamptz not null default now()
);

alter table tokens_scrobble enable row level security;
create policy "tokens_scrobble_dono" on tokens_scrobble
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table episodios_vistos (
  id uuid primary key,                -- opId determinístico (UUIDv5)
  user_id uuid not null references auth.users(id) on delete cascade,
  obra_id uuid not null references obras(id) on delete cascade,
  episodio integer not null check (episodio > 0),
  assistido_em timestamptz not null default now(),
  origem text not null check (origem in ('cronometro', 'jellyfin', 'plex', 'tautulli', 'emby', 'stremio', 'kodi', 'generico', 'manual'))
);

create index episodios_vistos_user_obra_idx
  on episodios_vistos (user_id, obra_id, episodio);

alter table episodios_vistos enable row level security;
create policy "episodios_vistos_select" on episodios_vistos
  for select using (auth.uid() = user_id);
create policy "episodios_vistos_insert" on episodios_vistos
  for insert with check (auth.uid() = user_id);

-- Log leve para depuração na UI (padrão Sofa/Yamtrack)
create table scrobble_eventos_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  origem text not null,
  status text not null check (status in ('aplicado', 'duplicado', 'ignorado', 'nao_mapeado')),
  detalhe jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table scrobble_eventos_log enable row level security;
create policy "scrobble_log_select" on scrobble_eventos_log
  for select using (auth.uid() = user_id);
```

#### Normalização segura respeitando os limites da Edge Function
- **Proteção de memória (256 MB / 2 s CPU):** checar `Content-Length` antes de fazer parsing e rejeitar acima de **2 MB** (HTTP `413`). Em requisições `multipart/form-data` do Plex, ler apenas o campo `payload` e descartar a miniatura JPEG sem armazenar em buffer extra.
- **Adaptadores suportados no mesmo endpoint:**
  - **Plex (`multipart/form-data`):** `event === "media.scrobble"` e `Metadata.type === "episode"` → extrai `Metadata.Guid` (`tmdb://`, `imdb://`, `tvdb://`), `parentIndex`, `index`.
  - **Tautulli (`application/json`):** mesmo esquema lógico do Plex sem exigir Plex Pass.
  - **Jellyfin (`application/json`):** `NotificationType === "PlaybackStop"` com `PlayedToCompletion === true` (ou `PlaybackPositionTicks / RunTimeTicks >= 0.80`), `Provider_tmdb`/`Provider_imdb`/`Provider_tvdb`, `SeasonNumber`, `EpisodeNumber`.
  - **Emby (`application/json`):** `Event === "playback.stop"` com `PlaybackInfo.PlayedToCompletion === true`, `Item.ProviderIds` (`Tmdb`/`Imdb`/`Tvdb`), `Item.ParentIndexNumber`, `Item.IndexNumber`.
  - **Stremio Tracking Addon / Kodi / Genérico (`application/json`):** contrato padronizado `{ evento, origem, imdb_id, tmdb_id, temporada, episodio, progresso, ocorrido_em }`.
- **Deduplicação no servidor:** o `opId` é um UUIDv5 de `origem + id do evento (ou da sessão de reprodução do servidor de mídia) + obra + episódio`, e não de uma janela de relógio. Uma janela fixa de 5 min duplica retries que cruzam a fronteira da janela e engole rewatch legítimo. Para origens sem id de evento (por exemplo o disparo triplo do Emby), usar uma janela **deslizante** de 5 min como segunda defesa: ignorar o mesmo `origem + obra + episódio` se já houve registro nos últimos 5 min em `episodios_vistos`/`scrobble_eventos_log`, e gravar `status = 'duplicado'`. O custo aceito é perder um rewatch feito em menos de 5 min.

### 5.6 O desafio crítico de Animes: mapeamento de IDs e temporadas

Como o `minha-estante` acompanha animes e modela **cada temporada como uma obra** (`serie` + `temporada`), um webhook de Plex/Jellyfin/Stremio trazendo `TMDB/TVDB + Season + Episode` pode não bater diretamente com uma obra cadastrada via AniList/MAL (onde *cours* ou arcos viram obras distintas ou usam numeração absoluta).

**Como resolver sem sobrecarregar a Edge Function:**
1. **Ordem de resolução:**
   - **1º nível (direto):** casar `obras.midia_id` (TMDB/IMDB) + `obras.temporada === ev.temporada`. Resolve quase 100% de séries, doramas e animes cadastrados via TMDB.
   - **2º nível (tabela de mapeamento de anime no Postgres):** manter uma tabela indexada `mapa_ids_anime(tmdb_id, tvdb_id, anilist_id, mal_id, temporada_tmdb, offset_episodio)` alimentada periodicamente (job fora da Edge Function) a partir de catálogos abertos como `Fribb/anime-lists` (~42.868 entradas) ou regras de tradução de temporada/episódio absoluto (padrão CrossWatch). Nunca carregar o JSON completo na memória da Edge Function.
   - **3º nível (override manual / log `nao_mapeado`):** quando nenhum nível casar, gravar em `scrobble_eventos_log` com `status = 'nao_mapeado'` para o usuário vincular aquela série externa a uma obra da estante em 1 clique — sem jamais criar obra duplicada silenciosamente.

### 5.7 Decisão registrada: `chapter` não vira "derivado por trigger"

Um trigger no Postgres passaria por cima de `chegouAoFim`, `capTravado` e `statusTravado`, que hoje vivem no núcleo puro conferido por vetores. O `chapter` continua sendo calculado exclusivamente pelas regras de `releitura` (no cliente ao sincronizar ou importando `releitura.ts` em `supabase/functions/_compartilhado/`).

### 5.8 Política para episódios fora de ordem

Quando `obras.chapter = 3` e o usuário assiste ao episódio 7:
- **Em `episodios_vistos`:** grava-se o episódio `7` com `origem` e `assistido_em`.
- **Em `leituras`:** grava-se `delta = 1` (preserva streak e meta diária sem contar 3 episódios não assistidos).
- **Em `obras.chapter`:** segue a Decisão 2 — ponteiro máximo (sobe para `7`) ou ponteiro contínuo (fica em `3` até os episódios `4`, `5` e `6` existirem em `episodios_vistos`).

## 6. Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Duas abas abertas (web) | Soma duplicada de `delta` e meta na UI | `navigator.locks` (aba dona) + sincronização passiva via `storage`. |
| Eco do realtime (web) | `chapter` volta ao valor antigo na tela | `anotarCapEmVoo` antes de despachar o avanço automático. |
| App encerrado no Android | Toque no botão da notificação não dispara JS | `Notifications.registerTaskAsync` + `expo-task-manager` gravando na fila SQLite. |
| Disparo triplo do Emby / retry de webhook | Episódio contado múltiplas vezes | `opId` UUIDv5 derivado do id do evento/sessão, janela deslizante de 5 min como segunda defesa e `PRIMARY KEY` em `leituras`/`episodios_vistos`. |
| Mismatch de temporada em animes (TMDB vs. AniList) | Episódio marcado na obra errada ou perdido | Resolução em 3 níveis (direto → tabela `mapa_ids_anime` indexada → log `nao_mapeado` sem criar obra suja). |
| Payload grande no webhook Plex (JPEG) | Estouro de memória/CPU na Edge Function | Rejeitar `Content-Length > 2 MB` (`413`) e descartar partes binárias do `formData`. |
| Vazamento de token de webhook | Terceiros registrando episódios na conta | Armazenar apenas `SHA-256`, permitir revogação imediata e aplicar rate limit. |
| Divergência web vs. mobile | Comportamento diferente ao marcar/finalizar | Vetores compartilhados em `vetores/sessaoAssistir.json`. |

## 7. Decisões pendentes (para virar ADR)

1. **Fonte na fase 1:** começar só pelo cronômetro por duração (web + mobile), incluir já a Edge Function de scrobble (Jellyfin/Plex/Tautulli/Emby/Stremio), ou entregar em fases sequenciais?
2. **Episódio fora de ordem:** (a) `chapter` vai para N com `delta = 1`; (b) `chapter` vai para N com `delta = N - antes`; ou (c) `chapter` fica no último contínuo e grava apenas em `episodios_vistos`?
3. **Criar `episodios_vistos` desde o início?**
4. **Limite do "visto":** 80% fixo ou configurável (por usuário ou por obra)?
5. **Se entrar a Edge Function de scrobble:** aplicar `releitura` no cliente ao sincronizar (Estratégia A) ou portar `releitura.ts` para `_compartilhado/` na Edge Function (Estratégia B)?
6. **Stremio Tracking Addon:** entra no escopo da fase 3 junto com Jellyfin/Tautulli, considerando a popularidade no público brasileiro?

## 8. Verificações internas do repositório

### 8.1 Resultado das verificações locais

| Verificação | Resultado |
|---|---|
| **Linha de base dos testes** | Verde. Web: 578 arquivos e 8.012 testes aprovados (3 ignorados). Mobile: 146 arquivos e 3.817 testes aprovados. Lint, tipos, build e orçamento do bundle **não** foram rodados. |
| **`porteiro.ts`** (`supabase/functions/_compartilhado/`) | Lido. Exporta `recusarMetodo`, `identificarChamador`, `subDoToken`, `criarLimite`, `recusarExcesso`, `lerCorpo` e `termoDeBusca`. Implicações para o endpoint `scrobble`, abaixo. |
| **`fila-duas-abas.test.js`** | Lido. Corrige a conclusão anterior: a fila usa `navigator.locks` + chave de idempotência (ver linha 3 da matriz). |
| **ADRs 0005, 0020 e 0028** | Lidos. Implicações abaixo. Os demais (por exemplo 0007, 0024, 0032) **não** foram lidos. |

**Implicações do `porteiro.ts` para o endpoint `scrobble`:**

- `identificarChamador` decodifica o `sub` do JWT **sem verificar a assinatura** (quem verifica é o gateway) e cai para o IP quando não há token. Um servidor de mídia não manda JWT do usuário, então o endpoint precisa de **autenticação própria por token** (`tokens_scrobble`). Não verifiquei se a função precisaria ser configurada para aceitar chamadas sem JWT do Supabase (`supabase/config.toml`).
- `criarLimite` é janela fixa **por isolate**, "best-effort" (o próprio comentário diz que serve para laço acidental, não para ataque distribuído). Dá para reutilizar com o id do token como chave, sabendo desse teto.
- `lerCorpo` lê **só JSON**, com teto padrão de **4096 bytes** (aceita um parâmetro `max`) e devolve `{}` quando o JSON é inválido. Ele **não lê `multipart/form-data`**: o webhook nativo do Plex precisaria de um leitor próprio, ou usar Tautulli/Jellyfin (JSON). Payloads de Jellyfin e Emby podem passar de 4 KB, então o `max` precisa ser ajustado.
- `recusarExcesso` já devolve `429` com `Retry-After`.

**Implicações dos ADRs:**

- **0005:** o app está no fluxo gerenciado (sem `android/` e `ios/` versionados). A saída só ocorre com um gatilho, e "um módulo nativo que só exista como código" é um deles ("nenhum previsto; se aparecer, entra aqui com nome"). Nesse caso, a regra é **comitar `android/` e `ios/` juntos, no mesmo PR**, nunca só um. Um módulo Android de acesso a notificações seria esse gatilho e exige um ADR novo. A documentação do Expo recomenda um módulo "local" para uso em um app só e config plugin para mexer no manifesto; se isso mantém o fluxo gerenciado do ADR 0005 é uma decisão a registrar, e não algo que eu possa afirmar.
- **0020:** o projeto bloqueia permissões não usadas (`SYSTEM_ALERT_WINDOW` foi chamada de "indefensável" na listagem da loja). O acesso a notificações é um pedido bem mais pesado: precisa ser opcional, explicado e restrito aos apps de streaming escolhidos.
- **0028:** as regras de fim e recomeço são portadas com vetores e validadas por mutação. A máquina `sessaoAssistir` deve seguir o mesmo rigor. O ADR também lembra que um tipo novo de operação na fila de sync é caro, o que reforça reaproveitar a operação `leitura`.

### 8.2 Validação de plataforma (Android, iOS, Play Store e Netflix)

| Ponto | Resultado |
|---|---|
| **Android** | Um app com `NotificationListenerService` habilitado pode chamar `getActiveSessions(ComponentName)` sem a permissão `MEDIA_CONTENT_CONTROL`. No `PlaybackState`, a posição vem em milissegundos e `-1` significa desconhecida. |
| **Netflix no Android** | **Não confirmado.** Nenhuma fonte diz se ela publica série, temporada, episódio ou posição. A documentação geral diz que um app pode reter os metadados por privacidade. O teste é `adb shell dumpsys media_session` com um episódio tocando (o comando é citado em fontes; o formato exato da saída não foi confirmado). |
| **iOS** | A API pública (`MPNowPlayingInfoCenter`) publica o que o **próprio** app toca; a Apple não oferece leitura da mídia de outros apps. O framework privado `MediaRemote` não foi verificado. |
| **Google Play** | Na página "Permissions and APIs that Access Sensitive Information", a parte lida literalmente (cerca de 40 mil de 68 mil caracteres) **não** menciona `NotificationListenerService` nem exige uma lista de usos aprovados para ele; o resto veio só resumido. Portanto **não está confirmado** se acesso a notificações pede declaração. A regra geral lida: só pedir permissões sensíveis necessárias a funções promovidas na listagem. |
| **Accessibility API** | Tem seção própria: não pode ser usada para contornar controles de privacidade e notificações, exige declaração e vídeo de demonstração, e o uso deve constar na listagem. Não é um caminho recomendado. |
| **Netflix, histórico** | A página de ajuda confirma "Download all" em CSV, por perfil, pela versão web. Ela **não** informa as colunas nem quando um título entra no histórico. Fonte secundária: duas colunas (título e data). A regra pública dos "2 minutos" é métrica de audiência, não do histórico pessoal. |

### 8.3 O que ainda não foi validado

- O que a Netflix publica na sessão de mídia do Android (exige teste em aparelho).
- Se acesso a notificações pede declaração na Play Store (falta ler o trecho final da política e a página de ajuda do AccessibilityService).
- Colunas exatas e regra de registro do CSV da Netflix.
- `supabase/config.toml` (JWT obrigatório nas funções) e ADRs 0007, 0024 e 0032.
- Lint, tipos e build da linha de base.
- Do Trakt: o limite exato de 80%, `Retry-After` do `409` e o corpo completo do `POST /sync/history`.

## 9. Plano de execução por fases

1. **Fase 0 (Preparação):** ler os ADRs ainda não lidos (0007, 0024, 0032), `supabase/config.toml` e rodar lint/tipos/build (porteiro, `fila-duas-abas.test.js` e a suíte de testes já foram feitos), e registrar as escolhas da seção 7 como ADR.
2. **Fase 1 (Núcleo + Vetores):** criar `app-react/src/lib/sessaoAssistir.js`, `vetores/sessaoAssistir.json` e o porte `app-mobile/src/nucleo/sessaoAssistir.ts`.
3. **Fase 2 (Clientes):** integrar persistência (`localStorage` + `navigator.locks` + `anotarCapEmVoo` na web; SQLite `sessao_assistir` + notificação acionável no `planoDeAvisos` + task background no Android) ao fluxo atual de capítulo, com testes de fila offline e `tmp_`.
4. **Fase 3 (Scrobble externo e histórico por episódio):** migração SQL + probes de RLS de `tokens_scrobble`, `episodios_vistos` e `scrobble_eventos_log`; Edge Function `scrobble` começando por Jellyfin e Tautulli (gratuitos para teste local), seguido por Plex, Emby e Stremio *Tracking Addon*.
5. **Fase 4 (Mapeamento avançado de animes):** tabela indexada `mapa_ids_anime` e tela de resolução de eventos `nao_mapeado`.

## 10. Fontes

Documentação oficial do Trakt:

- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/about-scrobble.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/about-checkin.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/rate-limiting.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/required-headers.md
- https://github.com/trakt/trakt-api/blob/master/projects/developer/src/lib/guides/status-codes.md
- https://github.com/trakt/trakt-api/tree/master/projects/api/src/contracts
- https://github.com/trakt/trakt-api/blob/master/projects/api/src/contracts/scrobble/schema/request/episodeScrobbleRequestSchema.ts
- https://github.com/trakt/trakt-api/blob/master/projects/api/src/contracts/sync/HistoryRequest.test.ts
- https://developer.trakt.tv/docs/api-use-policy
- https://developer.trakt.tv/docs/vip-methods
- https://trakt.docs.apiary.io/
- https://github.com/ellite/scrob/issues/457

Servidores de mídia, Stremio, trackers open-source e mapeamento de animes:

- Plex Support, Webhooks: https://support.plex.tv/articles/115002267687-webhooks/
- Tautulli webhook JSON sem Plex Pass (Yamtrack #728): https://github.com/FuzzyGrim/Yamtrack/issues/728
- Jellyfin Webhook Plugin: https://github.com/jellyfin/jellyfin-plugin-webhook
- Jellyfin SDK (`ServerConfiguration.MaxResumePct`): https://typescript-sdk.jellyfin.org/interfaces/generated-client.ServerConfiguration.html
- Sofa Docs, Jellyfin e Emby: https://sofa.watch/docs/integrations/jellyfin e https://sofa.watch/docs/integrations/emby
- Emby Documentation, Webhooks: https://emby.media/support/articles/Webhooks.html
- Emby Community (disparo triplo e `PlayedToCompletion`): https://emby.media/community/topic/96170-webhook-information/
- Stremio Blog, *New Addon Type: Tracking Addons* (13/11/2026): https://blog.stremio.com/new-addon-type-tracking-addons/
- KodiAddon-HttpScrobbler: https://github.com/Programie/KodiAddon-HttpScrobbler
- Kodi Official Wiki, JSON-RPC API: https://kodi.wiki/view/JSON-RPC_API
- Scrob (self-hosted tracker): https://github.com/ellite/scrob
- Yamtrack (self-hosted tracker): https://github.com/FuzzyGrim/Yamtrack
- CrossWatch Wiki, políticas de sincronização e *Anime ID Mapping*: https://wiki.crosswatch.app/getting-started/support-matrix/pair-synchronization/synchronization-policies e https://wiki.crosswatch.app/crosswatch/settings/connections/metadata/anime-id-mapping
- Referência ao dataset `Fribb/anime-lists` (42.868 entradas): https://github.com/Febsho/SyncMeta-for-PublicMetaDB/blob/main/CLAUDE.md

Plataformas Web, Mobile e Supabase:

- MDN Web Docs, Web Locks API (`navigator.locks`): https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
- Expo Docs, Notifications: https://docs.expo.dev/versions/latest/sdk/notifications/
- Expo Notification Actions (armadilha `:`/`-` e Android background task): https://codewithbeto.dev/blog/expo-notification-actions
- Android `MediaSessionManager` + `NotificationListenerService`: https://stackoverflow.com/questions/79575384/getting-information-about-currently-playing-media-on-android
- Supabase Docs, Edge Functions limits: https://supabase.com/docs/guides/functions/limits
- Android, `MediaSessionManager`: https://developer.android.com/reference/android/media/session/MediaSessionManager
- Android, `PlaybackState`: https://developer.android.com/reference/android/media/session/PlaybackState
- Apple, `MPNowPlayingInfoCenter`: https://developer.apple.com/documentation/mediaplayer/mpnowplayinginfocenter.md
- Apple Developer Forums, `nowPlayingItem` e outros apps: https://developer.apple.com/forums/thread/9857
- Google Play, permissões e APIs que acessam informações sensíveis: https://support.google.com/googleplay/android-developer/answer/9888170
- Expo, módulos nativos e config plugins: https://docs.expo.dev/modules/config-plugin-and-native-module-tutorial/
- Netflix, histórico de visualização: https://help.netflix.com/en/node/101917
- Pano Scrobbler (precedente de leitura de mídia por acesso a notificações): https://kawaiidango.github.io/pano-scrobbler/

Terceiros e fóruns (levantamento inicial):

- Simkl, guia de scrobble: https://api.simkl.org/guides/scrobble
- Simkl no Kodi e Jellyfin: https://simkl.com/apps/kodi/ e https://simkl.com/apps/jellyfin/
- Plex, limite configurável: https://forums.plex.tv/t/user-configurable-watched-percentage/799404
- trakt.py: https://traktpy.readthedocs.io/en/stable/sourcecode/trakt/trakt.interfaces.scrobble.html
- Universal Trakt Scrobbler: https://github.com/trakt-tools/universal-trakt-scrobbler
- traktflix: https://github.com/pikax/traktflix
- MAL-Sync: https://github.com/MALSync/MALSync
- Stremio duplicatas: https://forums.trakt.tv/t/stremio-creating-duplicate-trakt-history-entries-for-the-same-movie-episode/106814
- Emby autoplay e rewatch: https://emby.media/community/topic/61238-trakt-not-marking-as-watched-when-auto-playing-next-episode e https://emby.media/community/topic/75751-trakt-history-being-removed-multiple-plays
- Infuse scrobbler desligado: https://community.firecore.com/t/bug-show-marked-as-watched-is-added-to-trakt-history-while-scrobbler-off/32526.md
- Changelog trakt-scrobbler: https://data.safetycli.com/packages/pypi/trakt-scrobbler/changelog?page=4

Código do projeto consultado: `supabase/esquema-atual.sql`, `supabase/politicas-atuais.sql`, `supabase/integridade.sql`, `app-react/src/lib/fila.js`, `app-react/src/lib/sessaoLeitura.js`, `app-react/src/lib/capitulo-em-voo.js`, `app-react/src/lib/janelinha.js`, `app-react/src/services/statsService.js`, `app-react/src/store/estanteSlice.js`, `app-mobile/src/nucleo/fila-regras.ts`, `app-mobile/src/nucleo/releitura.ts`, `app-mobile/src/nucleo/sessaoLeitura.ts`, `app-mobile/src/sync/fila.ts`, `app-mobile/src/sync/enviar.ts`, `app-mobile/src/recursos/estante/repositorio.ts`, `app-mobile/src/recursos/sessao/`.
