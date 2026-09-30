import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

// A estante mora em duas folhas; ver `folhas.js`.
const REGRAS = analisarCss(cssDaEstante());
const regra = (sel) => REGRAS.find((r) => r.sel === sel);

// ---------- o botão que lia como selo ----------
// "Limpar tudo" nasceu encostado à direita, com metade da fileira vazia
// ao lado. Na captura do dono ele parecia pendurado no canto do título —
// o buraco à esquerda era maior que o alvo. Cheio, ele é o mesmo botão
// tracejado do "Mais detalhes", e as duas linhas que falam SOBRE o
// formulário passam a ter a mesma medida.
describe("o Limpar tudo ocupa a fileira inteira", () => {
  it("o botão é largo, e não um pedaço da linha", () => {
    const r = regra(".btn-limpar");
    expect(r, "a regra do botão de limpar sumiu").toBeTruthy();
    expect(r.corpo).toMatch(/width:\s*100%/);
  });

  it("e o invólucro não o empurra mais para um canto", () => {
    const r = regra(".form-limpar");
    expect(r, "o invólucro do botão sumiu").toBeTruthy();
    expect(r.corpo, "voltou a alinhar o botão num canto da fileira").not.toMatch(/justify-content/);
  });

  // Mesma medida que o `.btn-more`: se um dia ele deixar de ser largo, a
  // comparação aqui é o que diz que os dois se separaram.
  it("a medida é a mesma do botão de Mais detalhes", () => {
    expect(regra(".btn-more").corpo).toMatch(/width:\s*100%/);
  });
});
