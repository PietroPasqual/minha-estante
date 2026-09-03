import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CAMPOS_DA_OBRA } from "../lib/backup";

// ---------- a lista de aceite não pode ficar para trás ----------
// `CAMPOS_DA_OBRA` é o que o backup exporta e o que a importação aceita.
// Coluna nova em `obras` que ninguém acrescentar ali some do backup em
// silêncio: exporta-se sem ela, importa-se sem ela, e a pessoa descobre
// no dia em que precisa restaurar.
//
// Mesma ideia do `colunas-do-banco.test.js`: a fonte é o `@typedef`, que
// o `npm run typecheck` já obriga a estar certo.

const tabelas = readFileSync(join(import.meta.dirname, "..", "tipos", "tabelas.js"), "utf8");

/** As `@property` declaradas num `@typedef`. */
function colunasDo(tipo) {
  const bloco = tabelas.split(`@typedef {object} ${tipo}`)[1].split("*/")[0];
  return [...bloco.matchAll(/@property \{[^}]+\} \[?(\w+)\]?/g)].map((m) => m[1]);
}

// O servidor põe estas; elas não vêm do arquivo e não voltam para ele.
const DO_SERVIDOR = ["id", "user_id", "created_at", "updated_at", "compartilhada_de", "midia_id"];

describe("os campos do backup acompanham a tabela", () => {
  const daTabela = colunasDo("ObraLinha").filter((c) => !DO_SERVIDOR.includes(c));

  it("a leitura do typedef está funcionando", () => {
    expect(daTabela.length).toBeGreaterThan(10);
    expect(daTabela).toContain("name");
  });

  it.each(colunasDo("ObraLinha").filter((c) => !DO_SERVIDOR.includes(c)))(
    "a coluna %s está na lista do backup",
    (coluna) => {
      expect(
        CAMPOS_DA_OBRA,
        `"${coluna}" existe em obras e o backup não a leva — ela some numa restauração`
      ).toContain(coluna);
    }
  );

  it("e o backup não inventa campo que a tabela não tem", () => {
    // `notes` é a exceção conhecida: mora em `obras_notas`, e o
    // `estanteService` a junta e separa na gravação.
    const inventados = CAMPOS_DA_OBRA.filter(
      (c) => c !== "notes" && !colunasDo("ObraLinha").includes(c)
    );
    expect(inventados).toEqual([]);
  });

  it("nenhum campo do servidor entra pela lista", () => {
    for (const c of DO_SERVIDOR) expect(CAMPOS_DA_OBRA).not.toContain(c);
  });
});
