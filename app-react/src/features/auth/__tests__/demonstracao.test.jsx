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
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByRole("heading", { name: "Nenhuma história por aqui." })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(screen.getByLabelText("Tipo de mídia").value).toBe("todos");
    expect(screen.getByRole("tab", { name: /Todos/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("adiciona uma obra, retira filtros que a esconderiam e finaliza pelo status", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "manga" } });
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.change(screen.getByLabelText("Buscar na estante"), { target: { value: "Berserk" } });
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "  Meu livro  " } });
    fireEvent.change(screen.getByLabelText("Mídia da nova obra"), { target: { value: "livro" } });
    fireEvent.change(screen.getByLabelText("Páginas"), { target: { value: "200" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    expect(screen.getAllByRole("article")).toHaveLength(7);
    expect(screen.getByLabelText("Buscar na estante").value).toBe("");
    expect(card("Meu livro").getByRole("progressbar").getAttribute("max")).toBe("200");
    fireEvent.change(screen.getByLabelText("Status de Meu livro"), {
      target: { value: "finalizado" },
    });
    expect(card("Meu livro").getByRole("progressbar").getAttribute("value")).toBe("200");
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.queryByRole("article", { name: "Meu livro" })).toBeNull();
  });

  it("busca sem acentos e combina o nome com mídia e status", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Buscar na estante"), { target: { value: "alem" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Além das nuvens" })).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Em pausa/ }));
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "filme" } });
    expect(screen.getAllByRole("article")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "livro" } });
    expect(screen.queryByRole("article")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar exemplos" }));
    expect(screen.getByLabelText("Buscar na estante").value).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });

  it("limpa uma seleção vazia sem reiniciar progresso, favoritos ou a obra adicionada", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Aumentar progresso de Berserk" }));
    fireEvent.click(screen.getByRole("button", { name: "Favoritar Arcane" }));
    fireEvent.click(screen.getByText("Adicionar obra de exemplo"));
    fireEvent.change(screen.getByLabelText("Nome da obra"), { target: { value: "Minha leitura" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Adicionar à demonstração" }).closest("form")
    );
    fireEvent.change(screen.getByLabelText("Buscar na estante"), {
      target: { value: "inexistente" },
    });
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "livro" } });
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(screen.queryAllByRole("article")).toHaveLength(0);
    expect(screen.getByRole("status", { name: "Resultados da demonstração" }).textContent).toMatch(
      /0 obras/
    );
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as obras" }));
    expect(screen.getAllByRole("article")).toHaveLength(7);
    expect(screen.getByRole("article", { name: "Minha leitura" })).toBeTruthy();
    expect(card("Berserk").getByRole("status", { name: "Progresso de Berserk" }).textContent).toBe(
      "213 de 364"
    );
    expect(
      screen.getByRole("button", { name: "Favoritar Arcane" }).getAttribute("aria-pressed")
    ).toBe("true");
    expect(screen.queryByRole("group", { name: "Filtros aplicados" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Todos/ }));
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });

  it("remove cada filtro separadamente e devolve foco ao controle correspondente", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Tipo de mídia"), { target: { value: "filme" } });
    fireEvent.click(screen.getByRole("tab", { name: /Em pausa/ }));
    fireEvent.change(screen.getByLabelText("Buscar na estante"), { target: { value: "Berserk" } });
    fireEvent.click(screen.getByRole("button", { name: "Remover busca por Berserk" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Buscar na estante"));
    expect(screen.getByLabelText("Tipo de mídia").value).toBe("filme");
    expect(screen.getByRole("tab", { name: /Em pausa/ }).getAttribute("aria-selected")).toBe(
      "true"
    );
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Além das nuvens" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Buscar na estante"), { target: { value: "alem" } });
    fireEvent.click(screen.getByRole("button", { name: "Remover filtro de mídia: Filme" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Tipo de mídia"));
    expect(screen.getByLabelText("Buscar na estante").value).toBe("alem");
    expect(screen.getByRole("tab", { name: /Em pausa/ }).getAttribute("aria-selected")).toBe(
      "true"
    );
    fireEvent.click(screen.getByRole("button", { name: "Remover filtro: Em pausa" }));
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Todos/ }));
    expect(screen.getByLabelText("Buscar na estante").value).toBe("alem");
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByLabelText("Buscar na estante").value).toBe("");
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });

  it("orienta como favoritar quando a última favorita sai da aba", () => {
    montar();
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    fireEvent.click(screen.getByRole("button", { name: "Favoritar Berserk" }));
    expect(screen.getByRole("heading", { name: "Um lugar para suas favoritas." })).toBeTruthy();
    expect(screen.getByText(/Toque na estrela de uma obra/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as obras" }));
    expect(
      screen.getByRole("button", { name: "Favoritar Berserk" }).getAttribute("aria-pressed")
    ).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Favoritar Arcane" }));
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("article", { name: "Arcane" })).toBeTruthy();
  });

  it("navega pelas abas pelo teclado e atualiza contagens depois das ações", () => {
    montar();
    const todos = screen.getByRole("tab", { name: "Todos 6" });
    todos.focus();
    fireEvent.keyDown(todos, { key: "ArrowRight" });
    const lendo = screen.getByRole("tab", { name: "Lendo 2" });
    expect(document.activeElement).toBe(lendo);
    expect(lendo.getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("article")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Status de Haikyu!!"), {
      target: { value: "finalizado" },
    });
    expect(screen.getByRole("tab", { name: "Lendo 1" })).toBe(lendo);
    expect(screen.getByRole("tab", { name: "Finalizados 2" })).toBeTruthy();
    expect(screen.queryByRole("article", { name: "Haikyu!!" })).toBeNull();
    fireEvent.keyDown(lendo, { key: "End" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Favoritos 1$/ }));
    fireEvent.keyDown(document.activeElement, { key: "ArrowRight" });
    expect(document.activeElement).toBe(todos);
    fireEvent.keyDown(todos, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /Favoritos 1$/ }));
    fireEvent.keyDown(document.activeElement, { key: "Home" });
    expect(document.activeElement).toBe(todos);
    fireEvent.keyDown(todos, { key: "Tab" });
    expect(todos.getAttribute("aria-selected")).toBe("true");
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
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });
});
