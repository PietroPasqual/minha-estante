import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import GuiaModal from "../GuiaModal";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const corpoDe = (seletor) => {
  const i = css.indexOf(seletor);
  expect(i, `${seletor} sumiu do CSS`).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf("}", i));
};

afterEach(cleanup);

// ---------- o vão por onde o conteúdo vazava ----------
// O usuário fotografou um cartão do guia aparecendo ABAIXO da faixa do
// "Entendi", entre ela e a borda de baixo do modal.
//
// A causa: `bottom: 0` prende a faixa no fim da caixa de CONTEÚDO, e não
// no fim da caixa de padding. Como o `.modal` tinha `padding-bottom`,
// sobrava exatamente essa altura de área rolável embaixo da faixa — e o
// conteúdo passava por ali em qualquer posição de rolagem que não fosse
// o fim.
//
// Medido no Chromium com o DOM real do guia, em quatro larguras: o vão
// era de 18px a 360, 20px a 430 e 29px a 768 e 1280, com 3 a 4 cartões
// pintando dentro dele. Depois do conserto: 0 em todas, e 0 cartões.
//
// (A medição ANTERIOR não tinha achado nada, e o erro era meu: eu punha
// `scrollTop = scrollHeight * fração`, que já estoura o máximo e gruda no
// FIM da rolagem — o único lugar onde o vão fica vazio. O certo é
// `(scrollHeight - clientHeight) * fração`. Teste que passa vazio.)
describe("o rodapé preso não deixa vão embaixo", () => {
  it("modal com rodapé preso zera o padding de baixo", () => {
    const corpo = corpoDe(".modal:has(.modal-actions.fixa) {");
    expect(corpo).toMatch(/padding-bottom:\s*0/);
  });

  // O `:has()` é o que amarra as duas regras. Sem ele — zerando o padding
  // de TODO `.modal` — os modais curtos, que não têm faixa nenhuma para
  // devolver o respiro, ficariam com o conteúdo colado na borda.
  it("e zera só nesses, não em todo modal", () => {
    expect(css).not.toMatch(/^\s*\.modal \{[^}]*padding-bottom:\s*0/m);
    expect(corpoDe(".modal:has(.modal-actions.fixa) {")).toContain(":has(");
  });

  // Zerar o padding do modal tirou de lá o `env(safe-area-inset-bottom)`,
  // que existia para o indicador do iPhone. Ele precisa reaparecer na
  // faixa, que agora é quem encosta na borda — senão o "Entendi" fica
  // debaixo do risquinho do iOS, e ninguém consegue apertá-lo.
  it("o respiro do iPhone mudou de lugar junto", () => {
    const corpo = corpoDe(".modal-actions.fixa {");
    const padding = corpo.match(/padding:([^;]*);/)[1];
    expect(padding, "a faixa precisa reservar o vão do indicador do iPhone").toContain(
      "safe-area-inset-bottom"
    );
  });

  // A faixa continua `sticky` e presa em `bottom: 0` — o conserto foi no
  // padding, não em trocar o mecanismo.
  it("a faixa segue sticky no fim da rolagem", () => {
    const corpo = corpoDe(".modal-actions.fixa {");
    expect(corpo).toContain("position: sticky");
    expect(corpo).toContain("bottom: 0");
  });
});

// ---------- e nada pode nascer DEPOIS dela ----------
// `sticky` só segura o que rola por baixo. Um irmão colocado depois da
// faixa ficaria embaixo dela para sempre, em qualquer posição de rolagem
// — a mesma aparência que o usuário fotografou, por outra causa, e que o
// conserto do padding não pegaria.
describe("a faixa é o último filho do modal", () => {
  it("nada é renderizado depois do rodapé preso", () => {
    render(<GuiaModal />);
    const faixa = document.querySelector(".modal-actions.fixa");
    expect(faixa, "o guia perdeu o rodapé preso").toBeTruthy();
    expect(faixa.nextElementSibling, "alguém pôs conteúdo depois da faixa").toBe(null);
  });
});
