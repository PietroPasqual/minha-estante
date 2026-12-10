# Roteiro de validação no aparelho

O que validar no APK de teste (perfil `teste`, ADR 0055), na ordem em que
os riscos pesam. Cada item diz **o que fazer** e **o que deve acontecer**.
Anote o modelo do aparelho e a versão do Android em cada rodada; a regra 11
pede também um **Android fraco**.

## Antes de começar

- **O app de teste fala com o Supabase de produção.** Não há outro.
- **Use uma conta de teste**, criada só para isto, e não a sua conta de
  uso: o item 9 apaga a conta, e isso não tem volta.
- O app pede uma permissão só: **notificações**, e só no primeiro
  cronômetro.

## 0. O que mudou desde o primeiro APK (ADR 0056)

O primeiro APK mostrou o fim das telas atrás da barra do Android, a Conta
se empilhando, e nenhum caminho curto para a Pilha. Conferir primeiro:

- [ ] Perfil: tocar ↑, ↓ e ✕ na **última** insígnia. **Deve:** mudar a
      ordem e continuar no Perfil. A lista inteira deve aparecer acima dos
      botões do Android.
- [ ] Conta: rolar até o fim. **Deve:** "Aparência", "Sobre" e "Apagar a
      conta" aparecem inteiros, acima da barra do sistema.
- [ ] Toda tela aberta por cima (Conta, Perfil, uma obra) **deve** ter, no
      topo, o "‹" (voltar) à esquerda e a casinha (início) à direita. A
      casinha leva à Pilha de uma vez, de qualquer profundidade.
- [ ] Da Descobrir: Conta → Perfil → voltar → Privacidade → voltar →
      voltar. **Deve:** passar pela Conta e chegar à Descobrir, sem
      repetir telas.
- [ ] A porta do Perfil (a pessoa no círculo do topo) **só** aparece nas
      quatro abas.
- [ ] A barra de abas: as quatro abas e o "+" no meio, na largura
      inteira; "Descobrir" numa linha, o "Ler" com o ícone de um livro.
- [ ] Descobrir: a dica da busca numa linha.

## 0b. O desenho novo (ADR 0057)

- [ ] **Capas de filme e série** (as do TMDB): **devem** mostrar a imagem,
      ou, se ela não chegar, a inicial no fundo da capa — nunca um
      quadrado vazio.
- [ ] Estante: o cartão tem o status numa pílula cheia da cor dele, o
      nome em título, "Faltam N" ou "Em dia ✓", e a barra embaixo
      (ADR 0062).
- [ ] As abas (Todos, Lendo…) correm de lado numa linha só, com a
      contagem dentro.
- [ ] O "+" do meio da barra de baixo abre a Nova obra, de qualquer aba
      (ADR 0062).
- [ ] Pilha: as lombadas mostram o nome de baixo para cima, sem cortar o
      começo.
- [ ] **No Android fraco:** a Estante rola sem travar.

## 0c. O vermelho com sentido (ADR 0058)

- [ ] A barra de baixo: **só a aba aberta** tem vermelho (a pílula atrás
      do ícone, o ícone e o nome), fora o "+" do meio, que é botão. Com a
      Descobrir aberta, o Ler **não** tem vermelho.
- [ ] O +1 do cartão, da Pilha e do detalhe: o botão neutro, sem
      vermelho. O toque **deve** avançar um capítulo, como antes.
- [ ] Descobrir: cada sugestão numa caixa; "＋ FILA" em cima e o ✕
      embaixo. "✓ Na estante" verde.
- [ ] Os chips de gênero: de borda fina e letra apagada, e cheios de
      vermelho quando escolhidos (ADR 0062).
- [ ] Populares: cartões com a posição (1, 2, 3…) no canto da capa, e os
      botões alinhados no pé.
- [ ] Estatísticas: "Lidos" com uma unidade por linha, e os quatro quadros
      da mesma altura.

## 0d. Os ícones do site (ADR 0059)

- [ ] Nenhum emoji no lugar de ícone: os tipos (Nova obra, Editar,
      Filtros, detalhe) mostram o desenho do site, e não 📚📺🎬.
- [ ] A barra de baixo: a casa na Pilha e o globo na Descobrir.
- [ ] Pilha: a chama da sequência acesa (núcleo dourado) depois de ler
      hoje, e só o contorno antes.
- [ ] Conta: cada linha com o ícone à esquerda e a ponta de seta.
- [ ] **No Android fraco e no tema claro:** os ícones nítidos, sem borrar
      a 14–16 pontos.

## 0e. O Perfil do site (ADR 0060)

- [ ] A pessoa do topo das abas abre o **Perfil**; em cima, "Perfil |
      Configurações". Trocar entre as duas e tocar "Voltar" **deve** sair
      para a aba de onde veio, e não para a outra.
- [ ] Os cartões têm o nome do bloco em letra miúda em cima do título; os
      de quem a pessoa é (o topo, a sequência, o título) com a borda
      avermelhada (ADR 0062).
- [ ] O topo: "Leitor desde", o nível e as quatro caixinhas (Entrou,
      Última vez online, Amigos, Obras na estante) com os números certos.
- [ ] "Lendo agora": a obra do último +1; tocar abre a obra.
- [ ] Os números de cada grupo batem com a estante, e as arquivadas
      aparecem em vermelho.
- [ ] O diário: três meses, e "Ver os outros N meses" abre o resto.
- [ ] Recolher um cartão e mostrar de novo.
- [ ] **No Android fraco:** a rolagem do Perfil inteiro, sem travar.

## 0f. A queda de rede (ADR 0061)

- [ ] Com o app aberto, ligar o modo avião por 30 s e desligar. Abrir a
      Estante, o Perfil e a Pilha durante a volta. **Deve:** nenhuma das
      três ficar no "Não foi possível ler"; se aparecer, sumir sozinho em
      poucos segundos.
- [ ] Se o Perfil mostrar o erro, "Tentar de novo" **deve** trazer o
      perfil.
- [ ] Dar +1 numa obra logo depois de a rede voltar: o capítulo **deve**
      ficar, e subir para o site.

## 0g. O desenho do Steely (ADR 0062)

- [ ] **A letra dos títulos** (Pilha, Estante, o nome das obras) é a
      Space Grotesk, e não a do sistema. Se sair a do sistema, a fonte não
      carregou.
- [ ] **O "+" do meio da barra** abre a Nova obra de qualquer aba e
      **não** fica marcado. **Perguntar ao dono:** ele parece "a aba
      selecionada"? (foi o que aconteceu com o Ler no ADR 0058)
- [ ] Nova obra e Editar: o botão de salvar fica preso embaixo, acima da
      barra do Android. Com o teclado aberto: no Android, **deve** subir
      junto; no iOS, fica atrás do teclado até fechá-lo — anotar se
      incomoda.
- [ ] Configurações: as linhas em grupos, cada uma com o ícone num quadro
      colorido, a frase embaixo e a seta; cada uma abre a tela certa.
- [ ] Trocar o tema em Aparência: a hora e a bateria do sistema legíveis
      no claro e no escuro.
- [ ] **No Android fraco e no tema claro:** a borda fina dos cartões
      nítida, sem sumir, e os selos "Faltam N" legíveis.

## 0h. A conexão única do banco (ADR 0063)

- [ ] Abrir o app já logado e esperar a sincronização. Usar Estante,
      Perfil, uma Obra e o Descobrir **por uns 5 minutos**, indo e
      voltando. **Não deve** aparecer "Não foi possível ler a estante",
      nem "Esta obra não está mais na estante" numa obra que está lá.
- [ ] As Recomendadas do Descobrir aparecem, e não ficam em
      "carregando as sugestões…".
- [ ] Fechar o app de vez, abrir de novo e repetir rápido: mesma coisa.

## 0i. A conferência de ponta a ponta (Passo 16i)

- [ ] A primeira aba se chama **Home**, e o título dela também.
- [ ] Na barra, "Adicionar" fica na mesma linha de "Home", "Estante",
      "Ler" e "Descobrir"; o círculo vermelho sobe um pouco acima da
      barra sem cobrir o nome.
- [ ] Sobre: os três documentos em linhas com ícone e seta, como nas
      Configurações, e cada um abre no navegador.

## 0j. O carimbo do site (ADR 0064)

- [ ] O +1 (Home, Estante, Obra) e o "+" da barra têm a borda e a sombra
      dura; ao apertar, descem sobre a sombra. **Perguntar ao dono:**
      lembra o site?
- [ ] Os títulos ESTANTE, LER e DESCOBRIR na letra da logo.
- [ ] No escuro, a sombra clara não incomoda.

## 0k. Os cantos curtos (ADR 0065)

- [ ] Cartões, botões, chips e campos com o canto curto; o avatar e a
      estrela da capa continuam redondos. **Perguntar ao dono:** o "+"
      quadrado no meio da barra ficou bom?

## 0l. As bordas do site (ADR 0066)

- [ ] Cartões, campos, chips e botões com a borda de 2 na cor do texto,
      no claro e no escuro. **Perguntar ao dono:** no escuro, a borda
      clara pesa?
- [ ] O avatar do topo e o do Perfil são quadradinhos.

## 0m. As molduras do site (ADR 0067)

- [ ] Com foto no site: o topo e o Perfil mostram a foto, quadrada. Sem
      foto: a pessoa desenhada no topo, a inicial no Perfil.
- [ ] Com moldura no site: ela aparece em volta da foto, com a cor
      escolhida, **parada no topo** e **mexendo no Perfil** (a Chama e a
      Sombra com o fogo vivo). Fundo transparente, sem caixa branca.
- [ ] Trocar a moldura ou a cor no site, fechar e abrir o app. **Deve:**
      o topo e o Perfil com a nova.
- [ ] Ligar "Reduzir movimento" no aparelho. **Deve:** a do Perfil para.
- [ ] Tocar o avatar do topo. **Deve:** abrir o Perfil (a moldura não
      rouba o toque).
- [ ] **Perguntar ao dono:** a moldura parada no topo fica bem pequena
      assim? E o app pesa ou esquenta com a do Perfil animando?

## 0n. As Configurações do site e o Perfil resumido (ADR 0068)

- [ ] Configurações: as seis categorias fechadas, cada uma com a frase;
      tocar abre, tocar de novo fecha. Sua conta mostra o e-mail.
- [ ] Sua conta → Editar nome, @nick e bio: os campos vêm preenchidos;
      "Salvar" só acende quando algo mudou. Trocar a bio e salvar.
      **Deve:** "Perfil atualizado." e o site mostrar a bio nova.
- [ ] Pôr um @nick de 2 letras, ou um que já existe. **Deve:** a frase
      vermelha, e nada mudar.
- [ ] Trocar o nome. **Deve:** o Perfil e o site com o nome novo.
- [ ] Segurança → trocar a senha com a atual errada. **Deve:** "Senha
      atual incorreta." Com a certa: "Senha trocada", e entrar no site
      com a nova.
- [ ] Sair de todos os outros aparelhos (com o site aberto noutro lugar).
      **Deve:** este aparelho continua dentro; o site cai em até uma hora.
- [ ] Perfil: o "Leitor desde" dentro do cartão; as insígnias sem nome
      partido; Diário com dois meses e "Mais N em …"; Favoritas com seis e
      "Ver todas (N)"; a grade das insígnias atrás de "Escolher insígnias".
- [ ] Nova obra: "Buscar" da altura do campo; capítulos lado a lado;
      status em grade; as tags aparecem separadas embaixo do campo.

## 0o. Personalizar e os detalhes da obra nova (ADR 0069)

- [ ] Perfil → "Personalizar" (e Configurações → Aparência → "Moldura,
      cores e status"): a prévia com a sua moldura e o status.
- [ ] Tocar numa moldura liberada. **Deve:** a prévia, o topo e o Perfil
      trocarem, e o site mostrar a mesma.
- [ ] As trancadas: o cadeado, como se ganha e o progresso; tocar não faz
      nada. A Soneca/Inverno só para quem ganhou.
- [ ] Cor da moldura e cor do perfil. **Deve:** a moldura mudar de cor; o
      site com a mesma cor.
- [ ] Status: tocar na sugestão "📖 lendo …", escolher "4 horas",
      Publicar. **Deve:** o status ao lado do nome no Perfil e no site;
      depois do prazo, some. "Tirar o status" limpa.
- [ ] Nova obra → "Mais detalhes": nota, favorito, pasta e anotação;
      Adicionar. **Deve:** a obra com tudo isso no detalhe e no site.
- [ ] Capa com `http://`. **Deve:** a frase vermelha, e a obra não entra.

## 0p. As molduras no Android (Passo 16q, ADR 0067)

- [ ] Personalizar → Soneca. **Deve:** a Kuromi dormindo na cama, com o
      contorno branco, e a fronha recortada, como no site.
- [ ] Orelhas, no Perfil (animada). **Deve:** o spray correr sem piscar.
- [ ] Passar por Vampiro, Árvore, Inverno, Pontilhada, Tracejada, Chama e
      Sombra. **Deve:** igual ao site, nada faltando.
- [ ] Orelhas e Tracejada no Perfil, olhando uns 10 segundos. **Deve:**
      nenhuma parte some (a fumaça preta e as orelhas inteiras).
- [ ] (Passo 16v) Personalizar → Soneca, olhando uns 10 segundos.
      **Deve:** a Kuromi e a cama sempre lá; a cada 1,2 s a Kuromi
      levanta a cabeça, a cama estufa e o "Zzz" troca.
- [ ] (Passo 16v) Orelhas no Perfil, uns 15 segundos. **Deve:** de vez
      em quando uma orelha dá um tranco e volta, sem perder pedaço nem a
      fumaça preta.
- [ ] (Passo 16aa) Perfil e topo com a Soneca e com a Orelhas, rolando a
      tela. **Deve:** tudo do item acima, e a rolagem sem engasgo (a
      moldura agora é desenhada pela CPU).
- [ ] Nova obra → Tags: aparecem "Suas tags" (as das outras obras); digitar
      "se" mostra só as que têm "se"; tocar põe no campo com a vírgula.

## 0q. Os controles que se veem (Passo 16t, ADR 0070)

- [ ] Ler → "Ao terminar", nos dois temas. **Deve:** o interruptor
      desligado aparece (trilho cinza, bolinha escura no claro e clara no
      escuro); ligado, o trilho é vermelho.
- [ ] O mesmo na estante pública (Configurações → Privacidade → link) e
      em "Mostrar o nível no perfil".
- [ ] Estante: tocar Lista, Grade e Lombadas. **Deve:** o escolhido fica
      cheio de tinta, com o ícone claro.
- [ ] Estatísticas → "Como você dá nota". **Deve:** cada barra com o
      contorno visível; só a do 10 vermelha.
- [ ] Aparência. **Deve:** a opção marcada tem o círculo com o ponto
      vermelho, e o ponto anda com o toque.
- [ ] Detalhe de uma obra → Nota: dar 7 (meia estrela) e 8 com o
      polegar, sem mirar. **Deve:** acertar de primeira; sem nota, as
      cinco estrelas aparecem com o contorno.
- [ ] Num celular pequeno (360 de largura, se houver): a Estante mostra
      "17 obras" inteiro (em duas linhas, se precisar).

## 0r. Deslizar o cartão (Passo 16w, ADR 0072)

- [ ] Estante, modo Lista: puxar um cartão em Lendo para a direita, até
      a metade. **Deve:** aparecer "+1 cap." atrás, o celular dar um
      toque leve ao passar do ponto, e ao soltar o capítulo subir um.
- [ ] Puxar só um pouco e soltar. **Deve:** o cartão voltar, sem gravar.
- [ ] Um peteleco rápido e curto para a direita. **Deve:** valer.
- [ ] Puxar para a esquerda. **Deve:** aparecer "Em pausa" na cor roxa,
      a obra ir para Em pausa e o aviso embaixo ter Desfazer, que a
      devolve a Lendo. Na aba "Lendo", a obra sai da aba.
- [ ] Puxar uma obra em pausa para a esquerda. **Deve:** voltar a Lendo.
- [ ] Uma obra finalizada. **Deve:** não sair do lugar para lado nenhum.
- [ ] Rolar a lista depressa, com o dedo torto. **Deve:** rolar, sem
      cartão deslizando sozinho.
- [ ] Tocar para abrir, tocar a estrela, tocar o +1 e segurar o cartão.
      **Deve:** tudo como antes.
- [ ] Com o TalkBack: no cartão, as ações. **Deve:** oferecer "Mover
      para Em pausa".
- [ ] Com "Remover animações" ligado: o cartão segue o dedo e volta de
      uma vez, sem a mola.

## 0s. O cartão e as abas com a cara do site (Passo 16x, ADR 0073)

- [ ] Estante, modo Lista, no claro e no escuro. **Deve:** cada cartão
      ter a faixa da cor do status na borda esquerda, o nome em Anton e
      caixa alta, o selo do status com borda e o capítulo em Anton com o
      sublinhado vermelho.
- [ ] Uma obra de nome comprido. **Deve:** o nome caber em duas linhas,
      cortado com "…", sem a letra encostar no selo de baixo.
- [ ] Com a fonte do sistema no maior tamanho. **Deve:** o nome em Anton
      não cortar o alto das letras.
- [ ] As abas de status. **Deve:** "TODOS" aceso na tinta com a letra no
      papel; trocar para "LENDO" acende no vermelho, "FILA" no azul; as
      apagadas com borda e letra na tinta.
- [ ] Comparar a Estante com a do site, lado a lado. **Deve:** parecer o
      mesmo produto.

## 0t. O topo, a barra de abas e a tela vazia do site (Passo 16y, ADR 0074)

- [ ] Abrir cada aba e uma tela por cima (uma obra, o Sobre). **Deve:**
      o topo terminar numa borda vermelha, e a lista rolar por baixo dela
      sem a borda sumir.
- [ ] A barra de abas, trocando de aba. **Deve:** um risco vermelho curto
      colado na borda de cima, em cima da aba aberta, com o ícone e o
      nome dela na tinta; o "+" do meio continua vermelho e nunca marcado.
- [ ] Com a fonte do sistema no maior tamanho. **Deve:** "Descobrir"
      numa linha só.
- [ ] Estante: buscar um nome que não existe. **Deve:** a caixa
      tracejada com "(・_・?)", "NADA ENCONTRADO" e a frase.
- [ ] A aba Favoritos sem favorito, e uma conta sem obra. **Deve:** a
      caixa; na conta vazia, a frase manda tocar no "+" do meio da barra.

## 0u. As escolhas na tinta e os botões de apoio (Passo 16z, ADR 0075)

- [ ] Estante, abrir os filtros, no claro e no escuro. **Deve:** as
      escolhas acesas na tinta (no escuro, o creme com a letra escura); o
      único vermelho da folha é o "Ver N obras".
- [ ] Privacidade, Importar e as insígnias do Perfil. **Deve:** a opção
      escolhida na tinta, e não no vermelho.
- [ ] Estatísticas, "Mapa | Colunas". **Deve:** a vista escolhida
      continua no vermelho, como no site.
- [ ] Nova obra, no claro: tocar em "☆ Favoritar". **Deve:** o dourado
      com a letra escura, legível; o status escolhido na cor dele; o tipo
      escolhido na tinta.
- [ ] Editar uma obra sem vínculo. **Deve:** "VINCULAR AO CATÁLOGO" numa
      caixa tracejada da largura da tela; "BUSCAR … E CAPA" com borda e a
      lupa; com capa, "✕ TIRAR A CAPA" com a borda vermelha.
- [ ] Com a fonte do sistema no maior tamanho. **Deve:** o texto dos
      botões de apoio quebrar dentro da caixa, sem vazar.
- [ ] (Passo 16ac) Nova obra, Anime: buscar e escolher uma obra, depois
      buscar e escolher outra. **Deve:** o primeiro status diz "Vendo"; o
      "Episódio final" é o da segunda, e não o da primeira. Um número
      digitado à mão continua depois da troca.

## 1. Entrar

- [ ] Abrir o app sem conta. **Deve:** mostrar `[ Entrar | Criar conta ]`
      no alto do cartão e as três frases embaixo da marca (ADR 0086).
- [ ] Em "Criar conta", digitar o nome. **Deve:** o `@nick` se preencher
      sozinho; mexer nele para a sugestão. Um `@nick` já usado **deve**
      dizer "Esse @nick já está em uso." antes de tocar em "Criar conta".
- [ ] Com o teclado aberto num celular pequeno. **Deve:** o "próximo" do
      teclado levar de campo em campo, sem o teclado cobrir a senha nem o
      botão; o "pronto" da senha envia.
- [ ] Criar a conta de teste. **Deve:** voltar a "Entrar" com o cartão
      "Confirme seu e-mail", o endereço em negrito e "Reenviar e-mail em
      60s"; passado o minuto, reenviar **deve** mandar outro e-mail.
- [ ] Entrar. **Deve:** abrir a Pilha. O gerenciador de senhas do aparelho
      deve oferecer salvar a senha.
- [ ] Tocar "Entrar" duas vezes rápido. **Deve:** mandar um pedido só.
- [ ] "Esqueci a senha". **Deve:** mandar o e-mail; o link abre o **site**
      (o retorno ao app depende do link universal, que é do dono).
- [ ] Os links "Termos de uso" e "Política de privacidade" abrem o site.

## 1b. Os primeiros 60 segundos (ADR 0086)

- [ ] Entrar com a conta nova (estante vazia). **Deve:** a Home mostrar
      "Comece sem digitar" com as populares; tocar em três **deve** pô-las
      na Fila com capa, com o ✓, e a grade continuar aberta até o "Pronto".
- [ ] O topo do cartão. **Deve:** dizer "Primeiros passos · 0 de 3" (no
      iPhone, "de 2"), e cada passo se marcar ao acontecer.
- [ ] Tocar em "10" na meta. **Deve:** a barra da semana passar a "/ 10",
      e o site mostrar a mesma meta. Sair e voltar à Home: o "10" **deve**
      continuar marcado.
- [ ] Em modo avião, tocar em "20". **Deve:** a barra passar a "/ 20" com
      o aviso "a meta ficou no aparelho"; tirar do modo avião e puxar a
      Home **deve** levar o 20 ao site.
- [ ] No Android, com um anime na estante e sem o acesso às notificações.
      **Deve:** aparecer "Marque episódios automaticamente"; "Agora não"
      **deve** sumir com ele de vez, inclusive depois de fechar o app.
- [ ] A Estante vazia. **Deve:** ter "Adicionar obra" e "Explorar
      populares".

## 2. Estante

- [ ] Adicionar uma obra pela busca do catálogo, e outra à mão.
- [ ] O +1 no cartão, até o fim de uma obra com total: **deve** avisar
      "Chegou ao fim" com **Desfazer**, e o desfazer deve voltar.
- [ ] Buscar, trocar de aba, abrir os filtros, trocar entre lista, grade e
      lombadas.
- [ ] Duas obras com a mesma pasta (série): **devem** virar uma pasta, que
      abre e fecha.
- [ ] Segurar um cartão: **deve** entrar na seleção. Mover em lote, e
      arquivar.
- [ ] O botão voltar do Android: **deve** sair da seleção, depois fechar a
      pasta, e só então sair da tela.
- [ ] **No Android fraco:** uma estante grande (importe a sua lista pelo
      AniList, item 7) deve rolar sem travar.

## 3. Ler (o item que mais depende do aparelho)

- [ ] Começar uma sessão com uma obra, e um cronômetro de leitura. **Deve:**
      pedir a permissão de notificações nesse momento, e não antes.
- [ ] **Bloquear a tela** e esperar o fim do cronômetro. **Deve:** chegar
      uma notificação, com o som escolhido em "Ao terminar".
- [ ] Com o app aberto, deixar o cronômetro terminar. **Deve:** avisar na
      tela e vibrar (se "Vibrar" estiver ligado).
- [ ] "Manter a tela acesa": a tela **não** deve apagar enquanto lê; deve
      poder apagar na pausa.
- [ ] **Matar o app** (tirar da lista de recentes) com a sessão aberta, e
      abrir de novo. **Deve:** voltar à mesma sessão, com o tempo certo.
- [ ] Encerrar: **deve** perguntar, dizendo quanto foi lido ("+2 cap. O
      progresso já está salvo.", com um ponto só).

## 4. Sem rede

- [ ] Ligar o modo avião, adicionar uma obra e avançar capítulos. **Deve:**
      gravar no aparelho, sem erro.
- [ ] Desligar o modo avião. **Deve:** subir sozinho. Conferir na web
      (estanty.com.br) com a mesma conta.
- [ ] Conta → Sincronização: **deve** mostrar zero pendentes depois de
      subir.

## 5. Acessibilidade

- [ ] **TalkBack** (Android) ou **VoiceOver** (iOS) ligado: todo botão deve
      dizer o que é. Durante "Entrar", o botão deve continuar dizendo "Entrar,
      ocupado".
- [ ] **Texto do sistema no máximo:** nada importante deve ser cortado; o
      ✓ das caixas de marcar e o −1 e o +1 devem continuar dentro das caixas.
- [ ] **"Remover animações"** (Android) ou **"Reduzir movimento"** (iOS)
      ligado: os filtros da Estante devem **aparecer**, sem deslizar.
- [ ] Conta → Aparência: claro, escuro e "do sistema". O teclado e os
      alertas devem acompanhar.
- [ ] **No Android, com o sistema no escuro e a Aparência em "do
      sistema":** o app deve abrir escuro, sem clarão branco (ADR 0071).
- [ ] **Sistema no claro e Aparência em "Escuro":** abrir o app. **Deve:**
      a abertura escura passa para o app escuro sem piscar branco.
      Abrir o teclado numa busca: atrás dele, nada branco. Sair pelo
      "voltar" e reabrir: continua escuro (ADR 0071).

## 6. Descobrir

- [ ] Em alta, Populares e Recomendadas carregam; a ficha abre; "＋ Fila"
      adiciona.

## 7. Dados

- [ ] Importar a lista do AniList (Conta → Importar lista).
- [ ] Dados e backup: exportar a estante, importar o backup de volta (nada
      duplicado), e "Exportar todos os meus dados". O arquivo deve abrir a
      folha do sistema para salvar ou compartilhar.

## 8. Perfil e privacidade

- [ ] Perfil: nível, título, insígnias (reordenar com as setas).
- [ ] Privacidade: mudar quem vê o perfil e a estante, e conferir na web.
- [ ] Estante pública: ligar, copiar o link, abrir no navegador.

## 9. Sair e apagar (por último, e só na conta de teste)

- [ ] Sair: **deve** voltar a "Entrar"; a estante do aparelho volta ao
      entrar de novo.
- [ ] Apagar a conta: o caminho todo (a cópia, a senha, o e-mail). **Deve**
      terminar em "Entrar", e a conta não deve mais entrar, nem na web.

## O que anotar

Para cada falha: o item, o que aconteceu, o aparelho e o Android, e um
print ou vídeo. A falha que não se repete também vale anotar.
