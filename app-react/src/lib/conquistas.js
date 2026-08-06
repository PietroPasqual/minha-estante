import { lerMeta } from "./meta";

// ---------- Conquistas ----------
// Cada uma é uma função pura sobre o objeto de estatísticas,
// o que torna todas testáveis sem tocar em banco nem em tela.

export const CONQUISTAS = [
  {
    emo: "📖",
    nome: "Primeira página",
    desc: "Adicione sua primeira obra",
    test: (s) => s.totalObras >= 1,
  },
  { emo: "📚", nome: "Colecionador", desc: "10 obras na estante", test: (s) => s.totalObras >= 10 },
  { emo: "💯", nome: "Centenário", desc: "100 capítulos lidos", test: (s) => s.totalCaps >= 100 },
  { emo: "🔥", nome: "Devorador", desc: "500 capítulos lidos", test: (s) => s.totalCaps >= 500 },
  { emo: "🐉", nome: "Lendário", desc: "1000 capítulos lidos", test: (s) => s.totalCaps >= 1000 },
  { emo: "🏁", nome: "Fim de jornada", desc: "Finalize uma obra", test: (s) => s.finalizadas >= 1 },
  { emo: "🏆", nome: "Maratonista", desc: "5 obras finalizadas", test: (s) => s.finalizadas >= 5 },
  {
    emo: "⭐",
    nome: "Coração dividido",
    desc: "3 favoritos marcados",
    test: (s) => s.favoritos >= 3,
  },
  { emo: "🎯", nome: "Crítico", desc: "Dê nota a 5 obras", test: (s) => s.notasDadas >= 5 },
  { emo: "👑", nome: "Obra-prima", desc: "Dê nota 10 a alguma obra", test: (s) => s.temNota10 },
  { emo: "⚡", nome: "Velocista", desc: "50 caps em uma semana", test: (s) => s.maxSemana >= 50 },
  { emo: "🏷️", nome: "Organizado", desc: "Use 5 tags diferentes", test: (s) => s.numTags >= 5 },

  // ---- acervo ----
  { emo: "🏛️", nome: "Biblioteca", desc: "25 obras na estante", test: (s) => s.totalObras >= 25 },
  { emo: "🌌", nome: "Imortal", desc: "2500 capítulos lidos", test: (s) => s.totalCaps >= 2500 },
  {
    emo: "🥇",
    nome: "Ponto final",
    desc: "10 obras finalizadas",
    test: (s) => s.finalizadas >= 10,
  },
  { emo: "💖", nome: "Apaixonado", desc: "10 favoritos marcados", test: (s) => s.favoritos >= 10 },
  {
    emo: "🗻",
    nome: "Escalada",
    desc: "Chegue ao capítulo 300 de uma obra",
    test: (s) => s.maiorObra >= 300,
  },

  // ---- variedade de mídia ----
  {
    emo: "🎪",
    nome: "Multimídia",
    desc: "Use 3 tipos de mídia diferentes",
    test: (s) => s.tiposUsados >= 3,
  },
  {
    emo: "🌈",
    nome: "Sem preferência",
    desc: "Tenha obras dos 6 tipos de mídia",
    test: (s) => s.tiposUsados >= 6,
  },
  { emo: "🎬", nome: "Cinéfilo", desc: "5 filmes na estante", test: (s) => s.filmes >= 5 },
  {
    emo: "📕",
    nome: "Rato de biblioteca",
    desc: "5 livros na estante",
    test: (s) => s.livros >= 5,
  },

  // ---- organização ----
  { emo: "🖼️", nome: "Estante ilustrada", desc: "5 obras com capa", test: (s) => s.comCapa >= 5 },
  { emo: "📝", nome: "Anotador", desc: "Deixe anotações em 3 obras", test: (s) => s.comNotas >= 3 },
  { emo: "📁", nome: "Arquivista", desc: "Monte 3 pastas de coleção", test: (s) => s.pastas >= 3 },
  { emo: "✅", nome: "Meta batida", desc: "Cumpra sua meta semanal", test: (s) => s.metaBatida },

  // ---- social ----
  { emo: "🤝", nome: "Sociável", desc: "Adicione seu primeiro amigo", test: (s) => s.amigos >= 1 },
  { emo: "🎉", nome: "Rede formada", desc: "5 amigos conectados", test: (s) => s.amigos >= 5 },
  {
    emo: "📥",
    nome: "Boa indicação",
    desc: "Importe uma obra da estante de um amigo",
    test: (s) => s.importadas >= 1,
  },

  // ---- ritmo de leitura ----
  {
    emo: "🌱",
    nome: "Fila cheia",
    desc: "5 obras esperando em Começar",
    test: (s) => s.naFila >= 5,
  },
  {
    emo: "🧭",
    nome: "Malabarista",
    desc: "10 obras em andamento ao mesmo tempo",
    test: (s) => s.lendoAgora >= 10,
  },
  {
    emo: "🧵",
    nome: "Saga sem fim",
    desc: "Chegue ao capítulo 1000 de uma obra",
    test: (s) => s.maiorObra >= 1000,
  },
  {
    emo: "🚀",
    nome: "Além do horizonte",
    desc: "5000 capítulos lidos",
    test: (s) => s.totalCaps >= 5000,
  },
  {
    emo: "🎞️",
    nome: "Segunda temporada",
    desc: "Acompanhe uma obra na temporada 2 ou além",
    test: (s) => s.maiorTemporada >= 2,
  },

  // ---- curadoria ----
  { emo: "🔗", nome: "Tudo à mão", desc: "Salve o link de 5 obras", test: (s) => s.comLink >= 5 },
  { emo: "🏅", nome: "Júri exigente", desc: "Dê nota a 10 obras", test: (s) => s.notasDadas >= 10 },
  { emo: "🌟", nome: "Padrão ouro", desc: "3 obras com nota 10", test: (s) => s.notas10 >= 3 },
  { emo: "🎨", nome: "Taxonomista", desc: "Use 15 tags diferentes", test: (s) => s.numTags >= 15 },

  // ---- comunidade ----
  {
    emo: "🫂",
    nome: "Em boa companhia",
    desc: "Participe de um grupo",
    test: (s) => s.numGrupos >= 1,
  },
  { emo: "🏟️", nome: "Comunidade", desc: "Participe de 3 grupos", test: (s) => s.numGrupos >= 3 },

  // ---- tempo de casa ----
  {
    emo: "⏳",
    nome: "Um mês de estante",
    desc: "30 dias desde sua primeira obra",
    test: (s) => s.diasEstante >= 30,
  },
  {
    emo: "🎂",
    nome: "Um ano juntos",
    desc: "365 dias desde sua primeira obra",
    test: (s) => s.diasEstante >= 365,
  },

  // ---- exploradores do app ----
  {
    emo: "💾",
    nome: "Precavido",
    desc: "Exporte um backup da sua estante",
    test: (s) => s.fezBackup,
  },
  {
    emo: "📽️",
    nome: "Retrospectiva",
    desc: "Veja seu Wrapped pela primeira vez",
    test: (s) => s.viuWrapped,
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
    fezBackup: localStorage.getItem("achv:backup") === "1",
    viuWrapped: localStorage.getItem("achv:wrapped") === "1",
    coruja: localStorage.getItem("achv:coruja") === "1",
  };
}

export const contarDesbloqueadas = (stats) => CONQUISTAS.filter((c) => c.test(stats)).length;

// ---------- Progresso das conquistas ----------
// Em vez de anotar o alvo em cada uma das 44 (e correr o risco de a anotação
// divergir do teste), o progresso é lido do próprio código do teste:
// "s.totalCaps >= 500" devolve campo "totalCaps" e alvo 500.
// Conquistas de sim/não não têm progresso — devolvem null.
const ALVO = /s\.(\w+)\s*>=\s*(\d+)/;

export function progressoDe(conquista, stats) {
  const m = ALVO.exec(String(conquista.test));
  if (!m) return null;

  const [, campo, alvoTexto] = m;
  const alvo = Number(alvoTexto);
  const atual = Number(stats[campo]) || 0;
  if (!alvo) return null;

  return {
    atual: Math.min(atual, alvo),
    alvo,
    pct: Math.max(0, Math.min(100, Math.round((atual / alvo) * 100))),
  };
}
