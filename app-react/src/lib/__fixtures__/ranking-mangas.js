// ---------- as fixtures do recorte "Mangás/Manhwas" ----------
// UM conjunto só, usado em três lugares — é isso que faz a comparação
// valer alguma coisa:
//
//   ranking-mangas.test.js   a regra JS (`pontosDeManga`) contra uma
//                            reprodução da consulta SQL, linha a linha;
//   o mesmo teste, com banco a função de verdade num Postgres
//                            (DATABASE_URL_TESTE), sobre estas linhas;
//   supabase/instalacao/     as mesmas linhas, geradas daqui por
//   provas.sql               `linhasSql` — o teste confere que o arquivo
//                            as contém, uma por uma.
//
// Cada pessoa cobre um caso da regra. Os ids são fixos porque o
// provas.sql os escreve literalmente.

export const EU = "44444444-4444-4444-4444-444444444444";

export const ANA = "55555555-5555-5555-5555-555555555555";
export const BRUNO = "66666666-6666-6666-6666-666666666666";
export const CARLA = "77777777-7777-7777-7777-777777777777";
export const DUDA = "88888888-8888-8888-8888-888888888888";
export const ELI = "99999999-9999-9999-9999-999999999999";
// Só anime: não tem nada de mangá, então não aparece — nem no banco,
// nem no cálculo local (os dois filtram `tipo = 'manga'` antes).
export const GIL = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

export const NOMES = {
  [ANA]: { nome: "Ana" },
  [BRUNO]: { nome: "Bruno" },
  [CARLA]: { nome: "Carla" },
  [DUDA]: { nome: "Duda" },
  [ELI]: { nome: "Eli" },
  [GIL]: { nome: "Gil" },
};

const fim = ["2026-01-10T12:00:00.000Z"];

const o = (tipo, status, chapter, last_chapter = null, extra = {}) => ({
  tipo,
  status,
  chapter,
  last_chapter,
  tags: [],
  finalizacoes: [],
  ...extra,
});

// prettier-ignore
export const ESTANTES = {
  // 170 — empata com Bruno.
  [ANA]: [
    o("manga", "lendo", 120),                                   // em lançamento, sem total: vale o registrado
    o("manga", "finalizado", 50, 50, { finalizacoes: fim }),    // finalizada: 50, e conta na coluna
    o("anime", "lendo", 300),                                   // tipo misturado: fora
    o("manga", "comecar", 0),                                   // fila: fora
    o("manga", "dropado", 40),                                  // dropada: fora
  ],
  // 30.5 + 100 + 39.5 = 170 — empata com Ana.
  [BRUNO]: [
    o("manga", "em_pausa", 30.5),                               // decimal, em pausa: conta
    o("manga", "lendo", 3, 100, { finalizacoes: fim }),         // releitura (D6): max(3, 100) = 100
    o("manga", "lendo", 39.5),                                  // dropada e retomada: conta como Lendo
    o("manga", "finalizado", 500, 500, { tags: ["_arquivada"], finalizacoes: fim }), // arquivada: fora dos dois
  ],
  // 0.1 + 0.2 + 0 + 7 = 7.3 — empata com Duda SÓ se a soma não errar a vírgula.
  [CARLA]: [
    o("manga", "lendo", 0.1),
    o("manga", "lendo", 0.2),
    o("manga", "lendo", null),                                  // capítulo nulo: 0
    o("manga", "em_pausa", 7, null, { finalizacoes: fim }),     // releitura sem total: `greatest` ignora o nulo
  ],
  // 7.3 — empata com Carla.
  [DUDA]: [
    o("manga", "finalizado", 7.3),                              // finalizada sem carimbo (antes do finalizacoes.sql)
    o("manga", "dropado", 90, 120, { finalizacoes: fim }),      // dropada com finalização: fora, e não é finalizada
  ],
  // Só fila: aparece, com zero — a verdade, em vez de sumir.
  [ELI]: [o("manga", "comecar", 0), o("manga", "comecar", 0)],
  [GIL]: [o("anime", "finalizado", 24, 24, { finalizacoes: fim })],
};

// A sua linha, da memória. Não vai ao banco.
export const MINHAS = [
  o("manga", "lendo", 60),
  o("manga", "finalizado", 40, 40, { finalizacoes: fim }),
  o("serie", "lendo", 999),
];

// O que o banco TEM de devolver para estas estantes. Escrito à mão, e
// não calculado pela regra: é a terceira opinião que as outras duas
// têm de bater.
export const ESPERADO = {
  [ANA]: { pontos: 170, finalizadas: 1 },
  [BRUNO]: { pontos: 170, finalizadas: 0 },
  [CARLA]: { pontos: 7.3, finalizadas: 0 },
  [DUDA]: { pontos: 7.3, finalizadas: 1 },
  [ELI]: { pontos: 0, finalizadas: 0 },
};

// A classificação final, com a sua linha (100) no meio.
export const CLASSIFICACAO = [
  [ANA, 1],
  [BRUNO, 1],
  [EU, 3],
  [CARLA, 4],
  [DUDA, 4],
  [ELI, 6],
];

// ---------- as mesmas linhas, em SQL ----------
// Uma linha de `values` por obra, na forma que o provas.sql escreve.
const texto = (v) => (v === null || v === undefined ? "null" : String(v));
export const linhaSql = (uid, i, obra) =>
  `('${uid}', 'rk-${i}', '${obra.tipo}', '${obra.status}', ${texto(obra.chapter)}, ${texto(obra.last_chapter)}, '{${obra.tags.join(",")}}', '${JSON.stringify(obra.finalizacoes)}')`;

export const linhasSql = () =>
  Object.entries(ESTANTES).flatMap(([uid, obras]) =>
    obras.map((obra, i) => linhaSql(uid, i + 1, obra))
  );

// O que a prova compara com a saída da função: (user_id, pontos, finalizadas).
export const esperadoSql = () =>
  Object.entries(ESPERADO).map(
    ([uid, r]) => `('${uid}'::uuid, ${r.pontos}::numeric, ${r.finalizadas}::bigint)`
  );
