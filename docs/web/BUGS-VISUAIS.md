# Bugs visuais encontrados (só levantamento, nada foi corrigido)

Como foi feito: build local com Supabase de mentira, sessão semeada, 30 obras
fictícias, Chromium headless. Larguras 320, 390, 768, 844x390, 1024, 1440, 1920;
temas claro e escuro. Telas: estante (lista/grade/compacto), Filtros, Pastas,
Nova obra, menu do card, busca, Estatísticas, Sortear, Guia, Retrospectiva,
For you, Feed, Social (3 abas), Perfil, Configurações > Conta, Apresentação,
Login, `?share=`. Sem erro de JS e sem transbordo horizontal em nenhuma.

Limite: o mock não tem amigos, feed, leituras, depoimentos nem notificações,
então essas telas só foram vistas vazias. Não foram vistos: Modo foco, Selecionar,
Arquivadas, Cadastro, Chat, Ficha da obra, demais painéis de Configurações.

## Situação (correções)

| item | situação |
|---|---|
| 1 ativo do cabeçalho no tema claro | **corrigido** — borda clara no ativo (`index.css`) |
| 2 e 17 botão colado no campo Nome | **corrigido** — 10px entre o campo e o botão de baixo |
| 3 e 13 título de Configurações | **corrigido** — sem anel no título focado por código; o vão de 12px reaparece |
| 4 vão no Perfil (PC) | **corrigido** — "No ar" ocupa 3 fileiras; sobra ~90px entre os blocos curtos em vez de 330 |
| 5 traço do Sortear | **corrigido** — centralizado; e a inicial da obra sem capa também (estava no canto) |
| 6 "⋯" estreito em 320px | **corrigido** — piso de 44px abaixo de 720px |
| 8 ícone do Guia | **corrigido** — SVG do botão Guia no lugar do emoji ❔ |
| 9 Trilha vazia | **corrigido** — mesma caixa tracejada do Feed vazio |
| 14 abas do Perfil esticadas (PC) | **corrigido** — medem o próprio texto a partir de 900px |
| 7 "Dropado" com sombra | **não era bug** — hover do mouse do harness, que tinha acabado de clicar ali |
| 15 painel pequeno no PC | não mexido — é o conteúdo curto do painel, não layout quebrado |
| 16 barra de seleção | não mexido — comportamento esperado de barra fixa |
| 11 "For you" em inglês | não mexido — é decisão de texto do produto |
| 10 e 12 | não mexidos — parecem intencionais |
| 20 página afastada no celular (print do dono, PWA) | **contido** — trava de transbordo horizontal em `html`/`body`; a peça que estoura não foi achada (não reproduz no Chromium com os dados reais do perfil), ver abaixo |
| 18 e 19 fonte grande | **não corrigido** — exige trocar `px` por `rem` em boa parte do CSS; um `nowrap` no "Guia" foi testado e piorou (o botão passou a ser cortado na borda), então foi desfeito |

## Confirmados

1. **Item ativo do menu some no tema claro (768–1199px).** O botão da seção atual
   (ex.: "Estante") tem fundo `rgb(24,20,16)`, igual ao do cabeçalho; parece texto
   solto, sem botão, enquanto os outros são pílulas brancas. No escuro o ativo é
   uma pílula clara e funciona. Medido em 1024x800.
2. **Nova obra: o botão "Buscar capítulo final e capa" encosta no campo Nome**
   (~2px de vão), enquanto o resto do formulário tem respiro. Visto em 390 e 1440.
3. **Configurações, celular (390): o título do painel cola no botão
   "← Configurações"** acima dele, sem espaço. Acontece em todos os painéis
   (Conta, Privacidade, Aparência, Seus dados...).
4. **Perfil, PC (1440): vão vazio de ~330px sob o card "Título"**, na coluna da
   esquerda, enquanto "No ar" ao lado é alto. Grade esticando em vez de empilhar.
5. **Modal "Sortear" (1440): o traço vermelho sob o título fica à esquerda,
   com o título centralizado.** Em Estatísticas o título é à esquerda e o traço
   bate; só no Sortear destoa.
6. **320px: o botão "⋯" da barra da estante fica estreito (~24px)** ao lado de
   "Filtros" e da pasta (~44px), que quebram para a segunda linha. Fica desigual.

## Segunda rodada (Configurações, Selecionar, Arquivadas, Modo foco)

13. **Título do painel de Configurações com caixa vermelha ao redor**
    ("Sua conta", "Privacidade", "Notificações"...), em 390 e 1440, tema claro e
    escuro. Parece o anel de foco de um título focado por código ao abrir o painel;
    visualmente lembra um botão, mas não é clicável. Se for intencional (acessibilidade),
    vale um estilo menos chamativo.
14. **Configurações no PC (1440): as pílulas "Perfil" e "Configurações" ficam
    esticadas na largura toda**, ao lado de "← Estante" pequeno. Desproporcional.
15. **Configurações no PC: painel aberto (ex.: Notificações) ocupa um canto minúsculo**
    e deixa o resto da tela vazio ao lado da lista, com o título alinhado um pouco
    acima do topo da lista (295px contra 305px). Só cosmético.
16. **Selecionar (390): a barra de ações fixa cobre o segundo card** e o ✓ de seleção
    fica por cima da borda esquerda do card, encostado no selo de status.
    Provavelmente aceitável, mas vale checar com vários cards marcados.

## Terceira rodada (Editar obra, ficha, fonte grande)

17. **Editar obra (390): o botão tracejado "Vincular ao catálogo" encosta no campo
    Nome**, o mesmo defeito do item 2 (fica sem vão entre o campo e o botão logo abaixo).
18. **Fonte do navegador grande (simulado com 200% no `html`): o texto dos botões da
    barra não acompanha.** No PC, "Lista / Grade / Compacto" e os títulos dos cards
    crescem, mas "Filtros", "Pastas", "+ Nova obra", as abas de status e o texto do rail
    ficam no tamanho antigo. Parte do CSS usa `rem`, parte `px`; quem aumenta a fonte
    nas configurações do sistema vê a tela desproporcional.
19. **Mesma simulação, celular: o botão "Guia" do cabeçalho quebra em duas linhas**
    (ícone "?" em cima, "GUIA" embaixo) e fica mais baixo que os vizinhos.

Sem achado: Ficha da obra (For you) em 390 e 1440 estava limpa. Sem transbordo
horizontal com a fonte a 200% em 320, 390 e 1440.

Sem achado: Arquivadas (vazio), Modo foco e Configurações (Dados, Privacidade) não
tiveram transbordo, texto cortado nem erro de JS.

## Suspeitos (precisam de olho humano / navegador real)

7. **Status "Dropado" (e talvez "Dorama") na Nova obra, tema claro, 390:** botão
   não selecionado com sombra grossa como se estivesse ativo. Pode ser foco/hover
   residual; não confirmei.
8. **Ícone "?" do título do Guia (claro, 390)** aparece cinza e apagado. Pode ser
   emoji sem fonte neste Chromium; conferir em aparelho real.
9. **Trilha vazia** é um parágrafo solto, sem a caixa tracejada que as outras telas
   vazias (Feed, Amigos, Depoimentos) usam. Inconsistência.
10. **Apresentação (1440, escuro):** o título fica bem abaixo do topo do cartão de
    exemplo, à direita, e deixa um vão grande acima. Pode ser intencional.
11. **Copy:** a aba "For you" está em inglês no app todo em PT-BR.
12. **Bolinha de rolagem (FAB "+") cobre o conteúdo** dos cards no celular (título e
    botão "⋯" ficam atrás ao rolar). É comum, mas vale checar o respiro inferior.

## Sobre o harness do repositório

`docs/web/telas/varredura.mjs` está desatualizado: não grava `estante:ja-entrou`
(cai na Apresentação) e o mock de obras não pagina (a estante dá "Erro ao
carregar", abre o onboarding e todos os cliques estouram o tempo). Rodei com
um ajuste temporário e já o desfiz; `git status` não mostra alteração no código.
Minhas capturas ficaram só no scratchpad da sessão.

## Quarta rodada (print do celular do dono)

20. **Perfil no PWA (Android, 412px): a página inteira aparece afastada.** O
    cabeçalho escuro termina ~17px antes da borda direita, a margem direita dos
    cards é o dobro da esquerda e o "Guia" fica encostado no canto; a barra de
    baixo (fixa) vai até a borda. É o Chrome do Android afastando o zoom porque
    algo passou da largura da tela — e ele não desfaz o zoom depois, mesmo que o
    transbordo tenha sido de um instante.
    Reproduzido com os dados reais do perfil (moldura Inverno, insígnias, status,
    nível, 4 destaques, Obra da vez, 67 obras, 12 amigos, depoimentos, diário) em
    360 e 412, amostrando a moldura animada por 6s: **nada passa da borda** no
    Chromium. A causa exata segue desconhecida.
    Contido com `overflow-x: hidden` no `html` e `clip` no `body` (o `clip` não
    quebra o cabeçalho `sticky`). O `varredura.mjs` solta a trava enquanto mede,
    para continuar acusando o transbordo que a trava esconde.
