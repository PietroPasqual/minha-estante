// ---------- Conteúdo do Guia e das dicas ----------
// Separado dos componentes: é texto, não lógica.

// ---------- as partes do Guia ----------
// Eram 31 verbetes soltos num grid só: quem abria o Guia procurando UMA
// coisa rolava por todas. Agrupados, a pessoa vê de 6 a 9 por vez e o
// nome da parte já diz onde procurar. Quatro partes, e não mais: o
// `Segmentado` é feito para até quatro opções, e a 360px um quinto
// rótulo já não cabe sem rolar de lado.
//
// Todo verbete PRECISA ter `parte` com um destes ids — o teste em
// guia.test.js confere, porque um verbete sem parte não aparece em aba
// nenhuma e some do Guia sem erro.
// ---------- uma linha à vista, o resto a um toque ----------
// `desc` é o que o Guia mostra sempre: UMA frase, que basta para saber
// se o verbete é o que se procura. `mais` (opcional) é o detalhe que só
// interessa a quem já decidiu ler — fica num "Mais" fechado. `seNao`
// (opcional) responde o tropeço mais comum daquele recurso, e só existe
// onde a resposta é um fato do app, não um palpite.
//
// Quem usa o texto FORA do Guia (a ajuda pública, a apresentação) e
// precisa dele inteiro pede `textoCompleto`, e não junta à mão.
export const textoCompleto = (v) => (v.mais ? `${v.desc}. ${v.mais}` : v.desc);

export const PARTES_DO_GUIA = [
  { id: "estante", rotulo: "Estante" },
  { id: "progresso", rotulo: "Progresso" },
  { id: "social", rotulo: "Social" },
  { id: "conta", rotulo: "Conta" },
];

export const GUIA = [
  {
    emo: "✅",
    nome: "Selecionar várias",
    parte: "estante",
    dica: "Segure um card pra entrar no modo de seleção e mexer em várias obras de uma vez.",
    desc: "Segure um card (ou ⋯ Mais › Selecionar) e mude status, favorito ou arquivo de uma vez",
  },
  {
    emo: "🔎",
    nome: "Buscar capítulos",
    parte: "progresso",
    dica: "No formulário, o 🔎 busca quantos capítulos a obra já lançou.",
    desc: "No formulário, acha quantos capítulos a obra já tem (MangaDex)",
  },
  {
    emo: "🔗",
    nome: "Compartilhadas",
    parte: "social",
    dica: "Na estante de um amigo, toque em ➕ pra importar a obra como compartilhada.",
    desc: "Na estante do amigo, ➕ adiciona a obra à sua com a marca dele",
  },
  {
    emo: "🫂",
    nome: "Grupos",
    parte: "social",
    desc: "Crie na aba Amigos, convide gente e converse com todos de uma vez",
  },
  {
    emo: "🎬",
    nome: "Tipos de mídia",
    parte: "estante",
    desc: "Mangá, série, dorama, anime, filme ou livro — filtre pela barra",
  },
  {
    emo: "🛤",
    nome: "Trilha",
    parte: "social",
    dica: "Na aba Trilha você vê em que capítulo cada amigo está nas obras em comum.",
    desc: "Aba que mostra em que capítulo cada amigo está na mesma obra",
  },
  {
    emo: "📁",
    nome: "Pastas",
    parte: "estante",
    dica: "Crie uma pasta no botão 📁 Pastas da barra da estante, ou em Nova pasta ao adicionar uma obra.",
    desc: "Crie no botão Pastas da barra da estante ou em Nova pasta, no próprio formulário da obra",
    mais: "Pastas antigas e vazias continuam disponíveis",
  },
  {
    emo: "🔢",
    nome: "Capítulo rápido",
    parte: "progresso",
    dica: "Toque no número do capítulo pra digitá-lo direto — sem apertar + várias vezes.",
    desc: "Toque no número e digite direto; −/+ ajusta de 1 em 1",
  },
  {
    emo: "📉",
    nome: "Faltam X",
    parte: "progresso",
    dica: "Preencha o Cap. final e ganhe barra de progresso + aviso de quantos faltam.",
    desc: "Preencha o Cap. final: barra de progresso + atraso no card",
    seNao: "A barra não apareceu? Ela só nasce com o Cap. final preenchido no formulário da obra",
  },
  {
    emo: "🎲",
    nome: "Sortear",
    parte: "estante",
    dica: "Indeciso? Em ⋯ Mais › Sortear o app escolhe sua próxima leitura da fila.",
    desc: "Escolhe sua próxima leitura da Fila",
  },
  {
    emo: "🏆",
    nome: "Conquistas",
    parte: "progresso",
    desc: "43 medalhas desbloqueáveis em Estatísticas",
  },
  {
    emo: "📊",
    nome: "Estatísticas",
    parte: "progresso",
    dica: "Em ⋯ Mais › Estatísticas ficam o gráfico semanal e suas conquistas.",
    desc: "Totais + gráfico de capítulos lidos por semana",
  },
  {
    emo: "🏷️",
    nome: "Tags",
    parte: "estante",
    dica: "Toque numa tag pra filtrar a estante por ela.",
    desc: "Viram filtros clicáveis na barra e nos cards",
  },
  {
    emo: "⭐",
    nome: "Favoritos",
    parte: "estante",
    desc: "A estrela destaca; aba própria mantendo o status",
  },
  {
    emo: "🔗",
    nome: "Estante pública",
    parte: "conta",
    dica: "Em Perfil › Configurações você gera um link público da estante.",
    desc: "No Perfil: link somente-leitura pra compartilhar",
    seNao:
      "O link parou de abrir? Ele pode ter sido desativado ou renovado em Perfil › Configurações › Privacidade — aí é mandar o novo",
  },
  {
    emo: "🧩",
    nome: "Extensão",
    parte: "progresso",
    desc: "Salva o capítulo direto do site de leitura (Chrome no PC)",
  },
  {
    emo: "🎯",
    nome: "Meta semanal",
    parte: "progresso",
    desc: "Defina quantos capítulos ler por semana; acompanhe o progresso na barra",
  },
  {
    emo: "📦",
    nome: "Backup",
    parte: "conta",
    desc: "No Perfil: exporte suas obras num arquivo e importe quando quiser",
  },
  {
    emo: "↩️",
    nome: "Desfazer",
    parte: "estante",
    desc: "Excluiu sem querer? Toque em Desfazer no aviso (5s)",
  },
  {
    emo: "📶",
    nome: "Funciona offline",
    parte: "progresso",
    desc: "Atualize seu progresso sem internet; sincronizamos quando você voltar",
    seNao:
      "A estante não abriu sem internet? Ela precisa ter sido aberta com internet neste aparelho antes. Criar conta, entrar e importar listas sempre pedem conexão",
  },
  {
    emo: "☰",
    // Eram quatro, com o quadro. Ele saiu (ver `VIEWS` no uiSlice.js), e
    // o verbete precisou sair junto: o Guia é a tela que ENSINA o app —
    // prometer um modo que não existe mais é pior que não falar dele.
    nome: "3 visualizações",
    parte: "estante",
    dica: "Prefere ver capas? O botão de visualização vira sua estante numa prateleira.",
    desc: "Lista, grade (a prateleira de capas) ou compacta — escolha no seletor da barra",
  },
  {
    emo: "👥",
    nome: "Amigos",
    parte: "social",
    dica: "Na aba Amigos você convida pelo @nick, vê a estante de cada um e conversa.",
    desc: "Adicione pelo @nick, mais fácil que email: veja estantes, curta ❤ e converse na mesma aba",
  },
  {
    emo: "↕️",
    nome: "Ordenações",
    parte: "estante",
    dica: 'Ordene por "Atrasados" pra ver o que mais acumulou capítulo.',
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
    parte: "conta",
    dica: 'Em Perfil › Configurações você escolhe quem vê sua estante — e "Só eu" fecha até para os amigos.',
    desc: "Em Perfil › Configurações. Em Amigos (o padrão), só quem você aceitou vê suas obras, suas notas e seus favoritos",
    mais: "Em Qualquer pessoa, qualquer um logado vê. Em Só eu, ninguém vê — nem os amigos",
  },
  {
    emo: "📋",
    nome: "Listas no perfil",
    parte: "conta",
    dica: 'Numa pasta, "No meu perfil" mostra a lista para quem já vê sua estante, sem precisar mandar link.',
    desc: 'Na pasta aberta, escolha "No meu perfil" e ela passa a aparecer para quem já pode ver sua estante',
    mais: '"Só quem tem o link" é a outra opção: um endereço para mandar, que funciona sem conta. Uma de cada vez',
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
    parte: "conta",
    dica: 'Perfil e estante os dois em "Qualquer pessoa" é o que faz você aparecer nas sugestões de quem lê o mesmo.',
    desc: "Não há botão para isto: você é sugerido a estranhos quando SEU PERFIL e SUA ESTANTE estão os dois em Qualquer pessoa",
    mais: "Fechar qualquer um dos dois tira você da lista na hora",
  },
  {
    emo: "🌐",
    // Chamava-se "Em alta", e a descrição dizia "Aba do Social" — as
    // duas coisas envelheceram: virou seção própria, e agora chama-se
    // "For you" por escolha do dono. O verbete acompanha, senão o Guia
    // manda procurar um nome que não está em lugar nenhum da tela.
    nome: "For you",
    parte: "social",
    dica: "Em For you você vê o que mais gente mexeu na semana — no app inteiro, não só entre seus amigos.",
    desc: "Seção própria: busca no catálogo, recomendações a partir do que você avaliou bem, e as obras que mais gente distinta mexeu na última semana no app inteiro",
    mais: "Só aparece obra com três pessoas ou mais, e a lista nunca diz quem são",
  },
  {
    emo: "📰",
    nome: "Feed",
    parte: "social",
    desc: "A linha do tempo dos seus amigos e de quem você segue: só o que cada um começou, recomeçou ou terminou",
    mais: "Não há post de texto livre — o feed é sobre o que se leu e se assistiu, e nada além disso. O que VOCÊ publica ali você escolhe em Configurações",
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
    parte: "conta",
    // A primeira frase é LITERAL, e não escolha de redação: o Acordo
    // Operacional do Programa de Associados exige que ela apareça
    // claramente no site, nesse formato. Reescrevê-la com outras
    // palavras — como estava — diz a mesma coisa e não cumpre a
    // exigência.
    // A frase fica em `desc`, que é a parte SEMPRE visível: em `mais`
    // ela estaria atrás de um toque, e isso não é "claramente no site".
    desc: "Como associado da Amazon, eu ganho com compras qualificadas",
    mais: "Em mangás e livros, o botão Comprar leva à loja no volume em que você parou (se o mapa de volumes estiver preenchido), e o preço é o mesmo pra você. No Perfil há também um caminho para o departamento de Livros e Mangás",
  },
];

// ---------- as dicas da faixa saem do Guia ----------
// Eram uma lista à parte, de vinte frases, que repetia o Guia com outras
// palavras: quando um recurso mudava de nome (o "Em alta" que virou
// "For you"), o verbete era corrigido e a dica ficava dizendo o nome
// velho. Agora a dica é um campo do verbete (`dica`), e corrigir um é
// corrigir os dois — estão um embaixo do outro no mesmo objeto.
//
// As avulsas são os gestos miúdos que não merecem verbete no Guia (ele é
// consulta; ninguém vai procurar "Enter salva" lá), mas que valem como
// dica de passagem.
export const DICAS_AVULSAS = [
  "Anotações ficam recolhidas no card — toque nelas pra expandir.",
  "Enter em qualquer campo do formulário já salva a obra.",
];

export const DICAS = [...GUIA.filter((g) => g.dica).map((g) => g.dica), ...DICAS_AVULSAS];

// O verbete de onde a dica saiu — é por ele que a faixa acha a ação
// (ver dicasNoContexto.js). As avulsas não têm.
export const verbeteDaDica = (dica) => GUIA.find((g) => g.dica === dica) || null;
