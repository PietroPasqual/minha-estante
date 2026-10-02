// ---------- O gerador dos vetores do arquivo de backup ----------
// Ver docs/decisoes/0007 e 0042. `lib/backup.js` diz o que uma obra leva
// para o arquivo (`CAMPOS_DA_OBRA`, lista de aceite), a versão que a web
// escreve e o limite de tamanho que ela lê. O app escreve o MESMO arquivo
// (`src/nucleo/backup.ts`): exportado no celular, ele precisa entrar pela
// importação da web, e o contrário. Desde o 12g (ADR 0043), o vetor leva
// também as regras da IMPORTAÇÃO: o que há de errado com o arquivo e com
// cada obra, a partilha em novas, repetidas e com problema, e as frases.
//
// As obras daqui têm a forma da loja da web: a linha de `obras` como o
// banco devolve, com `notes` e `notes_publica` juntados de `obras_notas`
// (o `juntarNotas` do estanteService). O teste do app faz o caminho dele —
// a descida (`peneirarObras` + `juntarNotas`) e a exportação — e confere
// que sai o mesmo `limparObra`.
//
//   cd app-react
//   npx esbuild src/lib/backup.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web-backup
//   node ../app-mobile/src/nucleo/vetores/gerar-backup.mjs

import { writeFileSync } from "node:fs";

import {
  CAMPOS_DA_OBRA,
  TAMANHO_MAX,
  VERSAO,
  limparObra,
  problemaNaObra,
  problemaNoArquivo,
  problemaNoTamanho,
  relatorio,
  repartir,
  resumo,
} from "/tmp/claude-0/web-backup/backup.js";

const linha = (n, campos) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  user_id: "11111111-1111-4111-8111-111111111111",
  name: `Obra ${n}`,
  link: null,
  chapter: 0,
  status: "lendo",
  favorite: false,
  rating: null,
  cover_url: null,
  tags: [],
  last_chapter: null,
  first_chapter: null,
  serie: null,
  pub_status: null,
  tipo: "manga",
  temporada: null,
  volumes: null,
  releituras: [],
  finalizacoes: [],
  resenha: null,
  resenha_spoiler: false,
  midia_id: null,
  compartilhada_de: null,
  created_at: "2026-03-01T12:00:00.000Z",
  updated_at: "2026-09-30T12:00:00.000Z",
  notes: null,
  notes_publica: false,
  ...campos,
});

const obras = [
  linha(1, {}),
  linha(2, {
    name: "Berserk",
    link: "https://exemplo.invalid/berserk",
    chapter: 364,
    status: "finalizado",
    favorite: true,
    rating: 10,
    cover_url: "https://exemplo.invalid/capa.jpg",
    tags: ["seinen", "fantasia"],
    last_chapter: 374,
    first_chapter: 1,
    serie: "Clássicos",
    pub_status: "lancamento",
    volumes: [
      { v: 1, de: 1, ate: 9 },
      { v: 2, de: 10, ate: 20 },
    ],
    releituras: ["2025-01-02"],
    finalizacoes: ["2024-12-30", "2025-06-01"],
    resenha: "Uma obra-prima.",
    resenha_spoiler: true,
    midia_id: "22222222-2222-4222-8222-222222222222",
    notes: "lida no ônibus",
    notes_publica: true,
  }),
  linha(3, {
    name: "Breaking Bad",
    tipo: "serie",
    temporada: 3,
    chapter: 7,
    status: "em_pausa",
    tags: ["_arquivada"],
    notes: "anotação privada",
    notes_publica: false,
  }),
  linha(4, { name: "Duna", tipo: "livro", chapter: 412, status: "comecar", rating: 7.5 }),
  linha(5, { name: "Akira", tipo: "filme", chapter: 124, status: "dropado" }),
];

// ---------- a importação (Passo 12g) ----------
// O JSON não leva `undefined` nem NaN: viajam marcados, e o teste desfaz.
const marcar = (v) =>
  v === undefined ? { indefinido: true } : Number.isNaN(v) ? { especial: "NaN" } : v;

const tamanhos = [0, 100, TAMANHO_MAX, TAMANHO_MAX + 1, 50 * 1048576, undefined, Number.NaN].map(
  (t) => ({ tamanho: marcar(t), problema: problemaNoTamanho(t) })
);

const arquivosBrutos = [
  [],
  [{ name: "a" }],
  null,
  "texto",
  42,
  {},
  { obras: "x" },
  { obras: [] },
  { app: "Minha Estante", obras: [] },
  { versao: 1, obras: [] },
  { versao: 2, obras: [] },
  { versao: "1", obras: [] },
  { versao: "abc", obras: [] },
  { versao: null, obras: [] },
  { versao: 0, obras: [] },
];
const arquivos = arquivosBrutos.flatMap((dados) =>
  [100, TAMANHO_MAX + 1].map((tamanho) => ({
    dados,
    tamanho,
    problema: problemaNoArquivo(dados, tamanho),
  }))
);

const obrasBrutas = [
  null,
  [],
  "x",
  {},
  { name: "" },
  { name: "   " },
  { name: 123 },
  { name: "a".repeat(300) },
  { name: "a".repeat(301) },
  { name: "A", chapter: "abc" },
  { name: "A", chapter: "12" },
  { name: "A", chapter: null },
  { name: "A", chapter: true },
  { name: "A", tags: "x" },
  { name: "A", tags: [] },
  { name: "A", status: "zzz" },
  { name: "A", status: "dropado" },
  { name: "A", status: "comecar" },
  { name: "A", status: null },
  { name: "A", status: "toString" },
  { name: "A", status: "x".repeat(40) },
];
const problemas = obrasBrutas.map((obra) => ({ obra, problema: problemaNaObra(obra) }));

const lista = [
  { name: "Berserk", chapter: 10 },
  { name: "  berserk  " },
  { name: "Vagabond", extra: "campo estranho", notes: "nota" },
  { name: "" },
  "lixo",
  { name: "Monster", status: "zzz" },
  { name: "JÁ TENHO" },
  { name: "Pluto", tags: ["a"] },
];
const atuais = [{ name: "já tenho" }, { name: null }, {}];
const particao = { lista, atuais, resultado: repartir(lista, atuais) };
const particaoSemAtuais = repartir([{ name: "A" }], null);
const particaoVazia = repartir(null, []);

const resumos = [
  {},
  { criadas: 1 },
  { criadas: 3 },
  { duplicadas: 1 },
  { duplicadas: 2 },
  { invalidas: 1 },
  { falhas: 2 },
  { invalidas: 1, falhas: 1, criadas: 5, duplicadas: 1 },
].map((contas) => ({ contas, frase: resumo(contas) }));

const QUANDO = new Date("2026-10-02T15:00:00.000Z");
const relatorios = [
  { invalidas: [], falhas: [] },
  { invalidas: [{ linha: 4, nome: "(sem nome)", motivo: "sem nome" }], falhas: [] },
  {
    invalidas: [{ linha: 2, nome: "X", motivo: "não é uma obra" }],
    falhas: [{ linha: 7, nome: "Y", motivo: "recusada pelo servidor" }],
  },
  {},
].map((r) => ({ entrada: r, texto: relatorio(r, QUANDO) }));

const saida = {
  gerado_de: "app-react/src/lib/backup.js",
  CAMPOS_DA_OBRA,
  VERSAO,
  TAMANHO_MAX,
  obras: obras.map((obra) => ({ obra, limpa: limparObra(obra) })),
  importacao: {
    tamanhos,
    arquivos,
    problemas,
    particao,
    particaoSemAtuais,
    particaoVazia,
    resumos,
    quando: QUANDO.toISOString(),
    relatorios,
  },
};

writeFileSync(new URL("./backup.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`backup.json: ${obras.length} obras, ${CAMPOS_DA_OBRA.length} campos`);
