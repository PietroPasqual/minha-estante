import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import Toolbar from "../Toolbar";

// ---------- "1 pendente" não dizia pendente de quê ----------
// O aviso mora numa fileira de FILTROS, e ali "pendente" lê-se como um
// estado de obra — mais um filtro — e não como "alteração ainda não
// enviada", que é o que ele significa. A única explicação estava no
// `title`, que no celular não aparece nunca.
const montar = (pendentes) => {
  useStore.setState({ pendentes, obras: [], busca: "", filtroTipo: "todos" });
  render(<Toolbar />);
};

beforeEach(() => {
  cleanup();
  useStore.setState({ pendentes: 0, obras: [], busca: "", filtroTipo: "todos" });
});

describe("o aviso da fila diz o que está preso", () => {
  it("uma alteração: fala em enviar, não em pendência", () => {
    montar(1);
    expect(screen.getByText("1 alteração a enviar")).toBeTruthy();
    expect(screen.queryByText(/pendente/i)).toBeNull();
  });

  it("mais de uma concorda no plural", () => {
    montar(12);
    expect(screen.getByText("12 alterações a enviar")).toBeTruthy();
  });

  it("com a fila vazia não aparece nada", () => {
    montar(0);
    expect(screen.queryByText(/a enviar/i)).toBeNull();
  });

  // O mesmo caminho do Toast e do BackupCard: quando o número muda, quem
  // usa leitor de tela ouve. Sem isto, a única forma de saber que ainda
  // há coisa presa era varrer a barra com o dedo.
  it("é uma região de estado, e não um texto qualquer no meio da barra", () => {
    montar(1);
    const aviso = screen.getByRole("status");
    expect(aviso.className).toContain("fila-badge");
    expect(aviso.textContent).toContain("1 alteração a enviar");
  });

  // O ícone é decoração: o nome acessível tem de ser a frase, e não a
  // frase mais um "img" no meio.
  it("o ícone não entra no que o leitor de tela lê", () => {
    montar(1);
    const svg = screen.getByRole("status").querySelector("svg");
    expect(svg, "o ícone de enviar sumiu do aviso").toBeTruthy();
    expect(svg.getAttribute("aria-hidden")).toBe("true");
  });
});
