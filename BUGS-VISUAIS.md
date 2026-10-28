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

## Confirmados

1. **Item ativo do menu some no tema claro (768–1199px).** O botão da seção atual
   (ex.: "Estante") tem fundo `rgb(24,20,16)`, igual ao do cabeçalho; parece texto
   solto, sem botão, enquanto os outros são pílulas brancas. No escuro o ativo é
   uma pílula clara e funciona. Medido em 1024x800.
2. **Nova obra: o botão "Buscar capítulo final e capa" encosta no campo Nome**
   (~2px de vão), enquanto o resto do formulário tem respiro. Visto em 390 e 1440.
3. **Configurações > Conta (390): o título "Sua conta" cola no botão
   "← Configurações"** acima dele, sem espaço.
4. **Perfil, PC (1440): vão vazio de ~330px sob o card "Título"**, na coluna da
   esquerda, enquanto "No ar" ao lado é alto. Grade esticando em vez de empilhar.
5. **Modal "Sortear" (1440): o traço vermelho sob o título fica à esquerda,
   com o título centralizado.** Em Estatísticas o título é à esquerda e o traço
   bate; só no Sortear destoa.
6. **320px: o botão "⋯" da barra da estante fica estreito (~24px)** ao lado de
   "Filtros" e da pasta (~44px), que quebram para a segunda linha. Fica desigual.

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

`docs/telas/varredura.mjs` está desatualizado: não grava `estante:ja-entrou`
(cai na Apresentação) e o mock de obras não pagina (a estante dá "Erro ao
carregar", abre o onboarding e todos os cliques estouram o tempo). Rodei com
um ajuste temporário e já o desfiz; `git status` não mostra alteração no código.
Minhas capturas ficaram só no scratchpad da sessão.
