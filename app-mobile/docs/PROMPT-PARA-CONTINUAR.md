Assuma a continuação do app nativo do Estanty (iOS + Android), em
`app-mobile/`. O trabalho está em andamento: 18 passos planejados — 7 feitos
(um deles, o 10, só no MVP), 6 parciais e 5 não tocados, contados da tabela
de `PROMPT-QUE-FALTA.md` em 01/10. Este prompt substitui o prompt mestre original para os passos que
faltam; o original está descrito em `app-mobile/docs/PROMPT-QUE-FALTA.md`.

Branch de trabalho: `claude/estanty-native-master-prompt-1trv94` (o mesmo
histórico também está em `ccr-d8d2df78-10bwtl`)
Base: **o `main` foi fundido em 01/10, até `02271cb`** — leia as seções 0 a 0.3 do
`CONTINUAR-AQUI.md` antes de tudo.
Projeto Supabase de produção: `minhaEstante` (o ref fica no painel do Supabase e nos segredos do GitHub, não aqui)

## Antes de qualquer coisa, leia dois arquivos

- `app-mobile/docs/CONTINUAR-AQUI.md` — o estado de cada peça, o que foi
  medido no banco em 30/09, o que a sincronização com o `main` achou, quatro
  coisas que as sessões anteriores afirmaram e estavam erradas, e como quase
  todo defeito foi achado.
- `app-mobile/docs/PROMPT-QUE-FALTA.md` — a comparação passo a passo com o
  prompt mestre, o texto literal do que não foi tocado, e a tabela de
  mapeamento entre a numeração dos commits e a do prompt.

**Aviso de numeração:** os commits chamados "Passo 11" a "Passo 15" são, quase
todos, partes do **Passo 9** do prompt; o "Passo 16" é o **5** e o "Passo 17"
é o **16**. Use a numeração do prompt a partir de agora.

## Modo de trabalho

- **Um passo por vez.** Entregue o relatório padrão ao fim de cada passo e
  **pare**. Só avance com aprovação explícita.
- **Traga o `main` no começo de todo passo** (`git fetch origin main && git
  merge origin/main`), regenere os vetores pelo comando do cabeçalho e rode o
  portão. O branch já ficou 20 dias e 189 commits atrás da produção, e os
  dois mecanismos abaixo passaram esse tempo comparando o app com a web de
  outro dia.
- **Diagnóstico antes de código.** Todo passo começa confirmando no código e
  no banco o que ele assume. Documentação, ADR e este prompt podem estar
  errados; **código e banco decidem.** O MCP do Supabase está disponível para
  consultar produção — use-o em vez de supor.
- **Nenhum número herdado.** Contagem de teste, cobertura, tamanho de bundle,
  estado de tabela só entram num relatório se foram medidos naquela execução.
- **Sem comentários em `src/design/tokens.ts`** — decisões vão para ADR em
  `app-mobile/docs/decisoes/`. Os outros arquivos levam comentários
  explicativos no estilo da casa (explicam o *porquê*, não o *quê*).
- **Entregas rodáveis.** Cada passo que produz código termina com algo que
  roda num aparelho, não um esboço.

### Relatório obrigatório ao fim de cada passo

Descobertas · Decisões tomadas · Decisões pendentes (com recomendação) ·
Arquivos alterados · Comandos executados com saída real · Riscos · Rollback ·
Critérios de aceite (atendido / não atendido, com evidência) · Proposta do
próximo passo. E então **pare**.

## Regras invioláveis

1. Nunca `service_role` no app, num repositório ou num log.
2. Nenhum segredo no Git.
3. Nenhum `select("*")` em tabela que possa devolver dado privado ou de
   terceiro; colunas explícitas sempre.
4. Nenhum SQL destrutivo. Nenhum merge, deploy, publicação de função ou envio
   para loja sem aprovação do dono.
5. Erro nunca silenciado. "Salvo offline" só aparece se a gravação local foi
   confirmada.
6. Autorização nunca só no cliente. RLS e Edge Functions decidem.
7. Token, mensagem privada, anotação e e-mail nunca em log, crash report ou
   analytics.
8. Feed, Kanban e UI em inglês estão fora de escopo.
9. Sem WebView, Capacitor, iframe ou PWA embrulhado.
10. Dependência nova só com justificativa de peso, manutenção, licença e
    permissões.
11. Validação real em iOS **e** Android, incluindo um Android fraco.
12. Privacidade, retenção, exclusão e custo são decisões do dono.

## Onde o trabalho acontece

| pasta | regra |
| --- | --- |
| `app-mobile/` | o app novo. É aqui que se trabalha. |
| `app-react/` | **produção** (Cloudflare Pages, estanty.com.br). Só mudança **aditiva e justificada**, sempre com a suíte web inteira verde (`npx vitest run`, ~4 min, 7.132 testes em 30/09). |
| `legacy/` | congelado. Não tocar. |
| `supabase/` | migração nova é **arquivo novo**, aditivo, idempotente, com rollback, registrado em `instalacao/ordem.txt` ou `nao-instala.txt` (o `instalacao-limpa.test.js` cobra isso). |

## Os dois mecanismos que sustentam a qualidade — mantenha os dois

**Vetores gerados, não transcritos.** Toda regra portada da web tem um `.json`
gerado importando a implementação da web, e um gerador `.mjs` versionado ao
lado, com o comando no cabeçalho. Transcrever à mão produziu quase todos os
defeitos achados até aqui. Nunca transcreva uma tabela ou uma regra: gere.

**O SQL do repositório é o oráculo.** `src/testes/sql-do-repo.ts` lê
`supabase/*.sql` em tempo de teste e exige que as colunas e os limites do app
batam com os `create table` e os `check`. Foi assim que caíram sete tabelas
transcritas erradas. Ele lê os arquivos na ordem de `instalacao/ordem.txt`,
porque a última definição de uma restrição é a que vale (ADR 0022).

## O portão

```bash
cd app-mobile && npm run conferir   # lint + prettier + tsc + jest com cobertura
```

Deve estar verde ao fim de todo passo, **numa cópia limpa**. Em 02/10: 2.718
testes em 91 suítes. Desde o Passo 15 o mesmo portão roda no CI
(`.github/workflows/mobile.yml`, ADR 0026), mais o `npm audit`, as versões
do SDK (`npm run sdk`), o teto de tamanho (`npm run orcamento`, depois do
export) e a deriva dos vetores (`npm run vetores`). Mudou uma regra em
`app-react/src/lib`? Rode `npm run vetores` antes do PR. Quando mexer em sync, rode primeiro
`src/testes/sync-do-app.test.ts`: é o único teste que monta o sincronizador do
app contra um servidor que recusa o que o Postgres recusaria.

Para provar que o código chegou ao bundle, `npx expo export --platform ios
--platform android --clear` e procure marcadores no `.hbc` — **nas duas
codificações** (Hermes guarda string acentuada em UTF-16) e **nunca com
marcador de menos de três caracteres**, que dá falso positivo num binário de
3,5 MB.

## O que falta, na numeração do prompt

Detalhe e texto literal em `PROMPT-QUE-FALTA.md`.

- **Passo 7 — fechado em 01/10** (ADR 0023): a estante desce, quatro defeitos
  da subida consertados, status desconhecido tratado, renovação no 401
  portada. Fica um risco anterior: `banco.transacao` não isola transações
  concorrentes.
- **Passo 10 — feito no MVP em 01/10** (ADR 0024): sessão de leitura com
  tempo derivado no SQLite e aviso por notificação local. Adiados: Live
  Activity e contagem viva na notificação. **Pendente do dono:** aceitar o
  Firebase Messaging que o `expo-notifications` traz.
- **Passo 9a — feito em 01/10** (ADR 0027): favoritos, folha de filtros
  (a regra da web portada e conferida por vetor), ordem estável, grade,
  arquivadas fora da Estante/Pilha/Ler, lista virtualizada, `serie` no
  aparelho.
- **Passo 9b — feito em 01/10** (ADR 0028): as regras de fim e recomeço
  da web (teto do total, travas, fim automático com data, Reler) no
  repositório, com desfazer; histórico das vezes que leu; editar nome e
  tags.
- **Passo 9c — feito em 01/10** (ADR 0029): a anotação privada sobe e
  desce por `obras_notas` (dentro da obra na fila, como a web), com a marca
  de perfil desmarcada por padrão; a resenha com spoiler e filtro de
  palavrão; o logger redige `notes` e `texto`.
- **Passo 9d — feito em 01/10** (ADR 0030): pastas na lista e na grade
  (abrir, criar pelo detalhe), o selo de volume e temporada (só leitura) e
  a seleção múltipla com status, favoritar e arquivar em lote, pelas regras
  de fim, numa transação. **O teto de tamanho subiu no `orcamento.json`,
  e o dono aceitou em 01/10 pedindo folga para o que vem: hoje é o medido
  depois do 9e mais 256 KiB (iOS 4.890.000, Android 6.157.000).**
- **Passo 9e — feito em 01/10** (ADR 0031): a Descobrir (busca, Em alta,
  Populares, a ficha da mídia), o botão que adiciona na Fila com o vínculo
  ou leva à obra que já está na estante, o `midia_id` na estante e o
  vínculo ao escolher uma sugestão na Nova obra. Cabe no teto aceito.
- **Passo 9f — feito em 01/10** (ADR 0032): a conferida diária de
  capítulos novos (catálogo compartilhado, MangaDex, AniList e
  MangaUpdates), `pub_status` no aparelho e o selo "🆕 N novos". No máximo
  100 obras por rodada, as mais antigas primeiro. O aviso do sistema fica
  com o Passo 13.
- **Passo 9g — feito em 01/10** (ADR 0033): o "Para você" na Descobrir
  (por gênero no AniList e no TMDB, por obra parecida, com a regra
  explicada, Trocar, dispensar com desfazer e o convite de gêneros). Pende
  do dono: deixar a obra bem avaliada sozinha abrir a seção (hoje, como na
  web, só com gênero — 37 das 43 contas veem o convite).
- **Passo 9h — feito em 01/10** (ADR 0034): a tela "Editar obra" (tipo,
  link, capa por endereço, capítulos, situação, temporada, mapa de volumes,
  tags e pasta), com "Buscar total e capa", "Buscar volumes" e "Vincular ao
  catálogo". O link mora no aparelho e só abre se for endereço.
- **Passo 9i — feito em 01/10** (ADR 0035): importar a lista pública do
  AniList pelo @, com prévia (novas marcadas, as que já estão na estante à
  parte), gravação em blocos pela fila e resumo. O nome vale junto do tipo.
- **Passo 9j — feito em 01/10** (ADR 0036): a Estante pública (Conta →
  Compartilhar): ligar e desligar o link só de leitura, mandá-lo pela folha
  do sistema, gerar um novo com confirmação e o aviso do link antigo. Só
  `perfis_share`, sem fila; o token não vai ao log. **Falta do Passo 9,
  tudo do dono:** capa por câmera ou galeria e o MyAnimeList (dependências
  novas), publicar a pasta (feed e Passo 11), página pública de uma obra.
- **Passo 12a — feito em 02/10** (ADR 0037): as Estatísticas ("Ver
  estatísticas →" na Pilha) — números do topo, oito semanas, seis meses em
  mapa ou colunas, notas, gêneros, ritmo e ano a ano, tudo do aparelho e por
  vetor.
- **Passo 12b — feito em 02/10** (ADR 0038): as conquistas no fim das
  Estatísticas (43, com os ícones da web, a barra do quanto falta e o
  estado "falta conferir" para as que dependem do servidor).
- **Passo 12c — feito em 02/10** (ADR 0039): a tela Perfil (pela Conta), com
  o nível da `estatisticas_publicas`, o título e as insígnias (subir, descer,
  tirar). A linha de `perfis` que não existe (25 de 71 contas) não nasce no
  app — nasceria pública; é decisão do dono.
- **Passo 12d — feito em 02/10** (ADR 0040): a tela Privacidade (pela
  Conta). Ela tem quem vê o perfil, quem vê a estante e se o nível aparece,
  com um resumo "quem vê o quê" por vetor. Lê só do servidor.
  **Os 46 perfis estão públicos** (padrão do banco), o que é decisão do
  dono.
- **Passo 12e — feito em 02/10** (ADR 0041): as anotações no perfil em lote,
  na Privacidade ("Esconder todas" e "Mostrar todas" com o número). O lote
  toma a trava da sincronização e reescreve as edições pendentes na fila.
- **Passo 12f — feito em 02/10** (ADR 0042): Dados e backup, pela Conta.
  Exporta o mesmo `.json` da web: no Android, para a pasta escolhida; no
  iOS, pela folha do sistema. A Precavido abre com o backup feito no
  aparelho. `expo-file-system` declarado (já vinha no Expo); +64,6 KiB,
  sobram 83 KiB.
- **Passo 12g — feito em 02/10** (ADR 0043): importar um backup em Dados e
  backup, com prévia: as regras da web por vetor, os limites do banco
  conferidos antes, a gravação do 9i (entra sem internet) e a volta inteira
  provada (o arquivo entra e sai igual). +24,9 KiB, sobram 58 KiB.
- **Passo 12h — feito em 06/10** (ADR 0044): exportar todos os dados em Dados
  e backup e no passo de cópia da exclusão. É o arquivo de leitura da web
  (20 fontes, por vetor), com colunas explícitas, a RLS decidindo e o
  `incompleto` dizendo o que faltou. +15,6 KiB, sobram 42 KiB.
  - **O audit está barrado pelo `braces`** (aviso alto de 06/10, sem versão
    corrigida): a exceção é decisão do dono.
- **Passo 12i — feito em 06/10** (ADR 0045): a Aparência, pela Conta ("Este
  aparelho"). O tema do sistema, claro ou escuro, muda na hora e fica no
  aparelho (fora da faxina da conta). A splash espera a escolha, e o
  sistema acompanha (`Appearance.setColorScheme`). +7,5 KiB, sobram 35 KiB.
- **Passo 12j — feito em 06/10** (ADR 0046): os Bloqueados, pela Conta
  (Privacidade). Lista e desbloqueia, com pergunta antes e confirmação do
  servidor. O nome não é buscado, porque a RLS de `perfis` esconde o
  bloqueado dos dois lados. +12,0 KiB, sobram 23 KiB.
- **Passo 12k — feito em 06/10** (ADR 0047): o "Sobre", pela Conta. Mostra
  a versão, os Termos, a Política de privacidade e o suporte com link
  (páginas do site, ainda com PREENCHER), e as fontes do catálogo com o
  aviso do TMDB. A tela de entrar liga os dois documentos. +5,4 KiB, sobram
  17 KiB.
  - Falta do Passo 12: as notificações (dependem do Passo 13) e o que pede
    dependência nova (avatar com recorte).
  - De passagem: o ajudante `sumiu` acabou com testes instáveis sob carga.
- **Passo 14a — feito em 06/10** (ADR 0048): zero avisos de lint. Os quatro
  `set-state-in-effect` acabaram (estado inicial certo, guardado com a
  chave da sessão, estado só nos `.then`), a regra voltou a ser erro e o
  lint roda com `--max-warnings 0`. −0,4 KiB, sobram 18 KiB.
  - O vão que as mutações mostraram: a aba Ler e o `useSessaoLeitura` não
    tinham teste de render.
- **Passo 14b — feito em 06/10** (ADR 0049): o `useSessaoLeitura` e a aba
  Ler ganharam teste de render (44 casos, sessão no SQLite em memória). O
  teste achou um defeito: o alerta de encerrar tinha ponto duplo ("+2
  cap.. O progresso") em 5 dos 6 tipos. Corrigido.
- **Passo 14c — feito em 06/10** (ADR 0050): Entrar ganhou teste de render
  (17 casos), que achou dois defeitos repetidos em outras telas. O botão
  ocupado perdia o nome para o leitor de tela (4 botões), e dois toques
  antes de a tela redesenhar mandavam dois pedidos (5 lugares, entre eles
  **apagar a conta**). Os dois foram corrigidos, com a trava por referência
  do ADR 0041.
- **Passo 14d — feito em 06/10** (ADR 0051): a Estante ganhou teste de
  render (28 casos), e as 20 telas agora têm. O teste achou a leitura que
  falha dizendo "Estante vazia" e "0 obras", e o aviso da falha que ficava
  depois de uma leitura boa. Os dois foram corrigidos.
- **Passo 14e — feito em 06/10** (ADR 0052): depois de todo caso de teste
  que desenha alguma coisa, uma varredura confere que todo elemento
  tocável e todo campo de texto têm nome para o leitor de tela. Hoje o app
  está limpo (429 casos); a varredura é a catraca. De passagem, três alvos
  de toque pequenos na Sincronização passaram a 48, 48 e 44.
- **Passo 14f — feito em 06/10** (ADR 0053): o contraste passou a medir as
  cores com transparência (o texto secundário, a dica) e os pares sobre o
  cartão. Todos passam AA; nenhuma cor mudou.
- **Passo 14g — feito em 06/10** (ADR 0054): as três folhas respeitam o
  "reduzir movimento" do sistema, e os seis símbolos em caixa fixa param
  de crescer em 1,5× (o texto de verdade continua sem teto). +1,7 KiB,
  sobram 15 KiB. **Com ele, o Passo 14 sem aparelho acabou.**
- **A versão de teste — 06/10** (ADR 0055): o perfil `teste` do
  `eas.json` e o APK pelo GitHub Actions (`apk-de-teste.yml`; muda-se a
  linha "pedido" para gerar outro). O roteiro do aparelho está em
  `docs/ROTEIRO-DE-VALIDACAO.md`.
- **Passo 16a — feito em 06/10** (ADR 0056): o que o dono viu no primeiro
  APK. O fim das telas ficava atrás da barra do Android, e o "◁" do
  sistema levava o toque das últimas linhas: era o "o Perfil volta de
  tela". A porta da Conta empilhava Contas. Agora há margem embaixo; as
  telas abertas por cima têm "Voltar" e "Início"; a Conta só abre das
  abas; e a barra de abas tem quatro abas de verdade. +2,2 KiB, sobram
  13 KiB. **Ainda não visto no aparelho.**
- **Passo 16b — feito em 07/10** (ADR 0057): o desenho do site no app (o
  cartão, a capa, a Estante, o topo, a barra, o pontilhado, as lombadas).
  **Antes de cada APK, a prévia** (`docs/previa/LEIA.md`): o app no
  navegador, com o código de verdade, para mandar prints ao dono.
  +12,8 KiB; o dono subiu o teto em 07/10 (medido + 256 KiB). O dono viu
  as prévias e pediu ajustes antes do APK.
- **Passo 16c — feito em 07/10** (ADR 0058): o vermelho com sentido. O
  dono leu o Ler vermelho fixo como a aba marcada; agora o vermelho da
  barra é só da aba aberta, e o +1 e o "＋ Fila" são papel com borda, como
  no site. A Descobrir ganhou as molduras do site.
- **Passo 16d — feito em 07/10** (ADR 0059): os ícones do site, traço por
  traço, no lugar dos emojis do sistema (tipos, chama, lupa, lápis,
  setas). A Conta tem um ícone por linha; a barra tem a casa e o globo. Um
  teste compara a geometria com o `Icons.jsx`. Prévias mandadas ao dono;
  **o APK espera o "pode gerar" dele.**
- **Passo 16e — feito em 07/10** (ADR 0060): o Perfil do site — os
  cartões com a alça vermelha pendurada, as quatro caixinhas do topo, a
  sequência, o "Lendo agora", os números dos dois grupos, o diário e as
  favoritas. A pessoa do topo abre o Perfil, com "Perfil |
  Configurações" em cima. **O terceiro APK saiu em 07/10** (run
  37694458139, artefato até 21/10). As molduras do avatar ficaram para
  depois, a pedido do dono.
- **Passo 16f — feito em 08/10** (ADR 0061): o banco depois da queda de
  rede. A corrida que mandava dois `BEGIN` foi corrigida, a leitura tenta
  de novo nos erros passageiros, e a Estante e o Perfil tentam de novo
  sozinhos. A causa exata do que o dono viu não está provada; o próximo
  APK é a prova.
- **Passo 16g — feito em 03/12** (ADR 0062): o estilo do Steely (o app
  da escola do dono) com as cores do site, a pedido dele — o cartão
  chapado, a Space Grotesk, as listas agrupadas, o "+" no meio da barra
  e o botão preso nos formulários, com a marca do Estanty. +83,9 KiB (a
  fonte); sobram 121 KiB. Prévias mandadas ao dono; **o APK espera o
  "pode gerar" dele**, e a pergunta do "+" vermelho no meio da barra.
- **Passo 16h — feito em 04/12** (ADR 0063): a conexão única do banco.
  Os erros de leitura do APK do 16g vinham de abrir o banco várias vezes
  ao mesmo tempo; no Android o embrulho órfão fecha a conexão. Agora
  `src/dados/conexao.ts` abre uma vez só. A Obra e as Recomendadas dizem
  quando não conseguiram ler. **O APK espera o "pode gerar" do dono.**
- **Passo 16i — feito em 04/12** (CONTINUAR 0.42): a conferência de ponta
  a ponta na prévia (20 telas, escuro e claro; 18 fluxos tocados) e
  "Pilha" virou "Home" na barra. Corrigidos: o nome "Adicionar" fora da
  linha, o Sobre fora do estilo das listas e a tela acesa do Ler com
  promessa rejeitada solta.
- **Passo 16j — feito em 04/12** (ADR 0064): o carimbo do site — a
  sombra dura no +1 e no "+" da barra, e a Anton nos títulos das abas,
  para o app lembrar o site e o primeiro desenho.
- **Passo 16k — feito em 04/12** (ADR 0065): os cantos curtos — `raio`
  4/6/8, sem pílula; redondo só o avatar e a estrela da capa.
- **Passo 16l — feito em 04/12** (ADR 0066): as bordas do site (2, na
  tinta) em toda caixa e o avatar quadradinho.
- **Passo 16m — feito em 04/12** (ADR 0067): a foto e as molduras do
  site no avatar — paradas no topo, vivas no Perfil —, com a arte gerada
  do `app-react` numa WebView. Folga do orçamento: 3 KiB.
- **Passo 16n — feito em 04/12** (ADR 0068): as Configurações por
  categorias do site, "Sua conta" (nome, @nick, bio) e "Segurança" (senha,
  outros aparelhos), o Perfil resumido com "ver mais" e a Nova obra
  arrumada. Teto do orçamento subiu com o aval do dono: folga de 256 KiB.
- **Passo 16o — feito em 04/12** (ADR 0069): a tela Personalizar
  (moldura, cor da moldura, cor do perfil e status, gravados na hora), o
  status no Perfil e o "Mais detalhes" da Nova obra. Folga: 224 KiB.
- **Passo 16p — feito em 04/12** (ADR 0067, atualização): molduras
  conferidas site × app pixel a pixel; a parada agora é o SVG parado do
  site. Folga: 183 KiB.
- **Passo 16q — feito em 04/12** (ADR 0067, atualização): a WebView da
  moldura ganha `baseUrl: "about:blank"`; sem ele, o Android não resolvia
  os `url(#…)` da arte (Soneca sem a Kuromi, Orelhas falhando). Falta o APK.
- **Passo 16r — feito em 04/12** (ADR 0067, atualização): a moldura viva
  anda em passos (12/s com `feTurbulence`, 30/s nas outras), e a Nova obra
  oferece as tags que já existem. Folga: 179 KiB. Falta o APK.
- **Passo 16s — feito em 05/12** (ADR 0067, atualização): no Android, o
  que está num `animateTransform` some (a Kuromi da Soneca); o script da
  moldura escreve os movimentos ele mesmo. Folga: 175 KiB. Falta o APK.
- **Passo 8 — fechado em 01/10** (ADR 0025): card da sessão ativa, primeiro
  uso, últimos progressos e lombadas em carrossel. As novidades de capítulo
  ficaram com o catálogo (Passo 9): dependem de portar a conferida da web.
- **Passo 11 — Social e mensagens.** Só depois do Passo 5 aprovado. Feed fora.
- **Passo 12 — Perfil, dados e configurações.** Existem a Conta (sair,
  apagar, estante pública, importar), as Estatísticas, o Perfil, a
  Privacidade, Dados e backup, a Aparência, os Bloqueados e o "Sobre"
  (12a–12k).
- **Passo 13 — Push e deep links.** A tabela `push_nativo` **não existe** no
  banco: a migração `supabase/push-nativo.sql` está pronta e nunca rodou.
- **Passo 14 — Acessibilidade, desempenho e endurecimento.** Rótulos e alvos
  foram cuidados por tela; **nada foi medido.** O que não pede aparelho
  começou no 14a (lint em zero); o resto só faz sentido com aparelho.
- **Passo 15 — CI feito em 01/10** (ADR 0026): `mobile.yml` com audit, lint
  (catraca de 5 avisos, zero desde o 14a), tipos, cobertura com piso,
  versões do SDK, export iOS+Android com teto de tamanho e a deriva dos
  vetores. **Falta build
  nativo e E2E Maestro**, que precisam da conta EAS do dono. Achado
  pendente: o `react-native-reanimated` não é usado por nada (recomendo
  remover).
- **Passo 16 — Lojas.** Ícones, splash, permissões justificadas e perfis de
  build feitos. Falta o resto — e as instruções ao revisor mostrando denúncia
  e bloqueio não podem ser escritas enquanto os dois não existirem.
- **Passo 17 — Entrega.** Tudo está num branch só, e não nas PRs temáticas
  que o prompt pede.
- **Passo 5 — Conformidade (P0, bloqueia loja).** Falta denúncia contextual,
  bloqueio provado, fila de moderação, inventário de dados, retenção de
  `erros` (a política promete 90 dias e não há job; `pg_cron` já está
  instalado), App Privacy, Data Safety, Privacy Manifest, e os 15 marcadores
  `PREENCHER` nas quatro páginas de `app-react/public/`. **O aceite do prompt
  é que o revisor consiga denunciar, bloquear, apagar a conta e achar Termos,
  Privacidade e suporte. Hoje ele só consegue apagar a conta.**

## Catálogo: leia o servidor antes de mexer

A Edge Function **`catalogo-verificado`** e o schema **`interno`** estão no
repositório (vindos do `main`: `supabase/functions/catalogo-verificado/`,
`catalogo-verificado.sql`, `limites-de-uso.sql`, `catalogo-com-fronteira.sql`).
Uma versão anterior deste prompt dizia que não estavam — a busca tinha sido
feita só no branch do app. Desde 24/09 o catálogo **só se escreve pelo
servidor**; leia `catalogo-corte.sql` antes de mexer em catálogo ou `midias`.

## O que depende do dono, e trava a loja

Conta de desenvolvedor Apple e Google (o `bundleIdentifier`
`br.com.estanty.app` foi **inventado** pela sessão anterior e trocar depois de
publicar é impossível na Apple) · as quatro URLs públicas e o e-mail de
suporte com SLA · Team ID da Apple e SHA-256 da chave Android para os
`public/.well-known/` · quem modera e com que prazo · os seis segredos da
sonda de RLS.

## O que recomendo fazer primeiro

O Passo 14 sem aparelho acabou (ADR 0054); o que resta pede aparelho ou
o dono. O teto foi revisto em 07/10 (ADR 0057): 256 KiB de folga. As
prévias dos Passos 16c, 16d e 16e (ADRs 0058 a 0060) foram ao dono: com o
"pode gerar" dele, mude a linha "pedido" do `apk-de-teste.yml`. Leve
também a exceção do `braces`.

Antes de tudo, leve ao dono a exceção do `braces` no audit (ADR 0037 e
0044): sem ela, o job de audit do CI fica vermelho.
Leve ao dono, junto:

- o teto de tamanho;
- os 46 perfis públicos (ADR 0040);
- a criação do perfil pelo app (ADR 0039);
- as seis tabelas fora da exportação (ADR 0044).

Em 01/11, rever as exceções do `npm audit` (ADR 0037): a do `node-forge` e,
se o dono a aceitar, a do `braces`. Se ainda não houver versão corrigida, a
decisão volta ao dono.

## Um item que nunca saiu de "não atendido"

**Nada disso jamais rodou num telefone.** 3.408 testes verdes e zero minutos de
aparelho. A regra 11 exige validação real em iOS e Android incluindo um
Android fraco. Não relate esse item como atendido até que seja.

---

Comece lendo os dois documentos e o código que o passo escolhido toca.
Proponha o próximo passo com o diagnóstico que o justifica, e **pare** para
aprovação antes de escrever código.
