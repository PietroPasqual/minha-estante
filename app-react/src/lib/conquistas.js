import { lerMeta } from "./meta";
import { ler } from "./armazenamento";

// ---------- Conquistas ----------
// Cada uma é uma função pura sobre o objeto de estatísticas,
// o que torna todas testáveis sem tocar em banco nem em tela.

export const CONQUISTAS = [
  {
    emo: "📖",
    nome: "Primeira página",
    desc: "Adicione sua primeira obra",
    progressoCampo: "totalObras",
    progressoAlvo: 1,
    test: (s) => s.totalObras >= 1,
  },
  {
    emo: "📚",
    nome: "Colecionador",
    desc: "10 obras na estante",
    progressoCampo: "totalObras",
    progressoAlvo: 10,
    test: (s) => s.totalObras >= 10,
  },
  {
    emo: "💯",
    nome: "Centenário",
    desc: "100 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 100,
    test: (s) => s.totalCaps >= 100,
  },
  {
    emo: "🔥",
    nome: "Devorador",
    desc: "500 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 500,
    test: (s) => s.totalCaps >= 500,
  },
  {
    emo: "🐉",
    nome: "Lendário",
    desc: "1000 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 1000,
    test: (s) => s.totalCaps >= 1000,
  },
  {
    emo: "🏁",
    nome: "Fim de jornada",
    desc: "Finalize uma obra",
    progressoCampo: "finalizadas",
    progressoAlvo: 1,
    test: (s) => s.finalizadas >= 1,
  },
  {
    emo: "🏆",
    nome: "Maratonista",
    desc: "5 obras finalizadas",
    progressoCampo: "finalizadas",
    progressoAlvo: 5,
    test: (s) => s.finalizadas >= 5,
  },
  {
    emo: "⭐",
    nome: "Coração dividido",
    desc: "3 favoritos marcados",
    progressoCampo: "favoritos",
    progressoAlvo: 3,
    test: (s) => s.favoritos >= 3,
  },
  {
    emo: "🎯",
    nome: "Crítico",
    desc: "Dê nota a 5 obras",
    progressoCampo: "notasDadas",
    progressoAlvo: 5,
    test: (s) => s.notasDadas >= 5,
  },
  { emo: "👑", nome: "Obra-prima", desc: "Dê nota 10 a alguma obra", test: (s) => s.temNota10 },
  {
    emo: "⚡",
    nome: "Velocista",
    desc: "50 caps em uma semana",
    progressoCampo: "maxSemana",
    progressoAlvo: 50,
    test: (s) => s.maxSemana >= 50,
  },
  {
    emo: "🏷️",
    nome: "Organizado",
    desc: "Use 5 tags diferentes",
    progressoCampo: "numTags",
    progressoAlvo: 5,
    test: (s) => s.numTags >= 5,
  },

  // ---- acervo ----
  {
    emo: "🏛️",
    nome: "Biblioteca",
    desc: "25 obras na estante",
    progressoCampo: "totalObras",
    progressoAlvo: 25,
    test: (s) => s.totalObras >= 25,
  },
  {
    emo: "🌌",
    nome: "Imortal",
    desc: "2500 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 2500,
    test: (s) => s.totalCaps >= 2500,
  },
  {
    emo: "🥇",
    nome: "Ponto final",
    desc: "10 obras finalizadas",
    progressoCampo: "finalizadas",
    progressoAlvo: 10,
    test: (s) => s.finalizadas >= 10,
  },
  {
    emo: "💖",
    nome: "Apaixonado",
    desc: "10 favoritos marcados",
    progressoCampo: "favoritos",
    progressoAlvo: 10,
    test: (s) => s.favoritos >= 10,
  },
  {
    emo: "🗻",
    nome: "Escalada",
    desc: "Chegue ao capítulo 300 de uma obra",
    progressoCampo: "maiorObra",
    progressoAlvo: 300,
    test: (s) => s.maiorObra >= 300,
  },

  // ---- variedade de mídia ----
  {
    emo: "🎪",
    nome: "Multimídia",
    desc: "Use 3 tipos de mídia diferentes",
    progressoCampo: "tiposUsados",
    progressoAlvo: 3,
    test: (s) => s.tiposUsados >= 3,
  },
  {
    emo: "🌈",
    nome: "Sem preferência",
    desc: "Tenha obras dos 6 tipos de mídia",
    progressoCampo: "tiposUsados",
    progressoAlvo: 6,
    test: (s) => s.tiposUsados >= 6,
  },
  {
    emo: "🎬",
    nome: "Cinéfilo",
    desc: "5 filmes na estante",
    progressoCampo: "filmes",
    progressoAlvo: 5,
    test: (s) => s.filmes >= 5,
  },
  {
    emo: "📕",
    nome: "Rato de biblioteca",
    desc: "5 livros na estante",
    progressoCampo: "livros",
    progressoAlvo: 5,
    test: (s) => s.livros >= 5,
  },

  // ---- organização ----
  {
    emo: "🖼️",
    nome: "Estante ilustrada",
    desc: "5 obras com capa",
    progressoCampo: "comCapa",
    progressoAlvo: 5,
    test: (s) => s.comCapa >= 5,
  },
  {
    emo: "📝",
    nome: "Anotador",
    desc: "Deixe anotações em 3 obras",
    progressoCampo: "comNotas",
    progressoAlvo: 3,
    test: (s) => s.comNotas >= 3,
  },
  {
    emo: "📁",
    nome: "Arquivista",
    desc: "Monte 3 pastas de coleção",
    progressoCampo: "pastas",
    progressoAlvo: 3,
    test: (s) => s.pastas >= 3,
  },
  { emo: "✅", nome: "Meta batida", desc: "Cumpra sua meta semanal", test: (s) => s.metaBatida },

  // ---- social ----
  {
    emo: "🤝",
    nome: "Sociável",
    desc: "Adicione seu primeiro amigo",
    progressoCampo: "amigos",
    progressoAlvo: 1,
    test: (s) => s.amigos >= 1,
  },
  {
    emo: "🎉",
    nome: "Rede formada",
    desc: "5 amigos conectados",
    progressoCampo: "amigos",
    progressoAlvo: 5,
    test: (s) => s.amigos >= 5,
  },
  {
    emo: "📥",
    nome: "Boa indicação",
    desc: "Importe uma obra da estante de um amigo",
    progressoCampo: "importadas",
    progressoAlvo: 1,
    test: (s) => s.importadas >= 1,
  },

  // ---- ritmo de leitura ----
  {
    emo: "🌱",
    nome: "Fila cheia",
    desc: "5 obras esperando em Começar",
    progressoCampo: "naFila",
    progressoAlvo: 5,
    test: (s) => s.naFila >= 5,
  },
  {
    emo: "🧭",
    nome: "Malabarista",
    desc: "10 obras em andamento ao mesmo tempo",
    progressoCampo: "lendoAgora",
    progressoAlvo: 10,
    test: (s) => s.lendoAgora >= 10,
  },
  {
    emo: "🧵",
    nome: "Saga sem fim",
    desc: "Chegue ao capítulo 1000 de uma obra",
    progressoCampo: "maiorObra",
    progressoAlvo: 1000,
    test: (s) => s.maiorObra >= 1000,
  },
  {
    emo: "🚀",
    nome: "Além do horizonte",
    desc: "5000 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 5000,
    test: (s) => s.totalCaps >= 5000,
  },
  {
    emo: "🎞️",
    nome: "Segunda temporada",
    desc: "Acompanhe uma obra na temporada 2 ou além",
    progressoCampo: "maiorTemporada",
    progressoAlvo: 2,
    test: (s) => s.maiorTemporada >= 2,
  },

  // ---- curadoria ----
  {
    emo: "🔗",
    nome: "Tudo à mão",
    desc: "Salve o link de 5 obras",
    progressoCampo: "comLink",
    progressoAlvo: 5,
    test: (s) => s.comLink >= 5,
  },
  {
    emo: "🏅",
    nome: "Júri exigente",
    desc: "Dê nota a 10 obras",
    progressoCampo: "notasDadas",
    progressoAlvo: 10,
    test: (s) => s.notasDadas >= 10,
  },
  {
    emo: "🌟",
    nome: "Padrão ouro",
    desc: "3 obras com nota 10",
    progressoCampo: "notas10",
    progressoAlvo: 3,
    test: (s) => s.notas10 >= 3,
  },
  {
    emo: "🎨",
    nome: "Taxonomista",
    desc: "Use 15 tags diferentes",
    progressoCampo: "numTags",
    progressoAlvo: 15,
    test: (s) => s.numTags >= 15,
  },

  // ---- comunidade ----
  {
    emo: "🫂",
    nome: "Em boa companhia",
    desc: "Participe de um grupo",
    progressoCampo: "numGrupos",
    progressoAlvo: 1,
    test: (s) => s.numGrupos >= 1,
  },
  {
    emo: "🏟️",
    nome: "Comunidade",
    desc: "Participe de 3 grupos",
    progressoCampo: "numGrupos",
    progressoAlvo: 3,
    test: (s) => s.numGrupos >= 3,
  },

  // ---- tempo de casa ----
  {
    emo: "⏳",
    nome: "Um mês de estante",
    desc: "30 dias desde sua primeira obra",
    progressoCampo: "diasEstante",
    progressoAlvo: 30,
    test: (s) => s.diasEstante >= 30,
  },
  {
    emo: "🎂",
    nome: "Um ano juntos",
    desc: "365 dias desde sua primeira obra",
    progressoCampo: "diasEstante",
    progressoAlvo: 365,
    test: (s) => s.diasEstante >= 365,
  },

  // ---- exploradores do app ----
  {
    emo: "💾",
    nome: "Precavido",
    desc: "Exporte um backup da sua estante",
    test: (s) => s.fezBackup,
  },
  { emo: "🌙", nome: "Coruja", desc: "Registre uma leitura entre 0h e 5h", test: (s) => s.coruja },
];

// Monta o objeto que as conquistas recebem.
export function calcularStats(obras, { amigos = 0, grupos = 0, maxSemana = 0 } = {}) {
  const notas = obras.map((it) => Number(it.rating)).filter((n) => !isNaN(n) && n > 0);
  const tags = new Set();
  obras.forEach((it) => (it.tags || []).forEach((t) => tags.add(t)));
  const meta = lerMeta();

  const datas = obras.map((it) => new Date(it.created_at).getTime()).filter((t) => !isNaN(t));

  return {
    totalObras: obras.length,
    // ---------- `totalCaps` mistura, e continua misturando ----------
    // Ele soma `chapter` sem olhar `tipo`, e as unidades são quatro:
    // capítulo (mangá), episódio (série, dorama, anime), página (livro)
    // e MINUTO (filme). Um filme de duas horas vale 120 aqui.
    //
    // As cinco conquistas que dependem dele foram RELABELADAS e não
    // recalculadas, e a diferença é a decisão: passar o `test` a contar
    // por unidade trancaria de volta uma conquista que alguém já abriu —
    // exatamente o estrago pelo qual a normalização por peso foi
    // recusada. Uma conquista aberta não fecha.
    //
    // Onde o número é mostrado sem ser um limiar, o certo dá para fazer:
    // o quadro "Lidos" do `StatsModal` passou a `somaPorUnidade`.
    totalCaps: obras.reduce((s, it) => s + (Number(it.chapter) || 0), 0),
    finalizadas: obras.filter((it) => it.status === "finalizado").length,
    favoritos: obras.filter((it) => it.favorite).length,
    notasDadas: notas.length,
    notas10: notas.filter((n) => n >= 10).length,
    temNota10: notas.some((n) => n >= 10),
    numTags: tags.size,
    tiposUsados: new Set(obras.map((it) => it.tipo || "manga")).size,
    filmes: obras.filter((it) => it.tipo === "filme").length,
    livros: obras.filter((it) => it.tipo === "livro").length,
    comCapa: obras.filter((it) => it.cover_url).length,
    comNotas: obras.filter((it) => (it.notes || "").trim()).length,
    comLink: obras.filter((it) => (it.link || "").trim()).length,
    pastas: new Set(obras.map((it) => it.serie).filter(Boolean)).size,
    importadas: obras.filter((it) => it.compartilhada_de).length,
    naFila: obras.filter((it) => it.status === "comecar").length,
    lendoAgora: obras.filter((it) => it.status === "lendo").length,
    maiorObra: obras.reduce((m, it) => Math.max(m, Number(it.chapter) || 0), 0),
    maiorTemporada: obras.reduce((m, it) => Math.max(m, Number(it.temporada) || 0), 0),
    diasEstante: datas.length ? Math.floor((Date.now() - Math.min(...datas)) / 86400000) : 0,
    metaBatida: meta.alvo > 0 && meta.lidos >= meta.alvo,
    amigos,
    numGrupos: grupos,
    maxSemana,
    fezBackup: ler("achv:backup") === "1",
    coruja: ler("achv:coruja") === "1",
  };
}

export const contarDesbloqueadas = (stats) => CONQUISTAS.filter((c) => c.test(stats)).length;

// ---------- Progresso das conquistas ----------
// `progressoCampo`/`progressoAlvo`, ao lado do `test` de cada uma acima,
// dizem o que mostrar na barra ("347/500"). Precisam ser anotados à mão
// e não lidos do CÓDIGO do teste (via `Function.prototype.toString()`):
// a versão anterior fazia isso com uma regex torcendo o texto fonte de
// `test`, e o build de produção MINIFICA esse texto — o parâmetro `s`
// virava `e`, a regex parava de bater, e a barra de progresso sumia
// para as 44 conquistas em produção (funcionava só em `npm run dev` e
// nos testes, que rodam sobre o código não minificado).
// Conquistas de sim/não não têm as duas chaves — devolvem null.
export function progressoDe(conquista, stats) {
  const { progressoCampo: campo, progressoAlvo: alvo } = conquista;
  if (!campo || !alvo) return null;

  const atual = Number(stats[campo]) || 0;

  return {
    atual: Math.min(atual, alvo),
    alvo,
    pct: Math.max(0, Math.min(100, Math.round((atual / alvo) * 100))),
  };
}
