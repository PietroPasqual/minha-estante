// ---------- Conteúdo do Guia e das dicas ----------
// Separado dos componentes: é texto, não lógica.

export const GUIA = [
  {
    emo: "✅",
    nome: "Selecionar várias",
    desc: "Segure um card (ou ⋯ Mais › Selecionar) e mude status, favorito ou arquivo de uma vez",
  },
  {
    emo: "🔎",
    nome: "Buscar capítulos",
    desc: "No formulário, acha quantos capítulos a obra já tem (MangaDex)",
  },
  {
    emo: "🔗",
    nome: "Compartilhadas",
    desc: "Na estante do amigo, ➕ adiciona a obra à sua com a marca dele",
  },
  {
    emo: "🫂",
    nome: "Grupos",
    desc: "Crie na aba Amigos, convide gente e converse com todos de uma vez",
  },
  {
    emo: "🎬",
    nome: "Tipos de mídia",
    desc: "Mangá, série, dorama, anime, filme ou livro — filtre pela barra",
  },
  {
    emo: "🔖",
    nome: "@nick",
    desc: "Adicione amigos pelo @nick deles — mais fácil que email",
  },
  {
    emo: "🛤",
    nome: "Trilha",
    desc: "Aba que mostra em que capítulo cada amigo está na mesma obra",
  },
  {
    emo: "📁",
    nome: "Pastas",
    desc: "Mesma coleção em 2+ obras vira pilha; toque e abre em A–Z",
  },
  {
    emo: "🔢",
    nome: "Capítulo rápido",
    desc: "Toque no número e digite direto; −/+ ajusta de 1 em 1",
  },
  {
    emo: "📉",
    nome: "Faltam X",
    desc: "Preencha o Cap. final: barra de progresso + atraso no card",
  },
  {
    emo: "🎲",
    nome: "Sortear",
    desc: 'Escolhe sua próxima leitura da fila "Começar"',
  },
  {
    emo: "🏆",
    nome: "Conquistas",
    desc: "43 medalhas desbloqueáveis dentro do 📊 Stats",
  },
  {
    emo: "📊",
    nome: "Stats",
    desc: "Totais + gráfico de capítulos lidos por semana",
  },
  {
    emo: "🏷️",
    nome: "Tags",
    desc: "Viram filtros clicáveis na barra e nos cards",
  },
  {
    emo: "⭐",
    nome: "Favoritos",
    desc: "A estrela destaca; aba própria mantendo o status",
  },
  {
    emo: "🔗",
    nome: "Estante pública",
    desc: "No Perfil: link somente-leitura pra compartilhar",
  },
  {
    emo: "🧩",
    nome: "Extensão",
    desc: "Salva o capítulo direto do site de leitura (Chrome no PC)",
  },
  {
    emo: "🎯",
    nome: "Meta semanal",
    desc: "Defina quantos caps ler por semana; a barra enche a cada +",
  },
  {
    emo: "📦",
    nome: "Backup",
    desc: "No Perfil: exporte suas obras num arquivo e importe quando quiser",
  },
  {
    emo: "↩️",
    nome: "Desfazer",
    desc: "Excluiu sem querer? Toque em Desfazer no aviso (5s)",
  },
  {
    emo: "📶",
    nome: "Funciona offline",
    desc: "Sem internet? Continue lendo e marcando; tudo sobe sozinho ao reconectar",
  },
  {
    emo: "☰",
    // Eram quatro, com o quadro. Ele saiu (ver `VIEWS` no uiSlice.js), e
    // o verbete precisou sair junto: o Guia é a tela que ENSINA o app —
    // prometer um modo que não existe mais é pior que não falar dele.
    nome: "3 visualizações",
    desc: "Lista, grade ou compacta — alterne no botão da barra",
  },
  {
    emo: "👥",
    nome: "Amigos",
    desc: "Convide pelo @nick: veja estantes, curta ❤ e converse na mesma aba",
  },
  {
    emo: "▦",
    nome: "Grade",
    desc: "Alterne entre lista e prateleira de capas no botão ▦",
  },
  {
    emo: "↕️",
    nome: "Ordenações",
    desc: "Recentes, Atrasados ou A–Z, no seletor da barra",
  },
  // ---------- isto aqui é declaração, não recurso ----------
  // O "Comprar ↗" dos cards é link de afiliado: a loja paga uma
  // comissão ao Estanty. Quem clica tem direito de saber disso ANTES de
  // clicar, e o `rel="sponsored"` do link só fala com máquina. Este
  // verbete é a parte que fala com gente.
  //
  // Fica no fim porque não é uma coisa a aprender a usar — é uma coisa a
  // saber. E fica no Guia, e não escondido num rodapé, porque o Guia é
  // onde o app já explica a si mesmo.
  {
    emo: "🛒",
    nome: "Comprar",
    // A primeira frase é LITERAL, e não escolha de redação: o Acordo
    // Operacional do Programa de Associados exige que ela apareça
    // claramente no site, nesse formato. Reescrevê-la com outras
    // palavras — como estava — diz a mesma coisa e não cumpre a
    // exigência.
    desc: "Como associado da Amazon, eu ganho com compras qualificadas. Em mangás e livros, o botão Comprar leva à loja no volume em que você parou (se o mapa de volumes estiver preenchido), e o preço é o mesmo pra você. No Perfil há também um caminho para o departamento de Livros e Mangás",
  },
];

export const DICAS = [
  "Toque no número do capítulo pra digitá-lo direto — sem apertar + várias vezes.",
  "Segure um card pra entrar no modo de seleção e mexer em várias obras de uma vez.",
  "Preencha o Cap. final e ganhe barra de progresso + aviso de quantos faltam.",
  "Dê o mesmo nome de Pasta a duas obras e elas viram uma pilha 📁.",
  "No formulário, o 🔎 busca quantos capítulos a obra já lançou.",
  "Na aba Trilha você vê em que capítulo cada amigo está nas obras em comum.",
  "Na estante de um amigo, toque em ➕ pra importar a obra como compartilhada.",
  "Prefere ver capas? O botão de visualização vira sua estante numa prateleira.",
  "Indeciso? Em ⋯ Mais › Sortear o app escolhe sua próxima leitura da fila.",
  "Toque numa tag pra filtrar a estante por ela.",
  "Anotações ficam recolhidas no card — toque nelas pra expandir.",
  "Em Perfil › Configurações você gera um link público da estante.",
  "Em ⋯ Mais › Estatísticas ficam o gráfico semanal e suas conquistas.",
  'Ordene por "Atrasados" pra ver o que mais acumulou capítulo.',
  "Enter em qualquer campo do formulário já salva a obra.",
  "Na aba Amigos você convida pelo @nick, vê a estante de cada um e conversa.",
];
