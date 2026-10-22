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
    desc: "Crie no botão Pastas da barra da estante ou em Nova pasta, no próprio formulário da obra. Pastas antigas e vazias continuam disponíveis",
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
    desc: "Escolhe sua próxima leitura da Fila",
  },
  {
    emo: "🏆",
    nome: "Conquistas",
    desc: "43 medalhas desbloqueáveis em Estatísticas",
  },
  {
    emo: "📊",
    nome: "Estatísticas",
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
    desc: "Defina quantos capítulos ler por semana; acompanhe o progresso na barra",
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
    desc: "Atualize seu progresso sem internet; sincronizamos quando você voltar",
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
  // ---------- os controles novos de privacidade ----------
  // Três interruptores sem explicação viram três dúvidas. A régua aqui
  // é a mesma para os três: cada frase diz O QUE OUTRA PESSOA PASSA A
  // VER, e não como a opção se chama. "Deixe sua estante pública" não
  // explica nada; "quem abrir seu perfil vê suas obras e suas notas"
  // explica.
  {
    emo: "👁",
    nome: "Quem vê sua estante",
    desc: "Em Perfil › Configurações. Em Amigos (o padrão), só quem você aceitou vê suas obras, suas notas e seus favoritos. Em Qualquer pessoa, qualquer um logado vê. Em Só eu, ninguém vê — nem os amigos",
  },
  {
    emo: "📋",
    nome: "Listas no perfil",
    desc: 'Na pasta aberta, escolha "No meu perfil" e ela passa a aparecer para quem já pode ver sua estante. "Só quem tem o link" é a outra opção: um endereço para mandar, que funciona sem conta. Uma de cada vez',
  },
  // ---------- este NÃO é um interruptor, e é o ponto ----------
  // Não existe "aparecer nas sugestões" para ligar: aparecer é
  // CONSEQUÊNCIA de deixar as duas outras coisas em "Qualquer pessoa".
  // Sem este verbete, quem procurasse a chave não a acharia — e, pior,
  // quem abrisse as duas não saberia que passou a ser mostrado a
  // estranhos. O `feed-desligado.sql` é a lembrança do que custa
  // descobrir isso depois.
  {
    emo: "✨",
    nome: "Aparecer nas sugestões",
    desc: "Não há botão para isto: você é sugerido a estranhos quando SEU PERFIL e SUA ESTANTE estão os dois em Qualquer pessoa. Fechar qualquer um dos dois tira você da lista na hora",
  },
  {
    emo: "🌐",
    // Chamava-se "Em alta", e a descrição dizia "Aba do Social" — as
    // duas coisas envelheceram: virou seção própria, e agora chama-se
    // "For you" por escolha do dono. O verbete acompanha, senão o Guia
    // manda procurar um nome que não está em lugar nenhum da tela.
    nome: "For you",
    desc: "Seção própria: busca no catálogo, recomendações a partir do que você avaliou bem, e as obras que mais gente distinta mexeu na última semana no app inteiro. Só aparece obra com três pessoas ou mais, e a lista nunca diz quem são",
  },
  {
    emo: "📰",
    nome: "Feed",
    desc: "A linha do tempo dos seus amigos e de quem você segue: só o que cada um começou, recomeçou ou terminou. Não há post de texto livre — o feed é sobre o que se leu e se assistiu, e nada além disso. O que VOCÊ publica ali você escolhe em Configurações",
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
  "Crie uma pasta no botão 📁 Pastas da barra da estante, ou em Nova pasta ao adicionar uma obra.",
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
  'Em Perfil › Configurações você escolhe quem vê sua estante — e "Só eu" fecha até para os amigos.',
  'Numa pasta, "No meu perfil" mostra a lista para quem já vê sua estante, sem precisar mandar link.',
  'Perfil e estante os dois em "Qualquer pessoa" é o que faz você aparecer nas sugestões de quem lê o mesmo.',
  "Na seção For you você vê o que mais gente mexeu na semana — no app inteiro, não só entre seus amigos.",
];
