import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";
import ErrorBoundary from "../ErrorBoundary";

// Um erro de renderização apagava o app inteiro (tela preta, sem saída).
// Foi o que aconteceu com o chat no celular.
const Quebra = () => {
  throw new Error("falha proposital");
};

describe("proteção contra tela preta", () => {
  afterEach(cleanup);

  it("erro no componente não apaga a tela", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(
      <ErrorBoundary>
        <Quebra />
      </ErrorBoundary>
    );
    expect(container.textContent).toContain("Algo deu errado");
    console.error.mockRestore();
  });

  it("o que está fora do erro continua funcionando", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(
      <>
        <p>estante intacta</p>
        <ErrorBoundary>
          <Quebra />
        </ErrorBoundary>
      </>
    );
    expect(container.textContent).toContain("estante intacta");
    console.error.mockRestore();
  });

  it("erro dentro de modal oferece voltar e chama o fechar", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fechar = vi.fn();
    const { container } = render(
      <ErrorBoundary aoFechar={fechar}>
        <Quebra />
      </ErrorBoundary>
    );
    fireEvent.click(container.querySelector(".btn-primary"));
    expect(fechar).toHaveBeenCalled();
    console.error.mockRestore();
  });

  it("sem erro, mostra o conteúdo normal", () => {
    const { container } = render(
      <ErrorBoundary>
        <p>tudo certo</p>
      </ErrorBoundary>
    );
    expect(container.textContent).toBe("tudo certo");
  });
});
