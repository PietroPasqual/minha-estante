# 0076 — O que está passando nos streamings

Data: 2026-12-06
Situação: proposta — primeira fase (ler e mostrar); gravar na estante fica para depois

## Contexto

O visto automático de episódio precisa saber o que a pessoa está assistindo
fora do app. No Android, todo player publica uma *sessão de mídia*
(`MediaSession`): estado, posição e um pacote de textos (metadata). No iOS
não existe API pública que leia a sessão de outro app — o recurso é só
Android.

Antes de escrever código, o que cada streaming publica foi medido num
Galaxy S25 Ultra com `adb shell dumpsys media_session` (tocando, pausado,
depois de avançar a barra, no próximo episódio e em segundo plano):

| app | o que aparece | série | temporada | episódio | posição | próximo ep. |
| --- | --- | --- | --- | --- | --- | --- |
| Netflix | `Um Jogo de Fé` · `T1:E1 - Um Jogo de Fé` | não | sim | sim | sim, por evento | metadata troca, posição 0 |
| HBO Max | `Episódio 1` · `Masterchef: Profissionais Brasil` | sim | não | sim | sim | metadata troca |
| Disney+ | `Cavaleiro da Lua` | sim | não | não | sim | só a posição volta a 0 |
| Crunchyroll | `Episódio 11` | não | não | sim | sim | não testado |

O `dumpsys` mostra só três textos; os apps publicam mais chaves. Com o
módulo instalado no mesmo aparelho, a leitura chave por chave mudou o
quadro — o Disney+ publica o episódio, e todos publicam a duração:

| app | chaves de texto | série | T / E | título do ep. | duração |
| --- | --- | --- | --- | --- | --- |
| Netflix | `TITLE`/`DISPLAY_TITLE` "Piloto", `DISPLAY_SUBTITLE` "T1:E1 - Piloto" | não | sim | sim | sim |
| HBO Max | `TITLE`/`DISPLAY_TITLE` "Velhos Conhecidos", `DISPLAY_SUBTITLE` "A Glória Eterna", URIs de arte, `MEDIA_ID` vazio | sim | não | sim | sim |
| Disney+ | `TITLE` "Cavaleiro da Lua", `DISPLAY_SUBTITLE` "T1:E2 Invoque o Traje" | sim | sim | sim | sim |
| Crunchyroll | não lido pelo módulo ainda | — | — | — | — |

No HBO Max, quando o episódio não tem nome, o título vem genérico
("Episódio 1") e aí o número sai dele.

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

## O que fica para depois

- Gravar na estante: casar a série com uma obra, o limite do "visto"
  (80% da duração, quando ela vier) e a troca de metadata como fim do
  episódio anterior. Depende das decisões abertas no documento de
  validação do visto automático.
- A Netflix não publica a série, e o HBO Max não publica temporada nem
  número: nos dois, o episódio é casado pelo título, com a série vinda do
  catálogo (Netflix) ou o número vindo da lista de episódios (HBO Max).
- Ler o Crunchyroll com o módulo.
- A Play Store trata o acesso a notificações como permissão sensível; a
  justificativa precisa estar pronta antes de um build de loja.
- Entrada no menu e texto final da tela.
