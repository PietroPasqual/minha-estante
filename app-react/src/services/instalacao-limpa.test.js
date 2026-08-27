import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// ---------- o repositório sozinho monta o banco? ----------
// A resposta era não, e de dois jeitos — ver supabase/instalacao/README.md.
//
// Este arquivo tem duas metades. A primeira roda em qualquer máquina e
// guarda a CLASSIFICAÇÃO: todo .sql do repositório está na ordem de
// instalação ou na lista dos que ficam de fora, com motivo. É o que faz
// um arquivo novo esquecido virar teste vermelho.
//
// A segunda monta o banco de verdade, e só roda quando há um Postgres
// descartável apontado por DATABASE_URL_TESTE.

const SQL = join(import.meta.dirname, "..", "..", "..", "supabase");
const INST = join(SQL, "instalacao");

const linhasDe = (arquivo) =>
  readFileSync(join(INST, arquivo), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

const ordem = linhasDe("ordem.txt");
const foraDaInstalacao = linhasDe("nao-instala.txt").map((l) => l.split(":")[0].trim());
const todos = readdirSync(SQL).filter((f) => f.endsWith(".sql"));

describe("todo SQL do repositório está classificado", () => {
  it.each(todos)("%s aparece na ordem ou na lista de fora", (arquivo) => {
    const classificado = ordem.includes(arquivo) || foraDaInstalacao.includes(arquivo);
    expect(
      classificado,
      `"${arquivo}" não está em ordem.txt nem em nao-instala.txt — decida e escreva o motivo`
    ).toBe(true);
  });

  it("nenhum arquivo está nas duas listas", () => {
    const nos_dois = ordem.filter((a) => foraDaInstalacao.includes(a));
    expect(nos_dois).toEqual([]);
  });

  it("todo arquivo da ordem existe mesmo", () => {
    for (const a of ordem) expect(existsSync(join(SQL, a)), `${a} não existe`).toBe(true);
  });

  // Política sem RLS ligada não vale nada — o Postgres nem a consulta.
  it("a RLS é ligada ANTES das políticas", () => {
    expect(ordem.indexOf("rls-ligada.sql")).toBeGreaterThanOrEqual(0);
    expect(ordem.indexOf("rls-ligada.sql")).toBeLessThan(ordem.indexOf("politicas-atuais.sql"));
  });

  // Os dois derrubam coluna de uma migração já concluída: num banco novo
  // não há o que derrubar, e num banco antigo APAGARIAM o conteúdo.
  it.each(["notas-remover-de-obras.sql", "share-remover-do-perfis.sql"])(
    "%s fica fora da instalação",
    (arquivo) => {
      expect(ordem).not.toContain(arquivo);
      expect(foraDaInstalacao).toContain(arquivo);
    }
  );

  it("o prelúdio não entra na ordem: ele é só do teste", () => {
    expect(ordem.some((a) => a.includes("preludio"))).toBe(false);
  });
});

// ---------- a instalação de verdade ----------
const URL = process.env.DATABASE_URL_TESTE;
const rodar = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: "pipe" });

describe.runIf(URL)("montar o banco do zero", () => {
  it(
    "instala e passa nas provas",
    () => {
      rodar("psql", [
        URL,
        "-q",
        "-c",
        "drop schema if exists public cascade; create schema public;" +
          "drop schema if exists auth cascade; drop schema if exists storage cascade;" +
          "drop schema if exists vault cascade;",
      ]);
      rodar(join(INST, "instalar.sh"), [URL]);
      const saida = rodar("psql", [URL, "-v", "ON_ERROR_STOP=1", "-q", "-f", join(INST, "provas.sql")]);
      expect(saida).toMatch(/todas as provas passaram/);
    },
    120_000
  );
});
