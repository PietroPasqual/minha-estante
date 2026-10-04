import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Demonstracao from "../Demonstracao";
import { useStore } from "../../../store/useStore";

afterEach(cleanup);
const montar = (props = {}) =>
  render(<Demonstracao aoVoltar={vi.fn()} aoCriarConta={vi.fn()} {...props} />);
const card = (nome) => within(screen.getByRole("article", { name: nome }));

describe("experimentar uma estante sem conta", () => {
  it("altera progresso e favoritos sem modificar a loja nem o armazenamento", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Aumentar progresso de Berserk" }));
    expect(card("Berserk").getByRole("status", { name: "Progresso de Berserk" }).textContent).toBe(
      "213 de 364"
    );
    fireEvent.click(screen.getByRole("button", { name: "Favoritar Arcane" }));
    expect(
      screen.getByRole("button", { name: "Favoritar Arcane" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });

  it("respeita os limites e reabre uma obra finalizada ao reduzir o progresso", () => {
    montar();
    expect(
      screen.getByRole("button", { name: "Diminuir progresso de O jardim das histórias" }).disabled
    ).toBe(true);
    expect(screen.getByRole("button", { name: "Aumentar progresso de Arcane" }).disabled).toBe(
      true
    );
    fireEvent.click(screen.getByRole("button", { name: "Diminuir progresso de Arcane" }));
    expect(screen.getByLabelText("Status de Arcane").value).toBe("lendo");
    fireEvent.click(screen.getByRole("button", { name: "Aumentar progresso de Arcane" }));
    expect(screen.getByLabelText("Status de Arcane").value).toBe("finalizado");
    expect(card("Arcane").getByRole("progressbar").getAttribute("value")).toBe("9");
  });

  it("combina filtros, apresenta o vazio e permite recuperar os exemplos", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "serie" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Só favoritos" }));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByText(/Nenhuma obra neste filtro/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.getByLabelText("Tipo de mídia").value).toBe("todos");
    expect(screen.getByRole("button", { name: "Só favoritos" }).getAttribute("aria-pressed")).toBe(
      "false"
    );
  });

  it("adiciona uma obra, retira filtros que a esconderiam e finaliza pelo status", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "manga" } });
    fireEvent.click(screen.getByRole("button", { name: "Só favoritos" }));
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "  Meu livro  " } });
    fireEvent.change(screen.getByLabelText("Mídia da nova obra"), { target: { value: "livro" } });
    fireEvent.change(screen.getByLabelText("Páginas"), { target: { value: "200" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    expect(screen.getAllByRole("article")).toHaveLength(4);
    expect(card("Meu livro").getByRole("progressbar").getAttribute("max")).toBe("200");
    fireEvent.change(screen.getByLabelText("Status de Meu livro"), {
      target: { value: "finalizado" },
    });
    expect(card("Meu livro").getByRole("progressbar").getAttribute("value")).toBe("200");
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.queryByRole("article", { name: "Meu livro" })).toBeNull();
  });

  it("rejeita um total inválido e não adiciona nomes vazios", () => {
    montar();
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    const form = screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form");
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "Teste" } });
    for (const value of ["0", "1.5", "100001"]) {
      fireEvent.change(screen.getByLabelText("Capítulo final"), { target: { value } });
      fireEvent.submit(form);
      expect(screen.getByRole("alert").textContent).toMatch(/total inteiro/);
    }
    fireEvent.change(screen.getByLabelText("Capítulo final"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "  " } });
    fireEvent.submit(form);
    expect(screen.getByRole("alert").textContent).toMatch(/nome da obra/);
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });
});
