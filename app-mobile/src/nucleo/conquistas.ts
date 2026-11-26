import type { Leitura } from "@/nucleo/streak";

// ---------- as conquistas (Passo 12b, ADR 0038) ----------
// Porte de `lib/conquistas.js`, conferido por vetor: a lista (id, nome,
// descrição, ícone da web) e as regras. O `id` é o nome de verdade e nunca
// muda — é o que fica guardado em `perfis.insignias` de quem escolheu; o
// `nome` é texto de tela, e é ele que `perfis.titulo` guarda (ver o
// cabeçalho da web).
//
// Na web cada conquista traz a regra como função E, à parte, o campo e o
// alvo da barra de progresso — e as duas coisas dizem a mesma coisa em
// todas as 39 conquistas numéricas ("campo ≥ alvo"; o vetor confere). Aqui
// a tabela diz uma vez só: `[campo, alvo]` gera a regra e a barra. As
// quatro de sim ou não ("obra-prima", "meta batida", "precavido",
// "coruja") nomeiam o campo booleano e não têm barra.

export type Stats = {
  totalObras: number;
  totalCaps: number;
  finalizadas: number;
  favoritos: number;
  notasDadas: number;
  notas10: number;
  temNota10: boolean;
  numTags: number;
  tiposUsados: number;
  filmes: number;
  livros: number;
  comCapa: number;
  comNotas: number;
  comLink: number;
  pastas: number;
  importadas: number;
  naFila: number;
  lendoAgora: number;
  maiorObra: number;
  maiorTemporada: number;
  diasEstante: number;
  metaBatida: boolean;
  amigos: number;
  numGrupos: number;
  maxSemana: number;
  fezBackup: boolean;
  coruja: boolean;
};

type CampoNumerico = { [K in keyof Stats]: Stats[K] extends number ? K : never }[keyof Stats];
type CampoBooleano = { [K in keyof Stats]: Stats[K] extends boolean ? K : never }[keyof Stats];

export type Conquista = {
  emo: string;
  id: string;
  nome: string;
  desc: string;
  progressoCampo?: CampoNumerico;
  progressoAlvo?: number;
  test: (s: Stats) => boolean;
};

type Linha = [string, string, string, string, [CampoNumerico, number] | CampoBooleano];

// prettier-ignore
const TABELA: Linha[] = [
  ["📖", "primeira-pagina", "Primeira página", "Adicione sua primeira obra", ["totalObras", 1]],
  ["📚", "colecionador", "Colecionador", "10 obras na estante", ["totalObras", 10]],
  ["💯", "centenario", "Centenário", "100 entre capítulo, episódio, página e minuto", ["totalCaps", 100]],
  ["🔥", "devorador", "Devorador", "500 entre capítulo, episódio, página e minuto", ["totalCaps", 500]],
  ["🐉", "lendario", "Lendário", "1000 entre capítulo, episódio, página e minuto", ["totalCaps", 1000]],
  ["🏁", "fim-de-jornada", "Fim de jornada", "Finalize uma obra", ["finalizadas", 1]],
  ["🏆", "maratonista", "Maratonista", "5 obras finalizadas", ["finalizadas", 5]],
  ["⭐", "coracao-dividido", "Coração dividido", "3 favoritos marcados", ["favoritos", 3]],
  ["🎯", "critico", "Crítico", "Dê nota a 5 obras", ["notasDadas", 5]],
  ["👑", "obra-prima", "Obra-prima", "Dê nota 10 a alguma obra", "temNota10"],
  ["⚡", "velocista", "Velocista", "50 caps em uma semana", ["maxSemana", 50]],
  ["🏷️", "organizado", "Organizado", "Use 5 tags diferentes", ["numTags", 5]],
  ["🏛️", "biblioteca", "Biblioteca", "25 obras na estante", ["totalObras", 25]],
  ["🌌", "imortal", "Imortal", "2500 entre capítulo, episódio, página e minuto", ["totalCaps", 2500]],
  ["🥇", "ponto-final", "Ponto final", "10 obras finalizadas", ["finalizadas", 10]],
  ["💖", "apaixonado", "Apaixonado", "10 favoritos marcados", ["favoritos", 10]],
  ["🗻", "escalada", "Escalada", "Chegue ao capítulo 300 de uma obra", ["maiorObra", 300]],
  ["🎪", "multimidia", "Multimídia", "Use 3 tipos de mídia diferentes", ["tiposUsados", 3]],
  ["🌈", "sem-preferencia", "Sem preferência", "Tenha obras dos 6 tipos de mídia", ["tiposUsados", 6]],
  ["🎬", "cinefilo", "Cinéfilo", "5 filmes na estante", ["filmes", 5]],
  ["📕", "rato-de-biblioteca", "Rato de biblioteca", "5 livros na estante", ["livros", 5]],
  ["🖼️", "estante-ilustrada", "Estante ilustrada", "5 obras com capa", ["comCapa", 5]],
  ["📝", "anotador", "Anotador", "Deixe anotações em 3 obras", ["comNotas", 3]],
  ["📁", "arquivista", "Arquivista", "Monte 3 pastas de coleção", ["pastas", 3]],
  ["✅", "meta-batida", "Meta batida", "Cumpra sua meta semanal", "metaBatida"],
  ["🤝", "sociavel", "Sociável", "Adicione seu primeiro amigo", ["amigos", 1]],
  ["🎉", "rede-formada", "Rede formada", "5 amigos conectados", ["amigos", 5]],
  ["📥", "boa-indicacao", "Boa indicação", "Importe uma obra da estante de um amigo", ["importadas", 1]],
  ["🌱", "fila-cheia", "Fila cheia", "5 obras esperando na Fila", ["naFila", 5]],
  ["🧭", "malabarista", "Malabarista", "10 obras em andamento ao mesmo tempo", ["lendoAgora", 10]],
  ["🧵", "saga-sem-fim", "Saga sem fim", "Chegue ao capítulo 1000 de uma obra", ["maiorObra", 1000]],
  ["🚀", "alem-do-horizonte", "Além do horizonte", "5000 entre capítulo, episódio, página e minuto", ["totalCaps", 5000]],
  ["🎞️", "segunda-temporada", "Segunda temporada", "Acompanhe uma obra na temporada 2 ou além", ["maiorTemporada", 2]],
  ["🔗", "tudo-a-mao", "Tudo à mão", "Salve o link de 5 obras", ["comLink", 5]],
  ["🏅", "juri-exigente", "Júri exigente", "Dê nota a 10 obras", ["notasDadas", 10]],
  ["🌟", "padrao-ouro", "Padrão ouro", "3 obras com nota 10", ["notas10", 3]],
  ["🎨", "taxonomista", "Taxonomista", "Use 15 tags diferentes", ["numTags", 15]],
  ["🫂", "em-boa-companhia", "Em boa companhia", "Participe de um grupo", ["numGrupos", 1]],
  ["🏟️", "comunidade", "Comunidade", "Participe de 3 grupos", ["numGrupos", 3]],
  ["⏳", "um-mes-de-estante", "Um mês de estante", "30 dias desde sua primeira obra", ["diasEstante", 30]],
  ["🎂", "um-ano-juntos", "Um ano juntos", "365 dias desde sua primeira obra", ["diasEstante", 365]],
  ["💾", "precavido", "Precavido", "Exporte um backup da sua estante", "fezBackup"],
  ["🌙", "coruja", "Coruja", "Registre uma leitura entre 0h e 5h", "coruja"],
];

export const CONQUISTAS: Conquista[] = TABELA.map(([emo, id, nome, desc, regra]) => {
  if (typeof regra === "string") {
    return { emo, id, nome, desc, test: (s: Stats) => Boolean(s[regra]) };
  }
  const [campo, alvo] = regra;
  return {
    emo,
    id,
    nome,
    desc,
    progressoCampo: campo,
    progressoAlvo: alvo,
    // A comparação crua da web: um campo que não é número não passa.
    test: (s: Stats) => (s[campo] as unknown as number) >= alvo,
  };
});

// ---------- a madrugada ----------
// Uma leitura (incremento) entre 0h e 5h no relógio do aparelho. A web
// grava também uma marca (`achv:coruja`) para não perder a conquista quando
// a leitura sai da janela de seis meses; o app guarda a dele por conta
// (`recursos/conquistas`).
export const leuDeMadrugada = (leituras: readonly (Leitura | null)[] | null | undefined) =>
  (leituras ?? []).some(
    (l) => !!l && Number(l.delta) > 0 && new Date(String(l.created_at)).getHours() < 5
  );

// ---------- a estante vira o que as conquistas leem ----------
// O que a web lê do `localStorage` (a meta da semana, as marcas do backup e
// da coruja) e do servidor (amigos, grupos, a maior semana), o app recebe
// pronto em `contexto`: quem monta é a tela, com o que o aparelho e o
// servidor disseram. `importadas` também vem de fora: a coluna
// `compartilhada_de` não desce para o aparelho.
export type ObraDaConquista = {
  name?: string | null;
  chapter: unknown;
  status: string;
  favorite: boolean;
  rating: unknown;
  tags: readonly string[] | null;
  tipo: string | null;
  coverUrl: string | null;
  nota: string | null;
  link: string | null;
  serie: string | null;
  temporada: unknown;
  criadaEm: string | null;
};

export type ContextoDasConquistas = {
  amigos?: number;
  grupos?: number;
  importadas?: number;
  maxSemana?: number;
  leituras?: readonly (Leitura | null)[];
  meta?: { alvo: number; lidos: number } | null;
  fezBackup?: boolean;
  coruja?: boolean;
};

const DIA = 86_400_000;

export function calcularStats(
  obras: readonly ObraDaConquista[],
  {
    amigos = 0,
    grupos = 0,
    importadas = 0,
    maxSemana = 0,
    leituras = [],
    meta = null,
    fezBackup = false,
    coruja = false,
  }: ContextoDasConquistas = {},
  agora: number = Date.now()
): Stats {
  const notas = obras.map((o) => Number(o.rating)).filter((n) => !Number.isNaN(n) && n > 0);
  const tags = new Set<string>();
  for (const o of obras) for (const t of o.tags ?? []) tags.add(t);
  // Sem data é "não sei", e não 1970: `new Date(null)` é o instante zero, e
  // a obra sem `criadaEm` (possível no aparelho, nunca no banco) abriria
  // "Um ano juntos" para quem chegou ontem.
  const datas = obras
    .filter((o) => o.criadaEm)
    .map((o) => new Date(o.criadaEm as string).getTime())
    .filter((t) => !Number.isNaN(t));
  return {
    totalObras: obras.length,
    // Soma capítulo, episódio, página e minuto sem olhar o tipo, como a
    // web: as conquistas de "N entre capítulo, episódio, página e minuto"
    // foram reescritas para dizer isso, e uma conquista aberta não fecha.
    totalCaps: obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0),
    finalizadas: obras.filter((o) => o.status === "finalizado").length,
    favoritos: obras.filter((o) => o.favorite).length,
    notasDadas: notas.length,
    notas10: notas.filter((n) => n >= 10).length,
    temNota10: notas.some((n) => n >= 10),
    numTags: tags.size,
    tiposUsados: new Set(obras.map((o) => o.tipo || "manga")).size,
    filmes: obras.filter((o) => o.tipo === "filme").length,
    livros: obras.filter((o) => o.tipo === "livro").length,
    comCapa: obras.filter((o) => o.coverUrl).length,
    comNotas: obras.filter((o) => (o.nota ?? "").trim()).length,
    comLink: obras.filter((o) => (o.link ?? "").trim()).length,
    pastas: new Set(obras.map((o) => o.serie).filter(Boolean)).size,
    importadas,
    naFila: obras.filter((o) => o.status === "comecar").length,
    lendoAgora: obras.filter((o) => o.status === "lendo").length,
    maiorObra: obras.reduce((m, o) => Math.max(m, Number(o.chapter) || 0), 0),
    maiorTemporada: obras.reduce((m, o) => Math.max(m, Number(o.temporada) || 0), 0),
    diasEstante: datas.length ? Math.floor((agora - Math.min(...datas)) / DIA) : 0,
    metaBatida: !!meta && meta.alvo > 0 && meta.lidos >= meta.alvo,
    amigos,
    numGrupos: grupos,
    maxSemana,
    fezBackup,
    coruja: coruja || leuDeMadrugada(leituras),
  };
}

export const contarDesbloqueadas = (stats: Stats): number =>
  CONQUISTAS.filter((c) => c.test(stats)).length;

// "347/500": o atual nunca passa do alvo, e a porcentagem fica entre 0 e
// 100. Conquista de sim ou não não tem barra.
export function progressoDe(
  conquista: Conquista,
  stats: Stats
): { atual: number; alvo: number; pct: number } | null {
  const { progressoCampo: campo, progressoAlvo: alvo } = conquista;
  if (!campo || !alvo) return null;
  const atual = Number(stats[campo]) || 0;
  return {
    atual: Math.min(atual, alvo),
    alvo,
    pct: Math.max(0, Math.min(100, Math.round((atual / alvo) * 100))),
  };
}

export const conquistaPorId = (id: string | null | undefined): Conquista | null =>
  CONQUISTAS.find((c) => c.id === id) ?? null;

// Sem estatística, nada desbloqueado — nunca "tudo liberado".
export function idsDesbloqueados(stats: Stats | null | undefined): string[] {
  if (!stats) return [];
  return CONQUISTAS.filter((c) => c.test(stats)).map((c) => c.id);
}

// ---------- o que a tela pode afirmar de cada uma ----------
// Seis conquistas dependem do servidor (amigos, grupos, obras de amigo e o
// alvo da meta). Antes de qualquer resposta dele, o app não sabe: elas
// ficam "a conferir", e não trancadas — trancada seria afirmar que a pessoa
// não tem o que talvez tenha. A "Precavido" sai de um backup que o app
// ainda não faz (a web guarda a marca no navegador): fica "pela web".
export const DEPENDEM_DO_SERVIDOR = [
  "sociavel",
  "rede-formada",
  "boa-indicacao",
  "em-boa-companhia",
  "comunidade",
  "meta-batida",
] as const;

export const SO_PELA_WEB = ["precavido"] as const;

export type Estado = "feita" | "trancada" | "conferir" | "web";

export type EstadoDaConquista = {
  conquista: Conquista;
  estado: Estado;
  progresso: { atual: number; alvo: number; pct: number } | null;
};

export function estadoDasConquistas(
  stats: Stats,
  { servidorRespondeu }: { servidorRespondeu: boolean }
): EstadoDaConquista[] {
  return CONQUISTAS.map((conquista) => {
    const feita = conquista.test(stats);
    if (feita) return { conquista, estado: "feita", progresso: null };
    if ((SO_PELA_WEB as readonly string[]).includes(conquista.id)) {
      return { conquista, estado: "web", progresso: null };
    }
    if (!servidorRespondeu && (DEPENDEM_DO_SERVIDOR as readonly string[]).includes(conquista.id)) {
      return { conquista, estado: "conferir", progresso: null };
    }
    return { conquista, estado: "trancada", progresso: progressoDe(conquista, stats) };
  });
}
