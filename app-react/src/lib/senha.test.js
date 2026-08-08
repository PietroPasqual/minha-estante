import { describe, it, expect } from "vitest";
import { problemaNaSenha, DICA_SENHA, MINIMO_SENHA } from "./senha";

const ok = (s) => expect(problemaNaSenha(s)).toBe(null);

describe("a regra da senha", () => {
  it("letra e número, com seis ou mais, passa", () => {
    ok("senha1");
    ok("Estanty2026");
    ok("a1b2c3");
  });

  it("curta demais é dito pelo tamanho", () => {
    expect(problemaNaSenha("ab1")).toMatch(/6 caracteres/);
    expect(problemaNaSenha("")).toMatch(/6 caracteres/);
    expect(problemaNaSenha(null)).toMatch(/6 caracteres/);
  });

  it("só números não passa", () => {
    expect(problemaNaSenha("12345678")).toMatch(/letra/i);
  });

  it("só letras não passa", () => {
    expect(problemaNaSenha("senhasenha")).toMatch(/número/i);
  });

  // ---------- o caso que quase passou despercebido ----------
  // O preset "Letters and digits" do GoTrue é uma lista LITERAL de
  // caracteres: a-z, A-Z, 0-9. Letra acentuada não está nela.
  //
  // Um `\p{L}` aqui aceitaria isto como "tem letra", o servidor
  // recusaria assim mesmo, e a pessoa ficaria olhando para uma tela que
  // disse que estava tudo certo. Num app em português isso não é
  // hipotético — acento é o que se digita sem pensar.
  it("senha só com letra acentuada é recusada, como o servidor faria", () => {
    expect(problemaNaSenha("áéíóú1")).toMatch(/letra/i);
    expect(problemaNaSenha("çãõ123")).toMatch(/letra/i);
  });

  // Mas acento não é proibido: o que não pode é a senha DEPENDER só dele.
  it("acento junto de letra comum passa normalmente", () => {
    ok("senhã1");
    ok("coração7");
  });

  // Tamanho primeiro: quem digitou "ab" tem dois problemas, e dizer os
  // dois de uma vez é mais confuso do que resolver um por vez.
  it("com dois problemas, fala do tamanho antes", () => {
    expect(problemaNaSenha("ab")).toMatch(/6 caracteres/);
  });

  // A dica sai de um lugar só: as duas telas que pedem senha já tinham
  // divergido uma vez, quando só uma delas traduzia erro de Auth.
  it("a dica diz as duas exigências", () => {
    expect(DICA_SENHA).toMatch(/6/);
    expect(DICA_SENHA).toMatch(/letras/i);
    expect(DICA_SENHA).toMatch(/números/i);
    expect(MINIMO_SENHA).toBe(6);
  });
});
