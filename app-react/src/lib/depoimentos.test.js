import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  LIMITE_DEPOIMENTO,
  STATUS,
  mensagemDoErro,
  podeEscrever,
  problemaNoTexto,
  repartir,
} from "./depoimentos";

const sql = readFileSync(resolve(process.cwd(), "..", "supabase", "depoimentos.sql"), "utf8");

// ---------- o que mora em dois lugares é conferido ----------
// O teto do texto e a lista de estados existem no .sql e aqui. Divergir
// não quebra build nenhum: aparece na cara de quem escreveu, no envio,
// como erro de constraint. Mesmo desenho do `denuncias.test.js`.
describe("o vocabulário é o mesmo aqui e no banco", () => {
  it("o teto do texto é o do CHECK", () => {
    const m = sql.match(/char_length\(btrim\(texto\)\) between 1 and (\d+)/);
    expect(m, "o check de tamanho sumiu do depoimentos.sql").toBeTruthy();
    expect(Number(m[1])).toBe(LIMITE_DEPOIMENTO);
  });

  it("os quatro estados são os do CHECK", () => {
    const m = sql.match(/depoimentos_status_check check \(\s*status in \(([^)]*)\)/);
    expect(m).toBeTruthy();
    const noBanco = m[1].split(",").map((v) => v.trim().replace(/^'|'$/g, ""));
    expect(Object.keys(STATUS).sort()).toEqual([...noBanco].sort());
  });

  // Toda mensagem que o gatilho levanta tem frase aqui. Uma que não
  // tiver cai no genérico "não foi possível", que é o que se quer
  // evitar: erro que não distingue causa é erro que ninguém relata.
  it("toda recusa dos gatilhos tem frase própria", () => {
    const levantadas = [...sql.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1]);
    const doDenunciar = new Set([
      "sem_sessao",
      "limite",
      "tipo_invalido",
      "alvo_inexistente",
      "proprio_conteudo",
      "duplicada",
    ]);
    const dosGatilhos = [...new Set(levantadas)].filter(
      (c) => !doDenunciar.has(c) || c === "limite"
    );
    expect(dosGatilhos.length).toBeGreaterThan(5);
    for (const chave of dosGatilhos) {
      expect(mensagemDoErro({ message: chave }), chave).not.toMatch(/Não foi possível/);
    }
  });
});

describe("a frase de cada erro", () => {
  it("o índice de um por par vira 'você já escreveu'", () => {
    expect(mensagemDoErro({ code: "23505", message: "duplicate key" })).toMatch(/já escreveu/);
  });

  it("o resto cai numa frase, e não num código", () => {
    expect(mensagemDoErro({ code: "PGRST301", message: "JWT expired" })).toMatch(
      /Não foi possível/
    );
    expect(mensagemDoErro(null)).toMatch(/Não foi possível/);
  });
});

describe("antes de ir ao banco", () => {
  it("vazio e só espaço não vão", () => {
    expect(problemaNoTexto("")).toMatch(/Escreva/);
    expect(problemaNoTexto("   \n ")).toMatch(/Escreva/);
  });

  it("acima do teto não vai", () => {
    expect(problemaNoTexto("x".repeat(LIMITE_DEPOIMENTO + 1))).toMatch(/máximo/);
    expect(problemaNoTexto("x".repeat(LIMITE_DEPOIMENTO))).toBe("");
  });
});

describe("repartir o que veio", () => {
  const d = (id, autor_id, status) => ({ id, autor_id, status });
  const lista = [
    d("1", "b", "aprovado"),
    d("2", "c", "pendente"),
    d("3", "eu", "pendente"),
    d("4", "d", "recusado"),
    d("5", "e", "oculto"),
    d("6", "eu", "aprovado"),
  ];

  it("o meu sai do monte dos outros, em qualquer estado", () => {
    const r = repartir(lista, "eu");
    expect(r.meus.map((x) => x.id)).toEqual(["3", "6"]);
    expect(r.aprovados.map((x) => x.id)).toEqual(["1"]);
    expect(r.pendentes.map((x) => x.id)).toEqual(["2"]);
    expect(r.recusados.map((x) => x.id)).toEqual(["4"]);
    expect(r.ocultos.map((x) => x.id)).toEqual(["5"]);
  });

  it("sem sessão nada é meu", () => {
    expect(repartir(lista, null).meus).toEqual([]);
  });

  it("lista que não é lista vira vazio", () => {
    expect(repartir(null, "eu").aprovados).toEqual([]);
  });
});

describe("quem pode escrever", () => {
  it("amigo aceito", () => {
    expect(podeEscrever({ euMesmo: false, amigo: true })).toBe(true);
  });
  it("nem eu mesmo, nem quem só segue, nem convite pendente", () => {
    expect(podeEscrever({ euMesmo: true, amigo: false })).toBe(false);
    expect(podeEscrever({ euMesmo: false, amigo: false, euSigo: true })).toBe(false);
    expect(podeEscrever({ euMesmo: false, amigo: false, pendente: true })).toBe(false);
    expect(podeEscrever(null)).toBe(false);
  });
});
