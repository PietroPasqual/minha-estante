// @vitest-environment node
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  RECORTE_MANGAS,
  pontosDeManga,
  resumoDeMangas,
  resumosDeMangas,
  montarRankingDeMangas,
  entraNoRecorte,
} from "./ranking";
import {
  EU,
  ANA,
  BRUNO,
  CARLA,
  DUDA,
  ELI,
  GIL,
  FABI,
  HUGO,
  NOMES,
  ESTANTES,
  MINHAS,
  ESPERADO,
  CLASSIFICACAO,
  linhasSql,
  esperadoSql,
} from "./__fixtures__/ranking-mangas";

// ---------- o recorte "Mangás/Manhwas" tem UMA regra ----------
// Ela mora em `pontosDeManga` (lib/ranking.js), e o banco tem o espelho
// dela em `ranking_mangas_dos_amigos` (supabase/status-dropado.sql). Se
// os dois divergirem, a posição de alguém muda conforme o banco tenha
// ou não a função — o pior tipo de defeito para alguém relatar, porque
// não se reproduz.
//
// Este arquivo cobra a paridade de três jeitos:
//
//   1. a regra JS contra uma REPRODUÇÃO da consulta SQL, escrita com a
//      semântica do Postgres (nulo que se propaga, `greatest` que ignora
//      nulo, `sum` que ignora nulo e devolve nulo sem linhas, `numeric`
//      exato) — roda em qualquer máquina;
//   2. a consulta de VERDADE, num Postgres descartável, quando há
//      DATABASE_URL_TESTE (o mesmo do instalacao-limpa.test.js);
//   3. o provas.sql, que roda a função com as MESMAS linhas na
//      instalação limpa — e este arquivo confere que ele as contém.

const raiz = resolve(import.meta.dirname, "../../..");
const sqlDoRanking = readFileSync(resolve(raiz, "supabase/status-dropado.sql"), "utf8");
const provas = readFileSync(resolve(raiz, "supabase/instalacao/provas.sql"), "utf8");

// ============================================================
// A reprodução da consulta SQL, peça por peça
// ============================================================
// NULL do SQL é `null` aqui. Um `filter (where …)` só deixa passar o que
// é VERDADEIRO — nulo é "não", como no Postgres.

// `numeric` é exato: 0.1 + 0.2 = 0.3. BigInt com nove casas faz o mesmo
// sem passar pelo float do JavaScript.
const CASAS = 9;
const paraNumeric = (v) => {
  const [inteiro, frac = ""] = String(v).split(".");
  return BigInt(inteiro + frac.padEnd(CASAS, "0").slice(0, CASAS));
};
const deNumeric = (n) => Number(n) / 10 ** CASAS;

const coalesce = (...vs) => {
  for (const v of vs) if (v !== null && v !== undefined) return v;
  return null;
};
// `greatest` do Postgres IGNORA nulo; só dá nulo se todos forem nulos.
const greatest = (...vs) => {
  const vivos = vs.filter((v) => v !== null && v !== undefined).map(Number);
  return vivos.length ? Math.max(...vivos) : null;
};
const emSql = (v, lista) => (v === null || v === undefined ? null : lista.includes(v));
const naoSql = (v) => (v === null ? null : !v);
const eSql = (a, b) =>
  a === false || b === false ? false : a === null || b === null ? null : true;
// `tags @> array['_arquivada']`
const contem = (tags, item) => (tags === null ? null : tags.includes(item));
const jsonbTypeof = (v) => (Array.isArray(v) ? "array" : v === null ? null : typeof v);

// O CASE de uma linha, como está no status-dropado.sql.
const pontosDaLinha = (o) => {
  const fins = jsonbTypeof(o.finalizacoes) === "array" ? o.finalizacoes.length : 0;
  return fins > 0 ? greatest(coalesce(o.chapter, 0), o.last_chapter) : coalesce(o.chapter, 0);
};
const naoArquivada = (o) => naoSql(contem(coalesce(o.tags, []), "_arquivada"));
const entraNosPontos = (o) =>
  eSql(emSql(o.status, ["lendo", "em_pausa", "finalizado"]), naoArquivada(o)) === true;
const entraNasFinalizadas = (o) => eSql(o.status === "finalizado", naoArquivada(o)) === true;

// `select … from obras where user_id = any(p_ids) and tipo = 'manga'
//  group by user_id having <mangas fora do arquivo> >= 2`, com os três
//  agregados.
function consultaSql(linhas, ids) {
  const grupos = new Map();
  for (const o of linhas) {
    if (!ids.includes(o.user_id) || o.tipo !== "manga") continue;
    if (!grupos.has(o.user_id)) grupos.set(o.user_id, []);
    grupos.get(o.user_id).push(o);
  }
  const saida = {};
  for (const [uid, obras] of grupos) {
    // `sum` ignora nulo e devolve nulo quando nada passa; o `coalesce`
    // de fora vira zero.
    const valores = obras
      .filter(entraNosPontos)
      .map(pontosDaLinha)
      .filter((v) => v !== null);
    const soma = valores.length ? valores.reduce((s, v) => s + paraNumeric(v), 0n) : null;
    const mangas = obras.filter((o) => naoArquivada(o) === true).length;
    // o `having`
    if (!(mangas >= 2)) continue;
    saida[uid] = {
      pontos: deNumeric(coalesce(soma, 0n)),
      finalizadas: obras.filter(entraNasFinalizadas).length,
      mangas,
    };
  }
  return saida;
}

const todasAsLinhas = Object.entries(ESTANTES).flatMap(([uid, obras]) =>
  obras.map((o) => ({ ...o, user_id: uid }))
);
const idsDosAmigos = Object.keys(ESTANTES);

// O cálculo local resume todo mundo; quem entra no ranking é decidido
// por `entraNoRecorte`, a mesma régua do `having`.
const soQuemEntra = (resumos) =>
  Object.fromEntries(Object.entries(resumos).filter(([, r]) => entraNoRecorte(r)));

// O que `estantesDe(ids, { tipo: "manga" })` devolveria: o mesmo
// `where tipo = 'manga'` da função, e quem não tem nenhum mangá some.
const estantesDeMangas = Object.fromEntries(
  Object.entries(ESTANTES)
    .map(([uid, obras]) => [uid, obras.filter((o) => o.tipo === "manga")])
    .filter(([, obras]) => obras.length)
);

// ============================================================
// 1. A regra, caso a caso
// ============================================================
describe("pontosDeManga — o que conta e o que não conta", () => {
  const m = (status, chapter, extra = {}) => ({
    tipo: "manga",
    status,
    chapter,
    last_chapter: null,
    tags: [],
    finalizacoes: [],
    ...extra,
  });

  it("obra em lançamento, sem total, vale o capítulo registrado", () => {
    expect(pontosDeManga(m("lendo", 120))).toBe(120);
  });

  it("Lendo, Em pausa e Finalizado contam", () => {
    expect(pontosDeManga(m("lendo", 10))).toBe(10);
    expect(pontosDeManga(m("em_pausa", 10))).toBe(10);
    expect(pontosDeManga(m("finalizado", 10))).toBe(10);
  });

  it("Fila e Dropado não contam", () => {
    expect(pontosDeManga(m("comecar", 10))).toBe(0);
    expect(pontosDeManga(m("dropado", 10))).toBe(0);
  });

  it("dropada e retomada volta a contar, com o progresso de antes", () => {
    const dropada = m("dropado", 42);
    expect(pontosDeManga(dropada)).toBe(0);
    expect(pontosDeManga({ ...dropada, status: "lendo" })).toBe(42);
  });

  it("só mangá: os outros tipos ficam fora", () => {
    for (const tipo of ["serie", "dorama", "anime", "filme", "livro"])
      expect(pontosDeManga(m("lendo", 10, { tipo }))).toBe(0);
  });

  it("obra sem tipo é mangá, como em todo o app", () => {
    expect(pontosDeManga(m("lendo", 10, { tipo: undefined }))).toBe(10);
  });

  it("arquivada não conta", () => {
    expect(pontosDeManga(m("lendo", 10, { tags: ["_arquivada"] }))).toBe(0);
  });

  it("capítulo cru, sem descontar o capítulo inicial (D5)", () => {
    expect(pontosDeManga(m("lendo", 80, { first_chapter: 50 }))).toBe(80);
  });

  it("decimal soma como está", () => {
    expect(pontosDeManga(m("lendo", 10.5))).toBe(10.5);
  });

  // ---------- D6: a releitura não faz perder, e não soma de novo ----------
  it("releitura: com finalização, vale max(chapter, last_chapter)", () => {
    const relendo = m("lendo", 3, { last_chapter: 100, finalizacoes: ["2026-01-01"] });
    expect(pontosDeManga(relendo)).toBe(100);
  });

  it("releitura que passou do total vale o capítulo", () => {
    expect(
      pontosDeManga(m("lendo", 120, { last_chapter: 100, finalizacoes: ["2026-01-01"] }))
    ).toBe(120);
  });

  it("releitura sem total conhecido: o nulo é ignorado", () => {
    expect(pontosDeManga(m("lendo", 7, { finalizacoes: ["2026-01-01"] }))).toBe(7);
  });

  it("três finalizações não valem três vezes", () => {
    const tresVezes = ["2024-01-01", "2025-01-01", "2026-01-01"];
    expect(
      pontosDeManga(m("finalizado", 100, { last_chapter: 100, finalizacoes: tresVezes }))
    ).toBe(100);
  });

  it("sem finalização, o total não entra: vale o capítulo", () => {
    expect(pontosDeManga(m("lendo", 3, { last_chapter: 100 }))).toBe(3);
  });

  it("nulos e lixo não estouram", () => {
    expect(pontosDeManga(null)).toBe(0);
    expect(pontosDeManga(m("lendo", null))).toBe(0);
    expect(pontosDeManga(m("lendo", 5, { tags: null, finalizacoes: null }))).toBe(5);
    expect(pontosDeManga(m("lendo", 5, { finalizacoes: "não é lista" }))).toBe(5);
  });
});

describe("resumoDeMangas", () => {
  it("soma os pontos e conta as finalizadas à parte", () => {
    expect(resumoDeMangas(MINHAS)).toEqual({ pontos: 100, finalizadas: 1, mangas: 2 });
  });

  // 0.1 + 0.2 no float do JavaScript dá 0.30000000000000004. Sem o
  // arredondamento, Carla (0.1 + 0.2 + 7) não empataria com Duda (7.3),
  // e o banco diz que empatam.
  it("decimal não erra a vírgula", () => {
    expect(resumoDeMangas(ESTANTES[CARLA]).pontos).toBe(7.3);
  });

  it("finalizada arquivada não entra na coluna; dropada com carimbo também não", () => {
    expect(resumoDeMangas(ESTANTES[BRUNO]).finalizadas).toBe(0);
    expect(resumoDeMangas(ESTANTES[DUDA]).finalizadas).toBe(1);
  });

  it("estante vazia ou ausente é zero", () => {
    expect(resumoDeMangas([])).toEqual({ pontos: 0, finalizadas: 0, mangas: 0 });
    expect(resumoDeMangas(null)).toEqual({ pontos: 0, finalizadas: 0, mangas: 0 });
  });
});

// ============================================================
// 2. A regra JS contra a reprodução da consulta SQL
// ============================================================
describe("a regra do banco e o cálculo local dão a mesma resposta", () => {
  // A terceira opinião: os números escritos à mão nas fixtures.
  it("a consulta SQL reproduzida devolve o esperado", () => {
    expect(consultaSql(todasAsLinhas, idsDosAmigos)).toEqual(ESPERADO);
  });

  it("o cálculo local devolve o esperado", () => {
    expect(soQuemEntra(resumosDeMangas(estantesDeMangas))).toEqual(ESPERADO);
  });

  // Linha a linha, incluindo o que as fixtures do banco não conseguem
  // ter (o CHECK e o `not null` recusariam): tags nulas, finalizações
  // que não são lista.
  it("cada linha vale o mesmo nos dois lados", () => {
    const estranhas = [
      {
        tipo: "manga",
        status: "lendo",
        chapter: 4,
        last_chapter: null,
        tags: null,
        finalizacoes: [],
      },
      { tipo: "manga", status: "lendo", chapter: 4, last_chapter: 9, tags: [], finalizacoes: {} },
      {
        tipo: "manga",
        status: "finalizado",
        chapter: null,
        last_chapter: 9,
        tags: [],
        finalizacoes: ["x"],
      },
      {
        tipo: "manga",
        status: "finalizado",
        chapter: null,
        last_chapter: null,
        tags: [],
        finalizacoes: ["x"],
      },
    ];
    for (const o of [...todasAsLinhas, ...estranhas]) {
      if (o.tipo !== "manga") continue;
      const doSql = entraNosPontos(o) ? coalesce(pontosDaLinha(o), 0) : 0;
      expect(pontosDeManga(o), JSON.stringify(o)).toBe(doSql);
    }
  });

  const doBanco = montarRankingDeMangas(
    consultaSql(todasAsLinhas, idsDosAmigos),
    MINHAS,
    NOMES,
    EU
  );
  const local = montarRankingDeMangas(resumosDeMangas(estantesDeMangas), MINHAS, NOMES, EU);

  it("a mesma classificação, com os empates", () => {
    const pos = (r) => r.map((l) => [l.uid, l.pos]);
    expect(pos(doBanco)).toEqual(CLASSIFICACAO);
    expect(pos(local)).toEqual(CLASSIFICACAO);
  });

  it.each(["pontos", "finalizadas", "nome", "eu"])("o mesmo %s em cada linha", (campo) => {
    expect(local.map((l) => l[campo])).toEqual(doBanco.map((l) => l[campo]));
  });

  it("quem só tem outros tipos não aparece; quem só tem fila aparece com zero", () => {
    expect(local.some((l) => l.uid === GIL)).toBe(false);
    expect(local.find((l) => l.uid === ELI)).toMatchObject({ pontos: 0, finalizadas: 0 });
  });

  // ---------- o mínimo de 2 mangás na estante ----------
  it("quem tem menos de 2 mangás fica de fora, mesmo com mais pontos", () => {
    for (const r of [doBanco, local]) {
      expect(r.some((l) => l.uid === FABI)).toBe(false);
      expect(r.some((l) => l.uid === HUGO)).toBe(false);
    }
    // e não é por falta de pontos: fora do mínimo, eles lideravam
    expect(resumoDeMangas(ESTANTES[FABI])).toMatchObject({ pontos: 500, mangas: 1 });
  });

  it("o arquivado não conta para o mínimo; o anime também não", () => {
    expect(resumoDeMangas(ESTANTES[HUGO]).mangas).toBe(1);
  });

  it("Fila e Dropado contam para o mínimo (foram adicionados), sem dar pontos", () => {
    const r = resumoDeMangas([
      { tipo: "manga", status: "comecar", chapter: 0, tags: [], finalizacoes: [] },
      { tipo: "manga", status: "dropado", chapter: 0, tags: [], finalizacoes: [] },
    ]);
    expect(r).toEqual({ pontos: 0, finalizadas: 0, mangas: 2 });
    expect(entraNoRecorte(r)).toBe(true);
  });

  it("você também precisa do mínimo: com um mangá só, a sua linha sai", () => {
    const umSo = [{ tipo: "manga", status: "lendo", chapter: 900, tags: [], finalizacoes: [] }];
    const r = montarRankingDeMangas(resumosDeMangas(estantesDeMangas), umSo, NOMES, EU);
    expect(r.some((l) => l.eu)).toBe(false);
  });

  it("a sua linha sai da memória, pela mesma regra", () => {
    const eu = local.find((l) => l.eu);
    expect(eu).toMatchObject({ uid: EU, nome: "Você", pontos: 100, finalizadas: 1 });
  });

  // Se o banco devolver uma linha sua (não devolve: o app não manda o
  // próprio id), a da memória vence — e não aparece duas vezes.
  it("uma linha sua vinda do banco não duplica a da memória", () => {
    const r = montarRankingDeMangas(
      { [EU]: { pontos: 1, finalizadas: 0, mangas: 9 } },
      MINHAS,
      {},
      EU
    );
    expect(r).toHaveLength(1);
    expect(r[0].pontos).toBe(100);
  });

  it("empatados dividem a posição, e o seguinte pula", () => {
    const r = montarRankingDeMangas(
      {
        [ANA]: { pontos: 200, finalizadas: 0, mangas: 2 },
        [BRUNO]: { pontos: 200, finalizadas: 3, mangas: 5 },
      },
      MINHAS,
      NOMES,
      EU
    );
    expect(r.map((l) => [l.uid, l.pos])).toEqual([
      [ANA, 1],
      [BRUNO, 1],
      [EU, 3],
    ]);
  });
});

// ============================================================
// 3. O SQL diz o que a regra diz
// ============================================================
describe("o status-dropado.sql espelha a regra", () => {
  const funcao = sqlDoRanking.slice(
    sqlDoRanking.indexOf("create function public.ranking_mangas_dos_amigos"),
    sqlDoRanking.indexOf("$$;") + 3
  );

  it("filtra o mesmo tipo", () => {
    expect(funcao).toContain(`o.tipo = '${RECORTE_MANGAS.tipo}'`);
  });

  it("pontua os mesmos status", () => {
    const lista = RECORTE_MANGAS.status.map((s) => `'${s}'`).join(", ");
    expect(funcao).toContain(`o.status in (${lista})`);
  });

  // Quatro lugares: os pontos, as finalizadas, a coluna `mangas` e o
  // `having` do mínimo.
  it("deixa o arquivo de fora nos pontos, nas finalizadas e no mínimo", () => {
    const vezes =
      funcao.split("not (coalesce(o.tags, '{}'::text[]) @> array['_arquivada'])").length - 1;
    expect(vezes).toBe(4);
  });

  it("releitura por greatest, que ignora nulo", () => {
    expect(funcao).toContain("greatest(coalesce(o.chapter, 0), o.last_chapter)");
  });

  it("só entra quem tem pelo menos 2 mangás fora do arquivo", () => {
    expect(funcao).toMatch(
      /having count\(\*\) filter \(\s*where not \(coalesce\(o\.tags, '\{\}'::text\[\]\) @> array\['_arquivada'\]\)\s*\) >= 2/
    );
    expect(RECORTE_MANGAS.minimo).toBe(2);
  });

  // `create or replace` não troca o formato de saída de uma função que
  // já existe; quem rodou a primeira versão precisa do `drop`.
  it("derruba a versão anterior antes de criar, e refaz os grants", () => {
    const drop = sqlDoRanking.indexOf(
      "drop function if exists public.ranking_mangas_dos_amigos(uuid[]);"
    );
    expect(drop).toBeGreaterThan(-1);
    expect(drop).toBeLessThan(
      sqlDoRanking.indexOf("create function public.ranking_mangas_dos_amigos")
    );
  });

  it("stable, search_path vazio, e NÃO security definer", () => {
    expect(funcao).toMatch(/language sql\s+stable\s+set search_path = ''/);
    expect(funcao).not.toMatch(/security\s+definer/i);
  });

  it("o logado executa; o visitante não", () => {
    expect(sqlDoRanking).toContain(
      "grant execute on function public.ranking_mangas_dos_amigos(uuid[]) to authenticated;"
    );
    expect(sqlDoRanking).toContain(
      "revoke all on function public.ranking_mangas_dos_amigos(uuid[]) from anon;"
    );
  });

  it("não mexe no resumo_dos_amigos", () => {
    expect(sqlDoRanking).not.toMatch(/function\s+public\.resumo_dos_amigos/);
  });

  it("o CHECK aceita os cinco status, em transação", () => {
    expect(sqlDoRanking).toMatch(
      /begin;\s+alter table public\.obras drop constraint if exists obras_status_check;\s+alter table public\.obras\s+add constraint obras_status_check\s+check \(status in \('lendo', 'comecar', 'finalizado', 'em_pausa', 'dropado'\)\);\s+commit;/
    );
  });

  it("nenhuma linha existente é alterada", () => {
    const semComentario = sqlDoRanking
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");
    expect(semComentario).not.toMatch(/\b(update|delete from|insert into)\b/i);
  });
});

describe("o provas.sql roda a função com as mesmas fixtures", () => {
  it.each(linhasSql())("contém %s", (linha) => {
    expect(provas).toContain(linha);
  });

  it.each(esperadoSql())("e espera %s", (linha) => {
    expect(provas).toContain(linha);
  });
});

// ============================================================
// 4. A consulta de verdade, num Postgres descartável
// ============================================================
// Só com DATABASE_URL_TESTE — o mesmo banco do instalacao-limpa.test.js,
// já instalado. Tudo em transação com rollback: nada fica.
const URL = process.env.DATABASE_URL_TESTE;

describe.runIf(URL)("a função de verdade dá o que a regra dá", () => {
  it("mesmos números, pessoa por pessoa", () => {
    const usuarios = [...idsDosAmigos, EU].map((id) => `('${id}')`).join(", ");
    const script = [
      "begin;",
      `insert into auth.users (id) values ${usuarios} on conflict do nothing;`,
      "insert into public.obras (user_id, name, tipo, status, chapter, last_chapter, tags, finalizacoes) values",
      linhasSql().join(",\n") + ";",
      `select user_id || '|' || pontos || '|' || finalizadas || '|' || mangas from public.ranking_mangas_dos_amigos(array[${idsDosAmigos
        .map((id) => `'${id}'::uuid`)
        .join(", ")}]) order by user_id;`,
      "rollback;",
    ].join("\n");
    const saida = execFileSync("psql", [URL, "-v", "ON_ERROR_STOP=1", "-qAt"], {
      input: script,
      encoding: "utf8",
    });
    const doBanco = Object.fromEntries(
      saida
        .trim()
        .split("\n")
        .filter((l) => l.includes("|"))
        .map((l) => {
          const [uid, pontos, finalizadas, mangas] = l.split("|");
          return [
            uid,
            { pontos: Number(pontos), finalizadas: Number(finalizadas), mangas: Number(mangas) },
          ];
        })
    );
    expect(doBanco).toEqual(soQuemEntra(resumosDeMangas(estantesDeMangas)));
  });
});
