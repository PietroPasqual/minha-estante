import { lerMeta } from "./meta";
import { ler } from "./armazenamento";

// ---------- Conquistas ----------
// Cada uma é uma função pura sobre o objeto de estatísticas,
// o que torna todas testáveis sem tocar em banco nem em tela.
//
// ---------- o `id` é o nome de verdade, e nunca muda ----------
// O `nome` é texto de interface: ele pode ser reescrito por gosto, por
// clareza ou por tradução. O `id` não — ele é o que fica guardado no
// banco de outra pessoa.
//
// Por que isso passou a importar: as INSÍGNIAS (Fase 2) guardam
// conquistas em `perfis.insignias`, e um `text[]` de nomes viraria lixo
// no dia em que alguém achasse que "Coração dividido" fica melhor como
// "Coração repartido". Com id, renomear é trocar uma string de tela.
//
// ---------- e o `perfis.titulo` continua guardando o NOME ----------
// De propósito, e não por esquecimento. Ele está em produção, dentro de
// um CHECK com 43 literais, e é lido pelo `anon` através da
// `aparencia_publica`. Migrá-lo exigiria um mapa nome->id escrito à
// mão, aplicado uma vez, sem volta — e um item errado apaga o título de
// alguém em silêncio.
//
// O preço de conviver com os dois é o banco conhecer duas listas por um
// tempo. Está registrado no item 29 do PENDENTE.md, e a migração fica
// FÁCIL justamente por os ids já existirem e estarem testados: vira um
// `update ... from (values ...)` conferível, em vez de um mapa escrito
// hoje no escuro.
//
// Os ids estão travados por teste (`lib/conquistas-ids.test.js`), que
// guarda a lista inteira como retrato: acrescentar conquista passa,
// mudar ou remover um id existente não.

export const CONQUISTAS = [
  {
    emo: "📖",
    id: "primeira-pagina",
    nome: "Primeira página",
    desc: "Adicione sua primeira obra",
    progressoCampo: "totalObras",
    progressoAlvo: 1,
    test: (s) => s.totalObras >= 1,
  },
  {
    emo: "📚",
    id: "colecionador",
    nome: "Colecionador",
    desc: "10 obras na estante",
    progressoCampo: "totalObras",
    progressoAlvo: 10,
    test: (s) => s.totalObras >= 10,
  },
  {
    emo: "💯",
    id: "centenario",
    nome: "Centenário",
    desc: "100 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 100,
    test: (s) => s.totalCaps >= 100,
  },
  {
    emo: "🔥",
    id: "devorador",
    nome: "Devorador",
    desc: "500 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 500,
    test: (s) => s.totalCaps >= 500,
  },
  {
    emo: "🐉",
    id: "lendario",
    nome: "Lendário",
    desc: "1000 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 1000,
    test: (s) => s.totalCaps >= 1000,
  },
  {
    emo: "🏁",
    id: "fim-de-jornada",
    nome: "Fim de jornada",
    desc: "Finalize uma obra",
    progressoCampo: "finalizadas",
    progressoAlvo: 1,
    test: (s) => s.finalizadas >= 1,
  },
  {
    emo: "🏆",
    id: "maratonista",
    nome: "Maratonista",
    desc: "5 obras finalizadas",
    progressoCampo: "finalizadas",
    progressoAlvo: 5,
    test: (s) => s.finalizadas >= 5,
  },
  {
    emo: "⭐",
    id: "coracao-dividido",
    nome: "Coração dividido",
    desc: "3 favoritos marcados",
    progressoCampo: "favoritos",
    progressoAlvo: 3,
    test: (s) => s.favoritos >= 3,
  },
  {
    emo: "🎯",
    id: "critico",
    nome: "Crítico",
    desc: "Dê nota a 5 obras",
    progressoCampo: "notasDadas",
    progressoAlvo: 5,
    test: (s) => s.notasDadas >= 5,
  },
  {
    emo: "👑",
    id: "obra-prima",
    nome: "Obra-prima",
    desc: "Dê nota 10 a alguma obra",
    test: (s) => s.temNota10,
  },
  {
    emo: "⚡",
    id: "velocista",
    nome: "Velocista",
    desc: "50 caps em uma semana",
    progressoCampo: "maxSemana",
    progressoAlvo: 50,
    test: (s) => s.maxSemana >= 50,
  },
  {
    emo: "🏷️",
    id: "organizado",
    nome: "Organizado",
    desc: "Use 5 tags diferentes",
    progressoCampo: "numTags",
    progressoAlvo: 5,
    test: (s) => s.numTags >= 5,
  },

  // ---- acervo ----
  {
    emo: "🏛️",
    id: "biblioteca",
    nome: "Biblioteca",
    desc: "25 obras na estante",
    progressoCampo: "totalObras",
    progressoAlvo: 25,
    test: (s) => s.totalObras >= 25,
  },
  {
    emo: "🌌",
    id: "imortal",
    nome: "Imortal",
    desc: "2500 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 2500,
    test: (s) => s.totalCaps >= 2500,
  },
  {
    emo: "🥇",
    id: "ponto-final",
    nome: "Ponto final",
    desc: "10 obras finalizadas",
    progressoCampo: "finalizadas",
    progressoAlvo: 10,
    test: (s) => s.finalizadas >= 10,
  },
  {
    emo: "💖",
    id: "apaixonado",
    nome: "Apaixonado",
    desc: "10 favoritos marcados",
    progressoCampo: "favoritos",
    progressoAlvo: 10,
    test: (s) => s.favoritos >= 10,
  },
  {
    emo: "🗻",
    id: "escalada",
    nome: "Escalada",
    desc: "Chegue ao capítulo 300 de uma obra",
    progressoCampo: "maiorObra",
    progressoAlvo: 300,
    test: (s) => s.maiorObra >= 300,
  },

  // ---- variedade de mídia ----
  {
    emo: "🎪",
    id: "multimidia",
    nome: "Multimídia",
    desc: "Use 3 tipos de mídia diferentes",
    progressoCampo: "tiposUsados",
    progressoAlvo: 3,
    test: (s) => s.tiposUsados >= 3,
  },
  {
    emo: "🌈",
    id: "sem-preferencia",
    nome: "Sem preferência",
    desc: "Tenha obras dos 6 tipos de mídia",
    progressoCampo: "tiposUsados",
    progressoAlvo: 6,
    test: (s) => s.tiposUsados >= 6,
  },
  {
    emo: "🎬",
    id: "cinefilo",
    nome: "Cinéfilo",
    desc: "5 filmes na estante",
    progressoCampo: "filmes",
    progressoAlvo: 5,
    test: (s) => s.filmes >= 5,
  },
  {
    emo: "📕",
    id: "rato-de-biblioteca",
    nome: "Rato de biblioteca",
    desc: "5 livros na estante",
    progressoCampo: "livros",
    progressoAlvo: 5,
    test: (s) => s.livros >= 5,
  },

  // ---- organização ----
  {
    emo: "🖼️",
    id: "estante-ilustrada",
    nome: "Estante ilustrada",
    desc: "5 obras com capa",
    progressoCampo: "comCapa",
    progressoAlvo: 5,
    test: (s) => s.comCapa >= 5,
  },
  {
    emo: "📝",
    id: "anotador",
    nome: "Anotador",
    desc: "Deixe anotações em 3 obras",
    progressoCampo: "comNotas",
    progressoAlvo: 3,
    test: (s) => s.comNotas >= 3,
  },
  {
    emo: "📁",
    id: "arquivista",
    nome: "Arquivista",
    desc: "Monte 3 pastas de coleção",
    progressoCampo: "pastas",
    progressoAlvo: 3,
    test: (s) => s.pastas >= 3,
  },
  {
    emo: "✅",
    id: "meta-batida",
    nome: "Meta batida",
    desc: "Cumpra sua meta semanal",
    test: (s) => s.metaBatida,
  },

  // ---- social ----
  {
    emo: "🤝",
    id: "sociavel",
    nome: "Sociável",
    desc: "Adicione seu primeiro amigo",
    progressoCampo: "amigos",
    progressoAlvo: 1,
    test: (s) => s.amigos >= 1,
  },
  {
    emo: "🎉",
    id: "rede-formada",
    nome: "Rede formada",
    desc: "5 amigos conectados",
    progressoCampo: "amigos",
    progressoAlvo: 5,
    test: (s) => s.amigos >= 5,
  },
  {
    emo: "📥",
    id: "boa-indicacao",
    nome: "Boa indicação",
    desc: "Importe uma obra da estante de um amigo",
    progressoCampo: "importadas",
    progressoAlvo: 1,
    test: (s) => s.importadas >= 1,
  },

  // ---- ritmo de leitura ----
  {
    emo: "🌱",
    id: "fila-cheia",
    nome: "Fila cheia",
    desc: "5 obras esperando na Fila",
    progressoCampo: "naFila",
    progressoAlvo: 5,
    test: (s) => s.naFila >= 5,
  },
  {
    emo: "🧭",
    id: "malabarista",
    nome: "Malabarista",
    desc: "10 obras em andamento ao mesmo tempo",
    progressoCampo: "lendoAgora",
    progressoAlvo: 10,
    test: (s) => s.lendoAgora >= 10,
  },
  {
    emo: "🧵",
    id: "saga-sem-fim",
    nome: "Saga sem fim",
    desc: "Chegue ao capítulo 1000 de uma obra",
    progressoCampo: "maiorObra",
    progressoAlvo: 1000,
    test: (s) => s.maiorObra >= 1000,
  },
  {
    emo: "🚀",
    id: "alem-do-horizonte",
    nome: "Além do horizonte",
    desc: "5000 entre capítulo, episódio, página e minuto",
    progressoCampo: "totalCaps",
    progressoAlvo: 5000,
    test: (s) => s.totalCaps >= 5000,
  },
  {
    emo: "🎞️",
    id: "segunda-temporada",
    nome: "Segunda temporada",
    desc: "Acompanhe uma obra na temporada 2 ou além",
    progressoCampo: "maiorTemporada",
    progressoAlvo: 2,
    test: (s) => s.maiorTemporada >= 2,
  },

  // ---- curadoria ----
  {
    emo: "🔗",
    id: "tudo-a-mao",
    nome: "Tudo à mão",
    desc: "Salve o link de 5 obras",
    progressoCampo: "comLink",
    progressoAlvo: 5,
    test: (s) => s.comLink >= 5,
  },
  {
    emo: "🏅",
    id: "juri-exigente",
    nome: "Júri exigente",
    desc: "Dê nota a 10 obras",
    progressoCampo: "notasDadas",
    progressoAlvo: 10,
    test: (s) => s.notasDadas >= 10,
  },
  {
    emo: "🌟",
    id: "padrao-ouro",
    nome: "Padrão ouro",
    desc: "3 obras com nota 10",
    progressoCampo: "notas10",
    progressoAlvo: 3,
    test: (s) => s.notas10 >= 3,
  },
  {
    emo: "🎨",
    id: "taxonomista",
    nome: "Taxonomista",
    desc: "Use 15 tags diferentes",
    progressoCampo: "numTags",
    progressoAlvo: 15,
    test: (s) => s.numTags >= 15,
  },

  // ---- comunidade ----
  {
    emo: "🫂",
    id: "em-boa-companhia",
    nome: "Em boa companhia",
    desc: "Participe de um grupo",
    progressoCampo: "numGrupos",
    progressoAlvo: 1,
    test: (s) => s.numGrupos >= 1,
  },
  {
    emo: "🏟️",
    id: "comunidade",
    nome: "Comunidade",
    desc: "Participe de 3 grupos",
    progressoCampo: "numGrupos",
    progressoAlvo: 3,
    test: (s) => s.numGrupos >= 3,
  },

  // ---- tempo de casa ----
  {
    emo: "⏳",
    id: "um-mes-de-estante",
    nome: "Um mês de estante",
    desc: "30 dias desde sua primeira obra",
    progressoCampo: "diasEstante",
    progressoAlvo: 30,
    test: (s) => s.diasEstante >= 30,
  },
  {
    emo: "🎂",
    id: "um-ano-juntos",
    nome: "Um ano juntos",
    desc: "365 dias desde sua primeira obra",
    progressoCampo: "diasEstante",
    progressoAlvo: 365,
    test: (s) => s.diasEstante >= 365,
  },

  // ---- exploradores do app ----
  {
    emo: "💾",
    id: "precavido",
    nome: "Precavido",
    desc: "Exporte um backup da sua estante",
    test: (s) => s.fezBackup,
  },
  {
    emo: "🌙",
    id: "coruja",
    nome: "Coruja",
    desc: "Registre uma leitura entre 0h e 5h",
    test: (s) => s.coruja,
  },
];

// ---------- a Coruja sai da CONTA, e não só do aparelho ----------
// Ela era só a marca `achv:coruja`, gravada no aparelho em que a leitura
// aconteceu. O "Sair" apaga as marcas `achv:` (ver `PREFIXOS_DA_CONTA`
// em lib/cache.js, para a conquista de uma conta não aparecer na
// seguinte), e outro aparelho nunca teve a marca. Em 24/09 o dono tinha
// 47 leituras entre 0h e 5h nos últimos seis meses, e a Coruja não
// ficava: sumia a cada saída.
//
// O histórico de leituras (`leituras.created_at`) é da conta e já está
// na loja (os seis meses do `leiturasRecentes`). A hora é a do aparelho
// que desenha, a mesma que a marca usava ao gravar. A marca continua
// valendo junto: ela cobre a leitura feita sem rede, que só chega ao
// banco depois.
/** @param {{ delta?: number, created_at?: string }[]|null|undefined} leituras */
export const leuDeMadrugada = (leituras) =>
  (leituras || []).some(
    (l) => !!l && Number(l.delta) > 0 && new Date(String(l.created_at)).getHours() < 5
  );

// Monta o objeto que as conquistas recebem.
export function calcularStats(
  obras,
  { amigos = 0, grupos = 0, maxSemana = 0, leituras = [] } = {}
) {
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
    coruja: ler("achv:coruja") === "1" || leuDeMadrugada(leituras),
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

// ---------- achar uma conquista pelo id ----------
// Devolve `null` para id desconhecido — de um banco à frente do app, ou
// de alguém escrevendo direto na API. Quem chama trata isso como "esta
// insígnia não existe", que é o mesmo caminho do `corDoPerfil`.
/**
 * @param {string|null|undefined} id
 * @returns {object|null}
 */
export const conquistaPorId = (id) => CONQUISTAS.find((c) => c.id === id) || null;

// ---------- os ids que ESTA pessoa desbloqueou ----------
// Na ordem da lista, que vai do mais fácil ao mais difícil — a mesma
// ordem que o `titulosDisponiveis` usa, e pelo mesmo motivo: quem abre a
// grade de insígnias vê primeiro o que conquistou primeiro.
//
// Sem `stats` devolve lista vazia, e não a lista toda: o padrão de quem
// ainda não foi medido é "nada desbloqueado", nunca "tudo liberado".
/**
 * @param {object|null|undefined} stats
 * @returns {string[]}
 */
export function idsDesbloqueados(stats) {
  if (!stats) return [];
  return CONQUISTAS.filter((c) => c.test(stats)).map((c) => c.id);
}

// ---------- as que estão quase saindo ----------
// Uma conquista em 98/100 ficava perdida no meio das quarenta e tantas,
// misturada com as abertas e com as que nem começaram. As três trancadas
// com MAIS progresso vão para uma faixa própria, no alto. Zero por cento
// não entra: "quase lá" com a barra vazia é mentira.
export function quaseLa(stats, quantas = 3) {
  return CONQUISTAS.filter((c) => !c.test(stats))
    .map((c) => ({ c, prog: progressoDe(c, stats) }))
    .filter(({ prog }) => prog && prog.pct > 0)
    .sort((a, b) => b.prog.pct - a.prog.pct)
    .slice(0, quantas);
}
