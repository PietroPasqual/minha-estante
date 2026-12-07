import { readFileSync } from "node:fs";
import { join } from "node:path";

import { RESERVADOS, nickReservado, problemaNoNick } from "@/nucleo/auth/nick";

describe("nick do cadastro", () => {
  // A lista é cópia da web: se alguém mexe lá e não aqui, este teste reprova.
  it("a lista de reservados é a mesma da web", () => {
    const fonte = readFileSync(
      join(__dirname, "..", "..", "..", "app-react", "src", "lib", "perfilPorEndereco.js"),
      "utf8"
    );
    const ini = fonte.indexOf("export const RESERVADOS = new Set([");
    const bloco = fonte.slice(ini, fonte.indexOf("]);", ini));
    const web = [...bloco.matchAll(/^\s*"([a-z0-9]+)",/gm)].map((m) => m[1]);
    expect(web.length).toBeGreaterThan(50);
    expect([...RESERVADOS].sort()).toEqual([...web].sort());
  });

  it("a régua do cadastro", () => {
    expect(problemaNoNick("")).toContain("Escolha");
    expect(problemaNoNick("ab")).toContain("ao menos 3");
    expect(problemaNoNick("Ana")).toContain("minúsculas");
    expect(problemaNoNick("a".repeat(21))).toContain("3 a 20");
    expect(problemaNoNick("Suporte".toLowerCase())).toContain("endereço do site");
    expect(problemaNoNick("ana_luz9")).toBeNull();
    expect(nickReservado("ADMIN")).toBe(true);
  });
});
