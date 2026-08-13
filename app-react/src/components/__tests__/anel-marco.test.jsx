import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import AnelMarco from "../AnelMarco";
import { progressoDoMarco } from "../../lib/marcos";

afterEach(cleanup);

const arco = (c) => c.querySelector(".anel-feito");
const apagado = (c) => Number(arco(c).getAttribute("stroke-dashoffset"));
const volta = (c) => Number(arco(c).getAttribute("stroke-dasharray"));

// ---------- o anel é a ÚNICA fonte desta informação na tela ----------
// O "faltam X para o próximo marco" existia só dentro do atributo
// `title` do selo do cabeçalho. `title` é tooltip: aparece ao pousar o
// mouse e, no celular, NUNCA aparece. A informação existia e era
// inalcançável no aparelho em que este app mais é usado.
//
// Como o anel é a única fonte, o rótulo acessível não é acessório — sem
// ele a informação continua inalcançável, agora para outro grupo.
describe("o anel conta quanto falta", () => {
  it("diz quantos dias faltam e para qual marco", () => {
    render(<AnelMarco dias={12} />);
    // 12 dias: faltam 13 para os 25
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Faltam 13 dias para o marco de 25 dias"
    );
  });

  it("no singular, não diz 'faltam 1 dias'", () => {
    render(<AnelMarco dias={9} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Falta 1 dia para o marco de 10 dias"
    );
  });

  it("o rótulo bate com a conta, sem recalcular por fora", () => {
    for (const d of [0, 3, 10, 24, 60]) {
      cleanup();
      render(<AnelMarco dias={d} />);
      const { faltam, ate } = progressoDoMarco(d);
      expect(screen.getByRole("img").getAttribute("aria-label")).toContain(String(faltam));
      expect(screen.getByRole("img").getAttribute("aria-label")).toContain(String(ate));
    }
  });
});

// ---------- o desenho segue a fração ----------
// `stroke-dashoffset` é o quanto da volta fica APAGADO: volta inteira =
// anel vazio, zero = anel cheio. É o inverso da fração, e trocar os dois
// desenharia o progresso ao contrário — que passaria despercebido, porque
// o anel continuaria "funcionando".
describe("o arco desenhado segue a fração", () => {
  it("no começo do degrau, o anel está vazio", () => {
    const { container } = render(<AnelMarco dias={10} />);
    expect(apagado(container)).toBeCloseTo(volta(container), 3);
  });

  it("na véspera do marco, está quase cheio", () => {
    const { container } = render(<AnelMarco dias={9} />);
    // 90% feito => 10% apagado
    expect(apagado(container)).toBeCloseTo(volta(container) * 0.1, 3);
  });

  it("quanto mais perto do marco, menos sobra apagado", () => {
    const sobra = [3, 5, 8, 9].map((d) => {
      cleanup();
      const { container } = render(<AnelMarco dias={d} />);
      return apagado(container);
    });
    const ordenado = [...sobra].sort((a, b) => b - a);
    expect(sobra).toEqual(ordenado);
  });

  it("a trilha existe mesmo com o anel vazio, para ele ter forma", () => {
    const { container } = render(<AnelMarco dias={10} />);
    expect(container.querySelector(".anel-trilha")).toBeTruthy();
  });
});

describe("o anel embrulha o que recebe", () => {
  it("a chama continua dentro dele", () => {
    const { container } = render(
      <AnelMarco dias={5}>
        <span className="streak-chama">🔥</span>
      </AnelMarco>
    );
    expect(container.querySelector(".anel-miolo .streak-chama")).toBeTruthy();
  });
});
