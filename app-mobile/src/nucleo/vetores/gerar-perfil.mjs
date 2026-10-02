// ---------- O gerador dos vetores do nível, do título e das insígnias ----------
// Ver docs/decisoes/0007 e 0039. `lib/nivel.js` diz quanto XP vale cada
// unidade e onde começa cada nível; `lib/titulos.js`, que títulos uma
// estante pode usar; `lib/insignias.js`, quais insígnias guardadas ainda
// valem, e como a lista muda quando a pessoa sobe, desce, põe ou tira uma.
// O app porta as três em `src/nucleo/perfil.ts`, e este vetor é o que prova
// que as regras são as mesmas.
//
// `insignias.js` importa os ícones (JSX) só para o `desenharInsignias`, que
// o vetor não usa: o pacote os leva junto e nunca os chama.
//
//   cd app-react
//   npx esbuild src/lib/nivel.js src/lib/titulos.js src/lib/insignias.js \
//     --bundle --format=esm --platform=node --jsx=automatic --log-level=error \
//     --outdir=/tmp/claude-0/web-perfil
//   node ../app-mobile/src/nucleo/vetores/gerar-perfil.mjs

import { writeFileSync } from "node:fs";

import {
  BASE,
  EXPOENTE,
  MINUTOS_POR_XP,
  NIVEL_MAXIMO,
  PAGINAS_POR_XP,
  XP_POR_CAPITULO,
  XP_POR_EPISODIO,
  nivelDe,
  nivelDosTotais,
  xpDe,
  xpParaNivel,
} from "/tmp/claude-0/web-perfil/nivel.js";
import {
  TITULO_PADRAO,
  tituloEmUso,
  tituloValido,
  titulosDisponiveis,
} from "/tmp/claude-0/web-perfil/titulos.js";
import {
  INSIGNIAS_EM_TELA_ESTREITA,
  LIMITE_INSIGNIAS,
  alternar,
  insigniasEmUso,
  insigniasGuardadas,
  mover,
} from "/tmp/claude-0/web-perfil/insignias.js";

// ---------- o nível ----------
const constantes = {
  XP_POR_CAPITULO,
  XP_POR_EPISODIO,
  PAGINAS_POR_XP,
  MINUTOS_POR_XP,
  BASE,
  EXPOENTE,
  NIVEL_MAXIMO,
  TITULO_PADRAO,
  LIMITE_INSIGNIAS,
  INSIGNIAS_EM_TELA_ESTREITA,
};

// O JSON não carrega NaN nem Infinity: eles viajam como texto e o teste os
// desfaz. O resto vai como está.
const ESPECIAIS = { NaN: Number.NaN, Infinity: Infinity, "-Infinity": -Infinity };
const paraJson = (v) => (typeof v === "number" && !Number.isFinite(v) ? { especial: String(v) } : v);
const deJson = (v) => (v && typeof v === "object" && "especial" in v ? ESPECIAIS[v.especial] : v);

const niveis = [-1, 0, 1, 1.5, 2, 3, 10, 100, 998, 999, 1000, Number.NaN, Infinity];
const limiares = niveis.map((n) => ({ n: paraJson(n), xp: xpParaNivel(deJson(paraJson(n))) }));

const totais = [
  null,
  {},
  { capitulos: 10 },
  { episodios: 10 },
  { paginas: 19 },
  { paginas: 30 },
  { paginas: 10 },
  { minutos: 6 },
  { minutos: 5 },
  { minutos: 18 },
  { capitulos: "12", episodios: "3", paginas: "200", minutos: "120" },
  { capitulos: "abc", episodios: null, paginas: undefined, minutos: Number.NaN },
  { capitulos: -50, episodios: 2 },
  { capitulos: 1200, episodios: 340, paginas: 15000, minutos: 9000 },
  { capitulos: Infinity, episodios: 3 },
  { paginas: -Infinity, minutos: 24 },
];
const totaisParaJson = (t) =>
  t && Object.fromEntries(Object.entries(t).map(([k, v]) => [k, paraJson(v)]));
const xps = totais.map((t) => ({
  totais: totaisParaJson(t),
  xp: xpDe(t),
  nivel: nivelDosTotais(t),
}));

// Cada limiar de nível um abaixo, nele e um acima — e os que não são
// número, os negativos, os quebrados e o teto.
const pontos = [Number.NaN, -5, 0, 12.4, 12.6, "abc", null, "60", 1e9];
for (const n of [2, 3, 4, 5, 6, 10, 11, 25, 50, 100, 500, 998, 999]) {
  const x = xpParaNivel(n);
  pontos.push(x - 1, x, x + 1);
}
const porXp = pontos.map((xp) => ({ xp: paraJson(xp), nivel: nivelDe(deJson(paraJson(xp))) }));

// ---------- o título e as insígnias ----------
// Um objeto de estatísticas zerado (nada aberto), um com quatro conquistas
// abertas e um com quase todas: o que a web libera em cada um é o vetor.
const ZERO = {
  totalObras: 0,
  totalCaps: 0,
  finalizadas: 0,
  favoritos: 0,
  notasDadas: 0,
  notas10: 0,
  temNota10: false,
  numTags: 0,
  tiposUsados: 0,
  filmes: 0,
  livros: 0,
  comCapa: 0,
  comNotas: 0,
  comLink: 0,
  pastas: 0,
  importadas: 0,
  naFila: 0,
  lendoAgora: 0,
  maiorObra: 0,
  maiorTemporada: 0,
  diasEstante: 0,
  metaBatida: false,
  amigos: 0,
  numGrupos: 0,
  maxSemana: 0,
  fezBackup: false,
  coruja: false,
};
const POUCAS = { ...ZERO, totalObras: 10, totalCaps: 120, favoritos: 1, amigos: 1 };
const MUITAS = {
  ...ZERO,
  totalObras: 600,
  totalCaps: 20000,
  finalizadas: 60,
  favoritos: 30,
  notasDadas: 60,
  notas10: 12,
  temNota10: true,
  numTags: 20,
  tiposUsados: 6,
  filmes: 30,
  livros: 30,
  comCapa: 200,
  comNotas: 60,
  comLink: 60,
  pastas: 12,
  importadas: 12,
  naFila: 30,
  lendoAgora: 12,
  maiorObra: 2000,
  maiorTemporada: 5,
  diasEstante: 400,
  metaBatida: true,
  amigos: 12,
  numGrupos: 4,
  maxSemana: 200,
  fezBackup: true,
  coruja: true,
};
const estatisticas = { nula: null, zerada: ZERO, poucas: POUCAS, muitas: MUITAS };

const titulosPedidos = [
  null,
  undefined,
  "",
  "Leitor",
  "leitor",
  "Colecionador",
  "colecionador",
  "Sociável",
  "Lendário",
  "Coruja",
  "Precavido",
  "Não existe",
  42,
];
const titulos = Object.entries(estatisticas).map(([nome, stats]) => ({
  stats: nome,
  disponiveis: titulosDisponiveis(stats),
  pedidos: titulosPedidos.map((t) => ({
    titulo: t === undefined ? { indefinido: true } : t,
    valido: tituloValido(t, stats),
    emUso: tituloEmUso(t, stats),
  })),
}));

const listas = [
  null,
  undefined,
  "sociavel",
  [],
  ["sociavel"],
  ["colecionador", "sociavel"],
  ["nao-existe", "colecionador"],
  ["lendario", "coruja", "precavido", "centenario", "sociavel"],
  ["colecionador", "colecionador"],
  [null, 7, "colecionador"],
  ["primeira-pagina", "colecionador", "centenario", "sociavel", "lendario"],
];
const insignias = Object.entries(estatisticas).map(([nome, stats]) => ({
  stats: nome,
  casos: listas.map((ids) => ({
    ids: ids === undefined ? { indefinido: true } : ids,
    emUso: insigniasEmUso(ids, stats),
  })),
}));
const guardadas = listas.map((ids) => ({
  ids: ids === undefined ? { indefinido: true } : ids,
  guardadas: insigniasGuardadas(ids),
}));

const tres = ["a", "b", "c"];
const movimentos = [
  [0, 1],
  [1, 0],
  [0, 2],
  [2, 0],
  [1, 1],
  [0, -1],
  [2, 3],
  [-1, 0],
  [3, 0],
].map(([de, para]) => ({ ids: tres, de, para, resultado: mover(tres, de, para) }));
movimentos.push({ ids: [], de: 0, para: 0, resultado: mover([], 0, 0) });

const alternancias = [
  [[], "a"],
  [["a"], "a"],
  [["a", "b"], "c"],
  [["a", "b", "c"], "d"],
  [["a", "b", "c"], "b"],
  [["a", "b", "c", "d"], "e"],
].map(([ids, id]) => ({ ids, id, resultado: alternar(ids, id) }));

const saida = {
  gerado_de: "app-react/src/lib/nivel.js, titulos.js, insignias.js",
  constantes,
  limiares,
  xps,
  porXp,
  estatisticas,
  titulos,
  insignias,
  guardadas,
  movimentos,
  alternancias,
};

writeFileSync(new URL("./perfil.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `perfil.json: ${limiares.length} limiares, ${porXp.length} pontos de XP, ${titulos.length * titulosPedidos.length} títulos, ${insignias.length * listas.length} listas`
);
