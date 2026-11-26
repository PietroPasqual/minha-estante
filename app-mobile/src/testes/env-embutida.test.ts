import { readFileSync } from "node:fs";
import { join } from "node:path";

import { VARIAVEIS_EXIGIDAS } from "@/dados/config";

const FONTE = readFileSync(join(__dirname, "..", "dados", "config.ts"), "utf8");

describe("as variáveis públicas precisam ser lidas por acesso estático", () => {
  it("cada variável exigida aparece escrita por extenso em process.env", () => {
    for (const nome of VARIAVEIS_EXIGIDAS) {
      expect(FONTE).toContain(`process.env.${nome}`);
    }
  });

  it("o objeto process.env nunca é passado inteiro", () => {
    const passagemInteira = /lerConfig\(\s*process\.env\b/;
    expect(FONTE).not.toMatch(passagemInteira);
  });

  it("não há acesso por colchete, que também escapa da substituição", () => {
    const porColchete = /process\.env\s*\[/;
    expect(FONTE).not.toMatch(porColchete);
  });
});
