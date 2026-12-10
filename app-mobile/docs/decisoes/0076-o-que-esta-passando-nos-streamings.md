# 0076 — O que está passando nos streamings

Data: 2026-12-06
Situação: proposta — ler, mostrar e marcar na estante com um toque; acompanhar sem a tela fica para depois

## Contexto

O visto automático de episódio precisa saber o que a pessoa está assistindo
fora do app. No Android, todo player publica uma _sessão de mídia_
(`MediaSession`): estado, posição e um pacote de textos (metadata). No iOS
não existe API pública que leia a sessão de outro app — o recurso é só
Android.

Antes de escrever código, o que cada streaming publica foi medido num
Galaxy S25 Ultra com `adb shell dumpsys media_session` (tocando, pausado,
depois de avançar a barra, no próximo episódio e em segundo plano):

| app         | o que aparece                                     | série | temporada | episódio | posição         | próximo ep.               |
| ----------- | ------------------------------------------------- | ----- | --------- | -------- | --------------- | ------------------------- |
| Netflix     | `Um Jogo de Fé` · `T1:E1 - Um Jogo de Fé`         | não   | sim       | sim      | sim, por evento | metadata troca, posição 0 |
| HBO Max     | `Episódio 1` · `Masterchef: Profissionais Brasil` | sim   | não       | sim      | sim             | metadata troca            |
| Disney+     | `Cavaleiro da Lua`                                | sim   | não       | não      | sim             | só a posição volta a 0    |
| Crunchyroll | `Episódio 11`                                     | não   | não       | sim      | sim             | não testado               |

O `dumpsys` mostra só três textos; os apps publicam mais chaves. Com o
módulo instalado no mesmo aparelho, a leitura chave por chave mudou o
quadro — o Disney+ publica o episódio, e todos publicam a duração:

| app         | chaves de texto                                                                                                                  | série | T / E | título do ep. | duração |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------- | ----- | ----- | ------------- | ------- |
| Netflix     | `TITLE`/`DISPLAY_TITLE` "Piloto", `DISPLAY_SUBTITLE` "T1:E1 - Piloto"                                                            | não   | sim   | sim           | sim     |
| HBO Max     | `TITLE`/`DISPLAY_TITLE` "Velhos Conhecidos", `DISPLAY_SUBTITLE` "A Glória Eterna", URIs de arte, `MEDIA_ID` vazio                | sim   | não   | sim           | sim     |
| Disney+     | `TITLE` "Cavaleiro da Lua", `DISPLAY_SUBTITLE` "T1:E2 Invoque o Traje"                                                           | sim   | sim   | sim           | sim     |
| Crunchyroll | `TITLE`/`DISPLAY_TITLE` "Gerente Oji e as coisas fofinhas", `MEDIA_ID` "GE00385447PTBR", `ARTIST` e `DISPLAY_DESCRIPTION` vazios | não   | não   | sim           | sim     |

No HBO Max, quando o episódio não tem nome, o título vem genérico
("Episódio 1") e aí o número sai dele.

Filmes, lidos no mesmo aparelho:

| app         | filme               | o que publica                                                       | o que separa de episódio  |
| ----------- | ------------------- | ------------------------------------------------------------------- | ------------------------- |
| Netflix     | Gigantes de aço     | `TITLE`/`DISPLAY_TITLE`, `DURATION`                                 | sem `DISPLAY_SUBTITLE`    |
| HBO Max     | Duna                | `TITLE`/`DISPLAY_TITLE`, `DURATION`, URIs, `DISPLAY_SUBTITLE` vazio | `DISPLAY_SUBTITLE` vazio  |
| Disney+     | Esqueceram de Mim   | `TITLE`, `DURATION`                                                 | sem `DISPLAY_SUBTITLE`    |
| Crunchyroll | Jujutsu Kaisen Zero | `TITLE`/`DISPLAY_TITLE`, `MEDIA_ID` "GJWU2382X", `DURATION`         | nada: igual a um episódio |

Nos três primeiros, todo episódio traz o `DISPLAY_SUBTITLE` (a temporada e
o número, ou a série), e todo filme vem sem ele: o núcleo entrega
`tipo: "filme"` com o nome em `filme`, e série e episódio ficam `null`. O
Crunchyroll publica o filme do mesmo jeito que um episódio — o catálogo
dele trata o filme como "série de 1 temporada, 1 episódio" —, então lá o
`tipo` fica `null` até casar com o catálogo. Anime não é um caso à parte:
no Crunchyroll é o episódio de sempre; na Netflix e nos outros, um anime
publica igual a qualquer série.

O `TITLE` muda de sentido de app para app: é a série no Disney+ e o título
do episódio nos outros três. Por isso a ordem em que o núcleo procura a
série é por app, e o `TITLE` só entra nela no Disney+. O Crunchyroll é o
único que publica um id do episódio (`MEDIA_ID`); o núcleo o entrega como
`idNoStreaming`, para casar depois.

## A decisão

**Um módulo Expo local, `modules/sessoes-de-midia`, só Android.** Kotlin,
autolinkado pelo Expo a partir de `modules/`. Ele não entra no `android/`
gerado, então o fluxo gerenciado do ADR 0005 continua valendo: o
`prebuild` regenera o nativo e o módulo vem junto, sem pasta nativa
versionada.

**O acesso a notificações é a porta, e nada mais.** O Android só entrega
as sessões de outros apps a quem tem um `NotificationListenerService` com
o acesso concedido pela pessoa em Ajustes. O serviço (`OuvinteDeMidia`)
existe vazio: não lê, não guarda e não repassa notificação nenhuma. A tela
diz isso antes de mandar a pessoa aos Ajustes. (Revisto na Fase 6: só a
notificação do player dos streamings da lista é aberta.)

**O nativo filtra; o JS nunca vê o que não é streaming.** O sistema devolve
as sessões de todos os apps de mídia. O módulo descarta, no Kotlin, toda
sessão cujo pacote não esteja na lista que o JS passa — e a lista é uma
só, `STREAMINGS` em `nucleo/assistindo.ts`. Música e podcast não chegam ao
JavaScript.

**O nativo entrega em bruto; o núcleo interpreta.** `nucleo/assistindo.ts`
é puro e testado com os textos medidos. Cada campo pode faltar e o núcleo
não inventa: série, temporada, episódio, título do episódio, duração e
fração são `null` quando o app não diz.

**A posição é derivada.** A Netflix só publica a posição em cada evento;
a posição de agora é `posição + (agora − atualizadoEm) × velocidade`, no
relógio desde o boot que o próprio módulo lê junto.

**A tela mostra o bruto nesta fase.** `app/assistindo.tsx` (rota
`/assistindo`, sem entrada no menu ainda) mostra a leitura interpretada e
as chaves cruas. É com ela que se confere, no aparelho, em que chave cada
app põe a série — e os testes são ajustados com as chaves reais.

**Quando um episódio conta como assistido.** `nucleo/episodioAssistido.ts`
recebe as leituras em sequência e aponta o episódio quando duas coisas
valem juntas: a posição chegou a 80% da duração, e um quarto da duração
foi assistido de verdade. O tempo assistido entre duas leituras é o menor
entre o que o relógio andou e o que a posição andou — pausar, avançar a
barra ou voltar não somam. Continuar de onde parou conta. Sem duração,
nunca conta. O episódio é identificado pelo `MEDIA_ID` quando há, senão
por tudo o que o app publicou. Só soma o intervalo que começou tocando: o
trecho que termina numa pausa conta, e avançar a barra pausado e dar play
não. A tela mostra os apontados numa lista; nada é gravado.

Testado no aparelho com o Crunchyroll: retomado em 1:06, avançado pela
barra até 13:05 e assistido até 19:51 (84%) com o Estanty em segundo plano
na tela `/assistindo`. O episódio foi apontado com 6:05 assistidos; os
doze minutos pulados não contaram. Os streamings pausam quando saem da
frente, então a leitura precisa acontecer em segundo plano — e acontece,
enquanto o processo do Estanty está vivo.

**Em que obra da estante cai.** `nucleo/casarComEstante.ts` casa o que
toca com uma obra pelo nome junto do tipo, como o índice da estante: o
filme entre os filmes; a série entre série, anime e dorama. Netflix e
Crunchyroll não publicam o nome da obra, então não casam (o título do
Crunchyroll só é tentado contra filmes e animes, porque o app publica o
filme igual a um episódio). Duas obras do mesmo nome: a da temporada que
toca ganha; sem como escolher, a tela diz quantas são. O número do
episódio é o da obra: a obra que é uma temporada conta de 1, e a corrida
usa o mapa das temporadas. O cartão diz se está na estante, em que
episódio, ou por que não dá para achar.

**Marcar é um toque, e tem desfazer.** Nada grava sozinho. Quando há o que
andar, o cartão mostra "Marcar o ep. N" — forte depois que o episódio
contou, discreto antes (quem viu em outro lugar). O episódio anda pelo
mesmo `avancar` do +, com as regras de fim e a leitura entrando na meta
da semana; pular episódios anda a diferença de uma vez. O filme vai para
"Finalizado" pela porta única de status. O aviso que sai tem "Desfazer":
o episódio volta pelo mesmo caminho (o − desconta da semana); a obra que
finalizou e o filme voltam ao status, ao capítulo e às datas de antes. Os
"Contados agora" também trazem o botão, porque o app costuma já estar no
episódio seguinte quando o anterior conta. "Já está", "sem número" e o
filme já visto não oferecem nada.

## Evolução implementada (Fases 1 a 4)

- **Fase 1 (Núcleo e contagem):**
  - Estados `4` (`FAST_FORWARDING`) e `5` (`REWINDING`) passaram para `"buscando"`, impedindo extrapolação indevida de `posicaoAgora` e soma falsa de tempo assistido.
  - `episodioAssistido.ts` passou a fechar e projetar o último intervalo tocando quando ocorre autoplay para o próximo episódio ou fechamento do player, suportar velocidade `0.5x–2x` e aplicar limiar de `88%` para filmes (ou vídeos ≥ 75 min), mantendo `80%` para episódios.
  - Relógio monotônico consistente (`criarRelogioMonotonico`) sem misturar `Date.now()` com `elapsedRealtime`.
  - `casarComEstante.ts` passou a tratar filme do Crunchyroll (`obra.tipo === "filme"`), obras finalizadas (`avanco.tipo === "travada"`), normalização de sufixos de catálogo (`(Dublado)`, `(Versão Estendida)`, `(Director's Cut)`, `[4K]`, `[HD]`), rótulo explícito ao pular episódios (`+N`) e promoção de `Fila`/`Em pausa` → `Lendo` com desfazer completo.
- **Fase 2 (Contexto global, SQLite local e fluxos de UX):**
  - Tabelas locais `assistindo_progresso` (TTL 48h), `assistindo_vistos` (fila pendente/marcado/dispensado, limpeza > 7 dias) e `assistindo_vinculos` em `recursos/assistindo/repositorio.ts`.
  - `ProvedorDeAssistindo` em `app/_layout.tsx` mantém o monitoramento vivo em todo o app e alimenta `BannerAssistindo` na Home e na Estante (1 toque + Desfazer).
  - Fechados os 3 fluxos em `/assistindo`: escolha direta quando há várias obras com o mesmo nome, botão "Adicionar à estante" pré-preenchendo `/obra/nova` sem apagar rascunho de outra obra, e seletor de vínculo manual com sugestão automática do episódio seguinte em até 60 min (`sessao-anterior`).
- **Fase 3 (Catálogo TMDB e títulos alternativos):**
  - `supabase/functions/buscar-tmdb/index.ts` ganhou modo temporada (`tmdbId` + `temporada`, GET e POST) com cache de 12h.
  - Cache local `midias_aliases` e `catalogo_episodios` (TTL 7 dias) populado apenas para obras em `Lendo` (`serie`, `anime`, `dorama`) com `tmdb_id`.
  - `nucleo/casarPorCatalogo.ts` (puro) resolve HBO Max (número pelo título do episódio), Netflix (série por T/E + título com desempate por duração ±3 min) e Crunchyroll (vínculo por `idNoStreaming` e catálogo de animes em `Lendo` com validação de duração).
- **Fase 4 (Segundo plano nativo no Android):**
  - `MonitorDeSessoes.kt` concentra o `OnActiveSessionsChangedListener` e `MediaController.Callback`, conectado pelo `OuvinteDeMidia.kt` (`onNotificationPosted` e `onNotificationRemoved` continuam `= Unit`).
  - Opt-in explícito ("Acompanhar em segundo plano", desligado por padrão) em `/assistindo`, gravando eventos `EpisodioVistoBruto` em `SharedPreferences` e enviando notificação local no canal `"assistindo-concluido"` com deep link `estanty://assistindo`. Ao abrir o app, `drenarVistosEmSegundoPlano()` passa tudo por `interpretar()` e grava em `assistindo_vistos`.

- **Fase 5 (Preenchimento automático com Desfazer e pop-up para obra fora da estante):**
  - Quando um episódio ou filme concluído casa com uma obra da estante (`situacao === "casou"` e `gravacaoDe` válido), `ProvedorDeAssistindo` atualiza o progresso automaticamente (ligado por padrão, com opção de desligar em `/assistindo` persistida em `assistindo_preferencias`).
  - O aviso com **Desfazer** aparece tanto em `/assistindo` quanto no `BannerAssistindo` (Home/Estante), e desfazer nunca remarca o mesmo episódio automaticamente.
  - O Estágio 2 sob demanda (TMDB) também roda para `vistosPendentes`, garantindo que episódios concluídos em segundo plano no HBO Max ou Netflix sejam resolvidos e marcados automaticamente ao abrir o app.
  - Quando o filme ou série finalizado não está na estante (`situacao === "fora-da-estante"`), `PopupForaDaEstante` no layout raiz abre um pop-up ao entrar no app oferecendo adicionar a obra direto em `/obra/nova` já pré-preenchida (como `finalizado` para filmes, ou `lendo` com o episódio concluído para séries).

- **Fase 6 (a série sem a pessoa dizer):**
  - O módulo nativo junta à metadata, com o prefixo `estanty.`, o que a sessão publica fora da `MediaMetadata` — `FILA_TITULO` (`queueTitle`), `FILA_ITEM_TITULO`/`FILA_ITEM_SUBTITULO` (o item ativo da fila) e `EXTRA.<chave>` (só chaves de extras cujo nome fala de série ou programa) — e a notificação do **player** do streaming: `NOTIFICACAO_TITULO`, `NOTIFICACAO_TEXTO` e `NOTIFICACAO_SUBTEXTO`.
  - **Mudança na regra de privacidade desta ADR:** o `OuvinteDeMidia` deixa de ser vazio. Ele abre apenas a notificação que traz `EXTRA_MEDIA_SESSION` (a do player) de um pacote da lista `STREAMINGS`, e dela só título, texto e subtexto, em memória, junto da sessão. Qualquer outra notificação é descartada sem ser aberta. As duas telas de `/assistindo` dizem isso.
  - `interpretar()` só usa essas fontes depois das chaves medidas: elas não podem ser o título do episódio, o `TITLE` (fora do Disney+), o nome do app nem texto de interface ("Toque para…", "Reproduzindo…"); num texto como `Série: T1:E3 Título`, a série é o que vem antes da marca do episódio. Todas aparecem em "Ver o que o app publicou", para conferir no aparelho em qual porta cada app põe a série.
  - Netflix sem título que bata com o TMDB: `resolverPorContinuidade` aceita (como `catalogo-provavel`, com toque no banner) quando o `T:E` tocado é exatamente o próximo episódio de UMA série em "Lendo", o catálogo tem esse episódio e a duração não desmente (±3 min).

- **Fase 7 (o índice global deixa de depender de alguém ter baixado antes):**
  - `semear-episodios` (Edge Function, `x-cron-secret`; lógica em `supabase/functions/_compartilhado/semeadura.ts`) enche `midias_episodios` pelo `/discover/tv` do TMDB filtrado por provedor no Brasil (Netflix 8, HBO Max 1899|384, Disney+ 337, Crunchyroll 283), 10 páginas de cada. Uma fatia por chamada, a fatia sai da hora, e só baixa a temporada que não está no índice ou venceu (45 dias; a última de série em produção, 3). Agendamento em `supabase/README.md`; a primeira carga pelo fluxo "Semear índice de episódios".
  - Busca reversa por título **parecido**: `buscar_episodio_reverso_aproximado` (`pg_trgm`, `supabase/midias-episodios-aproximada.sql`), só com temporada e episódio, chamada pela `buscar-tmdb` quando o exato não acha. Cada candidato traz a `semelhanca`; `avaliarCandidatosGlobais` só o aceita com semelhança ≥ 0,4, a duração batendo (±2 min) dos dois lados, título não genérico e uma série só, e o Trakt ainda é perguntado (o exato confirmado por ele ganha do parecido).

- **Fase 8 (anime em lançamento com título provisório no TMDB):**
  - Medido no uso (dez/2026): Overgeared no ep. 10, tocando o 11 na Crunchyroll. O TMDB tinha o ep. 11 como "Episódio 11" em pt-BR ("Cursed Pope" em en-US); a Crunchyroll já mostrava o título traduzido. Nenhum título bate, e em anime a duração (24 min em todos) não desempata.
  - Quando o episódio esperado (`chapter + 1`) de UM anime em "Lendo" ainda tem o título provisório no catálogo (`ehTituloGenerico` no pt-BR) e a duração bate (±2 min), o app sugere esse episódio como `catalogo-provavel` (toque no banner). Vale sem a série (`resolverCrunchyroll`, depois do exato e do aproximado) e com a série sem número (`resolverEpisodioDaObra`, nível 3b). Título já traduzido que não bate, dois animes candidatos, obra no último episódio ou só na fila: não sugere.

  - Medido em seguida ("Ver o que o app publicou", mesmo episódio): a própria Crunchyroll publica `TITLE` e `DISPLAY_TITLE` "Episódio 11", `MEDIA_ID` e `DURATION` — sem série, temporada nem título traduzido, e nada na notificação. O núcleo lê o episódio 11 sem título. `resolverPeloProximoNumero` aceita quando esse número é exatamente o próximo (`chapter + 1`) de UM anime em "Lendo" que não terminou; com o episódio no catálogo, a duração não pode desmentir (±3 min). Dois animes no mesmo ponto: `varias`, a pessoa escolhe. Funciona sem catálogo (anime do AniList ainda sem id do TMDB). `podeBuscarEpisodioNoCatalogo` passa a buscar o catálogo também nesse caso.

  - Medido em seguida (dez/2026): Solo Leveling na Crunchyroll, título "Parece que você ainda não percebeu", e o app perguntava "2 obras com esse nome na estante". O AniList separa cada temporada numa obra ("Solo Leveling", 12 eps; "Solo Leveling Season 2 -Arise from the Shadow-", 13), as duas com o mesmo TMDB (127532), que publica tudo numa temporada só: o episódio é o T1:E14 de lá, o 2º da Season 2. Agora, quando há mais de um anime da estante com o mesmo TMDB, o episódio vai para a parte onde cai: a ordem das partes sai do nome (`temporadaDoNome`: "Season 2", "2nd Season", "2ª Temporada", "Temporada 2", "S2"; sem marca, a primeira) ou da temporada gravada; a partir da parte com a temporada do TMDB, o número passa adiante enquanto excede o total da parte (14 − 12 = ep. 2 da Season 2). Quando o TMDB separa as temporadas (Frieren T2), cai direto na parte certa. Contam todas as partes da estante, não só as em "Lendo" (a primeira normalmente já está finalizada). Partes sem ordem entre si (nenhuma marca no nome, como os cours de Bleach TYBW; "Part 2" e "Cour 2" não contam), total desconhecido de uma parte do caminho ou episódio além de todas: fica como antes, e o app pergunta.

  - Medido em seguida (dez/2026): Frieren T2 em "Em pausa" no ep. 2, tocando o 3 na Crunchyroll ("Algum lugar de que ela gostaria", 24 min), e o app sugeriu o ep. 11 do Overgeared. Duas causas: o catálogo local só baixava episódios de obras em "Lendo", então o título do Frieren não batia em nada; e o palpite do próximo episódio com título provisório (`resolverCrunchyrollProximo`) aceitava qualquer título que não batesse. Agora `sincronizarCatalogoLocal` baixa também as obras em "Em pausa" (depois das em "Lendo", com os mesmos limites por ciclo), e o palpite só vale quando todo anime em "Lendo" ou "Em pausa" tem episódios no catálogo: um sem catálogo pode ser o dono do título, e aí o app não chuta.

  - Validado em seguida contra uma estante real (22 animes) e os episódios reais do TMDB (`src/testes/estanteRealCrunchyroll.test.ts`, com o catálogo de 09/12/2026 em `src/testes/dados/`). O que os dados mostraram, e o que mudou:
    - O TMDB junta as temporadas de anime na T1 (Frieren: 28 + 10 = 38; Re:ZERO: 25 + 25 + 16 + 19 = 85; Solo Leveling: 12 + 13), e o AniList as grava como obras com temporada (T2, T4). O Frieren T2 ep. 3 é o T1:E31 de lá. Obra de anime com temporada gravada passa a baixar também a T1 do TMDB (`temporadasParaCache`), e o encadeamento das partes vale também para elas: a ordem vem da temporada gravada, e o par só é descartado quando não há como encadear.
    - A busca do TMDB pelo nome do AniList com "Season 2" volta vazia (Frieren). Ela passa a usar `nomeBaseDaSerie` (o nome até a marca de temporada: "Solo Leveling Season 2 -Arise from the Shadow-" → "Solo Leveling"), e quem ficou sem id tenta de novo em 1 dia, e não em 30.
    - A primeira temporada, já finalizada, não tem o TMDB resolvido (só "Lendo" e "Em pausa" têm). As partes da mesma série são também as com o mesmo `nomeBaseDaSerie`.
    - Anime sem temporada nem mapa casado com a T2+ do TMDB ("BLEACH: Thousand-Year Blood War" é a T2 do "Bleach") conta o episódio nele mesmo quando cabe no total; antes ficava sem número.
    - Limite que fica: com todo anime acompanhado no catálogo e um com o próximo título ainda provisório, um título que não bate em nada (anime fora da estante) vira a sugestão desse anime — sempre com a pergunta no banner, nunca marcado sozinho.

  - Medido em seguida (dez/2026): O Mentalista na Netflix, E13 pedindo o toque. A Netflix tem tradução própria dos títulos (E12 "Vítimas inocentes", E13 "O quadro", E14 "Casanova escarlate"; no TMDB, "Rum Vermelho", "Pinte de Vermelho", "Carmesim Casanova"), então o título quase nunca bate e o app acha pelo próximo episódio (`resolverPorContinuidade`), que é sugestão. `continuaUmaSessao` (núcleo) faz a sugestão marcar sozinha quando continua uma sessão: o episódio anterior da MESMA obra foi contado do MESMO streaming nas últimas 12 h, o avanço é exatamente o próximo, e o streaming publicou o número (T:E, ou só o episódio na Crunchyroll). O palpite pelo título provisório, sem número, continua pedindo o toque. O primeiro episódio de uma sessão ainda pede o toque; dali em diante, a sessão segue sozinha.
    - Validado nos quatro streamings com o formato real de cada um e os episódios reais do TMDB (`src/testes/sessaoNosStreamings.test.ts`): Netflix (o Mentalista, E13 marca sozinho; sem o E12, de outro streaming ou pulando um episódio, pede); Disney+ e HBO Max com título que bate já marcavam sozinhos e nada muda; HBO Max sem número não usa a sessão; Crunchyroll só com o número marca, e o palpite pelo título provisório continua pedindo. Limite medido: na Netflix, que não publica a série, outra série fora da estante no mesmo T:E e com duração parecida (±3 min), dentro das 12 h, é lida como a da sessão — e marca, com o Desfazer no aviso. A janela é de 12 h por isso.

  - Medido no APK seguinte (dez/2026): o Frieren T2 continuava sem catálogo. O app antigo tinha pesquisado o nome com "Season 2", guardado o "não achei" (`catalogo_tmdb_obras` com `tmdb_id` nulo), e o app novo o respeitava por 24 h. A linha passa a guardar o `termo` pesquisado (coluna nova, migração em `preparar`), e um "não achei" só vale para o mesmo termo: se a busca muda, pesquisa de novo na hora.

  - Medido em seguida (dez/2026): O Mentalista com o E9 a E13 marcados da Netflix, e o E14 e o E15 ficaram "Não está na sua estante" — o E14 lido como da série "T1", o E15 como da série "Casanova escarlate". Duas causas nas fontes da Fase 6: num texto da notificação como `T1:E14 Casanova escarlate`, o `:E14` de dentro fazia do "T1" a série (agora a marca que vem primeiro decide, e a temporada sozinha — "T1", "S2", "Temporada 1" — nunca é série); e a notificação da Netflix ainda trazia o título do episódio anterior quando o próximo começou. Para o segundo não há regra de texto segura, então o casamento ganhou uma segunda chance: série que não bate em nada da estante, mas com temporada e episódio, passa pelo caminho do T:E (catálogo e continuidade das obras da estante). Achou, casa; não achou, fica o "não está na estante" de antes. Validado em `src/testes/sessaoNosStreamings.test.ts`.

## O que fica para depois

- **Novos streamings (medição real obrigatória antes de ativar em `STREAMINGS`):**
  - Prime Video (`com.amazon.avod.thirdpartyclient`)
  - Globoplay (`com.globo.globotv`)
  - Stremio (`com.stremio.one`)
  - Apple TV / Paramount+ (confirmar package name exato da Play Store BR)
  - Para cada novo app, coletar as chaves reais via "Ver o que o app publicou" / `adb shell dumpsys media_session` em aparelho físico e incluir ao menos 2 fixtures reais (1 episódio + 1 filme) em `src/testes/assistindo.test.ts` antes de ativá-lo.
- Revisão final da justificativa da permissão `BIND_NOTIFICATION_LISTENER_SERVICE` no console da Google Play Store antes do build de loja.

## Complemento: o banner com a capa (Fase 3, passo 5, 10/12)

- **O banner mostra a capa da obra**, em 44×64, à esquerda do texto. Ela
  fica fora do leitor de tela, porque o nome já está na frase.
- **Uma faixa verde de 4 à esquerda**, por dentro da borda verde: a mesma
  linguagem da faixa do aviso do formulário.
- **"STREAMING · ASSISTIDO" em verde**, no `rotulo` (11, negrito, caixa
  alta). O contraste é de 4,84 no claro e 7,31 no escuro, sobre a
  superfície. O texto continua "Crunchyroll · Assistido"; só o desenho
  vira caixa alta.
- **A frase vai até 3 linhas**, que cabem ao lado da capa. Em 320, um nome
  muito longo ainda corta o episódio, como já cortava antes.
- **O × e o "Ver todos" respondem ao toque**, com o fundo numa `View` de
  dentro. O × continua com 40 e o `hitSlop` de 8, e os nomes acessíveis
  não mudam.
- **Sem o quadradinho verde da proposta:** o verde já está na borda, na
  faixa e no rótulo.

### Testes

`assistindo-tela.test.tsx`: a capa da obra certa e fora do leitor de
tela, a faixa, o rótulo em verde, as 3 linhas, o × com 40 e 8 de folga, e
o "Ver todos" com 48.

## Complemento: o vazio e o pedido de acesso (Fase 4, passo 5, 10/12)

- **Sem nada tocando, a tela mostra a caixa tracejada da `CaixaVazia`**
  (borda de 2 tracejada na tinta a 40%, canto grande), com a TV, "Nada
  tocando agora" e, embaixo, os quatro streamings em selos fixos (borda
  fina em `linha`, fundo `surface2`, canto pequeno). A frase ficou curta,
  "Dê play num destes e o episódio aparece aqui.", porque os nomes já
  estão nos selos. A caixa é um elemento só para o leitor de tela, com a
  frase inteira e os quatro nomes. Em 320, o Crunchyroll desce para a
  segunda linha.
- **O pedido de acesso vira um `Cartao`** com a faixa vermelha de 4 à
  esquerda e a TV vermelha de 22 ao lado da frase principal. A nota de
  privacidade fica numa caixa `surface2` de canto pequeno, antes de "Abrir
  os Ajustes". O texto não mudou.

### Testes

`assistindo-tela.test.tsx`: a caixa tracejada, os quatro selos e os nomes
no rótulo do leitor de tela; a faixa vermelha, a nota em `surface2` e o
botão dentro do cartão.
