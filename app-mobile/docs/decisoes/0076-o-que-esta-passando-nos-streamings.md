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
diz isso antes de mandar a pessoa aos Ajustes.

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

**O episódio sem a série: o título conferido no catálogo.** A Netflix
publica "T1:E3 - Título" sem a série, e o Crunchyroll só o título. O TMDB
não busca por título de episódio, então a conferência vai pelo outro lado:
para cada série, anime ou dorama "Vendo" da estante (até oito; as que a
pessoa já escolheu para aquele app primeiro, depois a que está no
episódio de antes deste), a lista de episódios da temporada, em pt-BR e em
inglês, pela `buscar-tmdb` (modo novo: `serie` + `temporada`). O id da
série é o do vínculo do catálogo, ou o da busca pelo nome com título
confiável. É aquela obra quando o episódio de mesmo número tem o mesmo
título (`normalizar`); sem o número (Crunchyroll), quando um único
episódio tem o título — e o número vem dali. O id fica no cache do
aparelho por 30 dias (7 quando não há), a lista por 2 (série no ar ganha
episódio); falha não entra no cache. O núcleo (`casarComEstante.ts`) diz
quais obras conferir, como conferir e o que vale no fim; a ida ao TMDB
mora em `recursos/assistindo/peloEpisodio.ts`, injetada.

Nada batendo, o cartão pergunta: "Na Netflix: "Título", T1:E3 — o que
é?", com as séries, animes e doramas da estante (os "Vendo" primeiro) e
uma busca por nome. A resposta fica guardada por conta e por app (as
cinco últimas), e os próximos episódios desse app conferem aquela obra
primeiro. Quando o catálogo não pode conferir (série sem tradução, fora
do ar, função ainda não publicada), a última escolhida casa sozinha,
marcada "você escolheu antes"; quando o catálogo DESMENTE (o episódio
deste número tem outro título), ela não casa e a pergunta volta. "Não é
esta obra?" reabre a pergunta em qualquer casamento por episódio; "Agora
não" a esconde. Marcar continua sendo o toque de sempre.

O texto das notificações não é lido, nem o da Netflix, que traz o nome
da série: o ouvinte não lê notificação nenhuma, e a permissão é sensível
na Play Store. O filme segue casando pelo nome.

## O que fica para depois

- Acompanhar sem depender da tela (hoje só com `/assistindo` montada e o
  processo vivo), e se o limite de 80% fica fixo ou vira ajuste. Marcar
  sozinho, sem o toque, só depois disso. Depende das decisões abertas no
  documento de validação do visto automático.
- O HBO Max não publica temporada nem número: o número poderia vir da
  lista de episódios da série, pelo título, como no Crunchyroll.
- A conferência pelo título precisa da `buscar-tmdb` publicada com o modo
  `serie` + `temporada`; antes disso, o cartão pergunta (e a escolha
  lembrada casa sozinha).
- A Play Store trata o acesso a notificações como permissão sensível; a
  justificativa precisa estar pronta antes de um build de loja.
- Texto final da tela. A entrada já existe: Conta → Streamings → Assistindo
  agora, só no Android.
