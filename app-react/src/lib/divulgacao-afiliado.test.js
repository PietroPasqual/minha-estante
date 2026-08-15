import { describe, it, expect } from "vitest";
import { GUIA } from "./guia";

// ---------- a frase é uma obrigação de contrato ----------
// O Acordo Operacional do Programa de Associados da Amazon exige que
// esta declaração apareça claramente no site. Ela NÃO é escolha de
// redação: dizer a mesma coisa com outras palavras — como o app fazia —
// comunica bem e não cumpre a exigência.
//
// Este teste existe porque a frase é exatamente o tipo de coisa que
// alguém "melhora" numa revisão de texto sem saber que ela é literal, e
// a quebra só apareceria numa auditoria da Amazon.
const FRASE = "Como associado da Amazon, eu ganho com compras qualificadas";

describe("a declaração de afiliado", () => {
  const verbete = GUIA.find((v) => v.nome === "Comprar");

  it("existe um verbete sobre o link de compra", () => {
    expect(verbete, "o verbete 'Comprar' sumiu do Guia").toBeTruthy();
  });

  it("traz a frase exigida, palavra por palavra", () => {
    expect(verbete.desc).toContain(FRASE);
  });

  // Onde a pessoa lê importa tanto quanto o que ela lê: uma declaração
  // que só existe num atributo `title`, que só aparece com o mouse
  // parado em cima, não é "claramente no site".
  it("a frase vem antes do resto, e não escondida no fim", () => {
    expect(verbete.desc.indexOf(FRASE)).toBe(0);
  });
});
