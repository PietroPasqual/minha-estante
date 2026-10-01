// ---------- O gerador dos vetores do "Para você" ----------
// Ver docs/decisoes/0007 e 0033. A recomendação da web lê a estante e diz,
// em cada card, a regra que a trouxe. As regras moram em três arquivos:
// `lib/gostos.js` (que gênero, que tipo, que obra vira pergunta; a
// franquia e a intercalação; as preferências guardadas),
// `lib/estatisticas.js` (o gênero que você mais tem e o que avalia melhor)
// e `lib/generos.js` (o que o AniList e o TMDB entendem por cada gênero).
// O app porta isso em `src/nucleo/gostos.ts`, `src/nucleo/estatisticas.ts`
// e `src/nucleo/generos.ts`.
//
// O `combinacoesParaVoce` mora no hook da web, ao lado do React e da rede,
// e não sai daqui: o app o testa por conta própria. O que ele faz é chamar
// `generosDoTipo` por tipo, e isso está no vetor.
//
// As preferências usam o `localStorage`; aqui um de mentira é posto no
// `globalThis`, para o caso "o que está guardado é lixo" poder ser escrito
// por fora, como a web o encontraria.
//
//   cd app-react
//   npx esbuild src/lib/gostos.js src/lib/estatisticas.js src/lib/generos.js \
//     --bundle --format=esm --platform=node --splitting --outdir=/tmp/claude-0/web-gostos
//   node ../app-mobile/src/nucleo/vetores/gerar-gostos.mjs

import { readFileSync, writeFileSync } from "node:fs";

import {
  generosDaObra,
  generosMaisLidos,
  generosMelhorAvaliados,
  porGenero,
} from "/tmp/claude-0/web-gostos/estatisticas.js";
import {
  diversificar,
  franquiaDe,
  generoNaFonteDe,
  generosDoTipo,
  generosParaVoce,
  gravarPreferencias,
  lerPreferencias,
  sementesParaVoce,
  tiposParaVoce,
  TIPOS_RECOMENDAVEIS,
} from "/tmp/claude-0/web-gostos/gostos.js";

// O armazenamento da web só procura o `localStorage` na primeira leitura,
// e não ao ser importado: pôr o de mentira aqui ainda chega antes.
const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => guardado.set(k, String(v)),
  removeItem: (k) => guardado.delete(k),
  key: (i) => [...guardado.keys()][i] ?? null,
  get length() {
    return guardado.size;
  },
};

// ---------- as estantes ----------
const o = (id, name, tipo, rating, tags, midia_id = null) => ({
  id,
  name,
  tipo,
  rating,
  tags,
  midia_id,
});

const estantes = {
  vazia: [],
  // Fantasia com nota alta e suficiente (quatro notas; "fantasy" é a mesma
  // coisa); Ação com nota suficiente, mas média abaixo de 8; Histórico com
  // nota, mas só duas.
  fantasia: [
    o("a1", "Berserk", "manga", 9, ["Fantasia", "Ação"], "m1"),
    o("a2", "Frieren", "manga", 10, ["fantasy", "Aventura"], "m2"),
    o("a3", "Mushoku Tensei", "anime", 8, ["Fantasia", "Isekai"]),
    o("a4", "Vinland Saga", "manga", 9, ["Ação", "Histórico", "Drama"], "m4"),
    o("a5", "Solo Leveling", "manga", 6, ["Ação", "Fantasia"]),
    o("a6", "Kingdom", "manga", 5, ["Ação", "Histórico"]),
    o("a7", "Yotsuba", "manga", null, ["Cotidiano", "Comédia"]),
    o("a8", "Barakamon", "manga", 0, ["cotidiano", "reler depois"]),
  ],
  // Nenhuma nota: a estante fala pela contagem — e só os cinco primeiros
  // do `generosMaisLidos` entram, mesmo pedindo oito.
  contagem: [
    o("b1", "Mob Psycho 100", "anime", null, ["Sobrenatural", "Comédia", "Ação"]),
    o("b2", "Jujutsu Kaisen", "manga", null, ["sobrenatural", "Ação"]),
    o("b3", "Monster", "manga", null, ["Psicológico", "Mistério", "Suspense"]),
    o("b4", "Death Note", "anime", null, ["psicologico", "Sobrenatural", "Suspense"]),
    o("b5", "Nana", "manga", null, ["Drama", "Romance"]),
    o("b6", "Clannad", "anime", null, ["Drama", "Romance", "Cotidiano"]),
    o("b7", "Bocchi the Rock", "anime", null, ["Comédia", "Música", "Cotidiano"]),
    o("b8", "K-On", "anime", null, ["Música", "Comédia"]),
    o("b9", "Só rótulos", "serie", null, ["_arquivada", "reler depois"]),
  ],
  // Ação tem nota suficiente e baixa: some da contagem também (o gênero
  // avaliado sem sinal positivo não volta pela porta dos fundos).
  baixas: [
    o("c1", "Um", "manga", 6, ["Ação"]),
    o("c2", "Dois", "manga", 5, ["Ação"]),
    o("c3", "Três", "manga", 7, ["Ação", "Drama"]),
    o("c4", "Quatro", "manga", null, ["Drama"]),
    o("c5", "Cinco", "anime", null, ["Drama", "Romance"]),
    o("c6", "Seis", "anime", null, ["Romance"]),
  ],
  // Empates na média (o nome desempata), nota acima de 10 (conta como 10)
  // e quatro gêneros acima de 8.
  notas: [
    o("d1", "Nana", "manga", 9, ["Drama", "Romance"]),
    o("d2", "Kimi ni Todoke", "manga", 9, ["Romance", "Drama"]),
    o("d3", "Horimiya", "manga", 9, ["Romance", "Drama", "Comédia"]),
    o("d4", "Uzumaki", "manga", 12, ["Terror", "Mistério"]),
    o("d5", "Gyo", "manga", 10, ["horror"]),
    o("d6", "Shiki", "anime", 7, ["Terror", "Mistério"]),
    o("d7", "Another", "anime", 8, ["Mistério"]),
  ],
  // Tipos: o desconhecido não entra, o ausente é mangá, e o empate vai pela
  // ordem da lista de tipos.
  tipos: [
    o("t1", "M1", "manga", null, []),
    o("t2", "M2", "manga", null, []),
    o("t3", "Sem tipo", null, null, []),
    o("t4", "A1", "anime", null, []),
    o("t5", "A2", "anime", null, []),
    o("t6", "S1", "serie", null, []),
    o("t7", "S2", "serie", null, []),
    o("t8", "S3", "serie", null, []),
    o("t9", "F1", "filme", null, []),
    o("t10", "P1", "podcast", null, []),
    o("t11", "P2", "podcast", null, []),
    o("t12", "P3", "podcast", null, []),
    o("t13", "P4", "podcast", null, []),
  ],
  // A média exatamente 8 ainda é "avaliou bem".
  oito: [
    o("e1", "Haikyu", "manga", 8, ["Esportes"]),
    o("e2", "Slam Dunk", "manga", 8, ["Esportes"]),
    o("e3", "Blue Lock", "manga", 8, ["Esportes"]),
  ],
  // Uma obra só de um gênero não é gosto, nem quando cabe entre os cinco.
  umaDeCada: [
    o("f1", "Nana", "anime", null, ["Drama"]),
    o("f2", "Clannad", "anime", null, ["Drama"]),
    o("f3", "Evangelion", "anime", null, ["Mecha"]),
  ],
  // Empate de tipos com a série aparecendo primeiro: decide a ordem da
  // lista de tipos, e não a de chegada.
  empate: [
    o("g1", "S1", "serie", null, []),
    o("g2", "M1", "manga", null, []),
    o("g3", "S2", "serie", null, []),
    o("g4", "M2", "manga", null, []),
  ],
  // Sementes: vínculo, nota 8 ou mais e nome; o empate vai pelo id.
  sementes: [
    o("s-b", "Berserk", "manga", 9, [], "m1"),
    o("s-a", "Monster", "manga", 9, [], "m2"),
    o("s-c", "Frieren", "anime", 10, [], "m3"),
    o("s-d", "Sem vínculo", "manga", 10, [], null),
    o("s-e", "", "manga", 10, [], "m5"),
    o("s-f", "Nota 7", "manga", 7, [], "m6"),
    o("s-g", "Nota 8", "serie", 8, [], "m7"),
    o("s-h", "Nota 7,5", "manga", 7.5, [], "m8"),
  ],
};

const RODADAS = [0, 1, 2, 3, 4, 5, -1];

const porEstante = Object.entries(estantes).map(([nome, obras]) => {
  const ranking = generosParaVoce(obras, [], 8);
  return {
    nome,
    obras,
    porGenero: porGenero(obras),
    maisLidos: generosMaisLidos(obras),
    maisLidosTodos: generosMaisLidos(obras, 99),
    melhorAvaliados: generosMelhorAvaliados(obras),
    melhorAvaliadosComDois: generosMelhorAvaliados(obras, 99, 2),
    paraVoce: generosParaVoce(obras),
    ranking,
    porTipo: Object.fromEntries(TIPOS_RECOMENDAVEIS.map((t) => [t, generosDoTipo(ranking, t)])),
    tipos: tiposParaVoce(obras),
    umTipo: tiposParaVoce(obras, 1),
    sementes: RODADAS.map((rodada) => ({
      rodada,
      escolhidas: sementesParaVoce(obras, rodada).map((s) => ({
        obra: s.obra.id,
        motivo: s.motivo,
        base: s.base,
      })),
    })),
  };
});

// ---------- o que a pessoa escolheu passa na frente de tudo ----------
const escolhas = [
  { escolhidos: ["Terror", "", null, "Romance", "Drama"], quantos: 2 },
  { escolhidos: ["Terror", "", null, "Romance", "Drama"], quantos: 8 },
  { escolhidos: [], quantos: 2 },
  { escolhidos: null, quantos: 2 },
].map((c) => ({ ...c, generos: generosParaVoce(estantes.fantasia, c.escolhidos, c.quantos) }));

// ---------- o gênero que a fonte de cada tipo entende ----------
// TODA forma que a tabela de gêneros conhece, em português e no original,
// em todo tipo. Lida do próprio arquivo, como no `gerar-generos.mjs`.
const FONTE = readFileSync(
  new URL("../../../../app-react/src/lib/generos.js", import.meta.url),
  "utf8"
);
const inicio = FONTE.indexOf("const MAPA = {");
const bloco = FONTE.slice(inicio, FONTE.indexOf("\n};", inicio));
const formas = new Set();
for (const linha of bloco.split("\n")) {
  const m = /^\s*(?:"([^"]+)"|([a-z0-9_$-]+))\s*:\s*"([^"]+)"/.exec(linha);
  if (m) {
    formas.add(m[1] ?? m[2]);
    formas.add(m[3]);
  }
}
if (formas.size < 60) throw new Error(`só ${formas.size} formas lidas do MAPA — o formato mudou`);
for (const extra of ["  FANTASIA ", "acao", "ficcao cientifica", "Slice of Life", "", null]) {
  formas.add(extra);
}
const naFonte = [...formas].map((genero) => ({
  genero,
  tipos: Object.fromEntries(TIPOS_RECOMENDAVEIS.map((t) => [t, generoNaFonteDe(genero, t)])),
}));

// ---------- a franquia e a intercalação ----------
const franquias = [
  "Fate/stay night",
  "Fate/Zero",
  "O Hobbit",
  "O Iluminado",
  "Re:Zero",
  "JoJo: Stone Ocean",
  "Attack on Titan: The Final Season",
  "Dr. Stone",
  "86",
  "One: Punch",
  "A/B",
  "!!!",
  "",
  null,
].map((titulo) => ({ titulo, franquia: franquiaDe(titulo) }));

const t = (...titulos) => titulos.map((titulo, i) => ({ id: `${titulo}#${i}`, titulo }));
const intercalacoes = [
  {
    nome: "intercala e corta a franquia repetida",
    listas: [
      t("Fate/stay night", "Berserk", "Fate/Zero"),
      t("Fate/Apocrypha", "Monster"),
      t("Vinland Saga"),
    ],
  },
  {
    nome: "o teto corta no meio da rodada",
    listas: [
      t("Fate/stay night", "Berserk", "Fate/Zero"),
      t("Fate/Apocrypha", "Monster"),
      t("Vinland Saga"),
    ],
    teto: 2,
  },
  {
    nome: "sem separador, o título inteiro é a franquia",
    listas: [t("O Hobbit", "O Iluminado"), t("Re:Zero", "Re:Monster")],
  },
  {
    nome: "prefixo separado de quatro letras",
    listas: [t("JoJo: Stone Ocean"), t("JoJo: Golden Wind")],
  },
  { nome: "prefixo de três letras não é franquia", listas: [t("One: Punch"), t("One: Outra")] },
  { nome: "o teto vale no meio das listas", listas: [t("A"), t("B"), t("C")], teto: 2 },
  { nome: "título que não sobra nada não corta nada", listas: [t("!!!", "???")] },
  { nome: "listas de tamanhos diferentes", listas: [t("A1", "A2", "A3", "A4"), [], t("C1")] },
  { nome: "nada", listas: [] },
  {
    nome: "o teto padrão é oito",
    listas: [t("L1", "L2", "L3", "L4", "L5"), t("M1", "M2", "M3", "M4", "M5")],
  },
].map((c) => ({
  ...c,
  saida: diversificar(c.listas, c.teto).map((item) => item.id),
}));

// O embrulho do hook: o título mora em `sug.titulo`.
const embrulhadas = [
  [{ sug: { id: "1", titulo: "Fate/stay night" } }, { sug: { id: "2", titulo: "Berserk" } }],
  [{ sug: { id: "3", titulo: "Fate/Zero" } }, { sug: { id: "4", titulo: "Monster" } }],
];
const embrulhado = {
  listas: embrulhadas,
  saida: diversificar(embrulhadas, undefined, (item) => item.sug.titulo).map((i) => i.sug.id),
};

// ---------- as tags que viram gênero ----------
const daObra = [
  ["ação", "Ação", " AÇÃO ", "Drama"],
  ["reler depois", "_arquivada"],
  ["Slice of Life", "cotidiano"],
  [],
  null,
].map((tags) => ({ tags, generos: generosDaObra({ tags }) }));

// ---------- as preferências guardadas ----------
const lidas = [
  ["u1", '{"dispensadas":["1","",null,"2"],"generos":["Terror",null,"Drama"]}'],
  ["u2", '"texto"'],
  ["u3", '{"dispensadas":"1","generos":{}}'],
  ["u4", "isto não é json"],
  ["u5", "[1,2]"],
  ["u6", "null"],
  ["u7", '{"dispensadas":["9"]}'],
  ["u0", null],
].map(([conta, texto]) => {
  if (texto !== null) globalThis.localStorage.setItem(`descoberta:${conta}`, texto);
  return { conta, texto, preferencias: lerPreferencias(conta) };
});
const semConta = {
  ler: lerPreferencias(null),
  gravar: gravarPreferencias(null, { generos: ["Drama"] }),
};

const muitas = Array.from({ length: 250 }, (_, i) => String(i + 1));
const gravadas = [
  { dispensadas: muitas, generos: ["Ação", "Drama", "Terror"] },
  {},
  { dispensadas: ["7"], generos: [] },
].map((preferencias, i) => {
  const conta = `g${i}`;
  const limpo = gravarPreferencias(conta, preferencias);
  return {
    preferencias,
    limpo,
    guardado: globalThis.localStorage.getItem(`descoberta:${conta}`),
  };
});

const saida = {
  gerado_de:
    "app-react/src/lib/gostos.js + lib/estatisticas.js (gêneros) + lib/generos.js (AniList e TMDB)",
  gerado_em: new Date().toISOString().slice(0, 10),
  tipos_recomendaveis: TIPOS_RECOMENDAVEIS,
  estantes: porEstante,
  escolhas,
  naFonte,
  franquias,
  intercalacoes,
  embrulhado,
  daObra,
  lidas,
  semConta,
  gravadas,
};

writeFileSync(new URL("./gostos.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `gostos.json: ${porEstante.length} estantes, ${naFonte.length} gêneros × ${TIPOS_RECOMENDAVEIS.length} tipos, ${intercalacoes.length} intercalações`
);
