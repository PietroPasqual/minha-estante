import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Toolbar from "../../features/estante/Toolbar";
import Demonstracao from "../../features/auth/Demonstracao";
import Tagbar from "../Tagbar";
import { useStore } from "../../store/useStore";

const inicial = useStore.getState();
afterEach(() => {
  cleanup();
  useStore.setState(inicial, true);
});

function estante(filtros = {}) {
  useStore.setState({
    obras: [],
    busca: "Berserk",
    filtroTipo: "manga",
    tagsAtivas: ["ação"],
    notaMin: 8,
    ...filtros,
  });
  render(
    <>
      <Toolbar />
      <Tagbar />
      <button>Outro controle</button>
    </>
  );
}

function remover(nome) {
  const botao = screen.getByRole("button", { name: nome });
  act(() => botao.focus());
  fireEvent.click(botao);
}

describe("foco ao remover filtros ativos", () => {
  it("segue para o próximo filtro, ou para o anterior no fim da barra", () => {
    estante();
    remover("Remover o filtro Mangá/Manhwa");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remover o filtro #ação" })
    );
    remover("Remover o filtro ★ 8+");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remover o filtro #ação" })
    );
    remover('Remover o filtro "Berserk"');
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remover o filtro #ação" })
    );
  });

  it.each([false, true])("volta a Filtros quando a barra some (limpar todos: %s)", (todos) => {
    estante(todos ? {} : { busca: "", filtroTipo: "", notaMin: 0 });
    remover(todos ? /limpar 4 filtros/ : "Remover o filtro #ação");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Filtros", exact: true })
    );
    expect(document.querySelector(".tagbar")).toBeNull();
    expect(useStore.getState()).toMatchObject({
      busca: "",
      filtroTipo: "",
      tagsAtivas: [],
      notaMin: 0,
    });
  });

  it("uma alteração feita fora da barra preserva o foco externo", () => {
    estante();
    const outro = screen.getByRole("button", { name: "Outro controle" });
    act(() => outro.focus());
    act(() => useStore.getState().setFiltroTipo(""));
    expect(document.activeElement).toBe(outro);
    fireEvent.click(screen.getByRole("button", { name: "Remover o filtro #ação" }));
    expect(document.activeElement).toBe(outro);
  });

  it("a demonstração segue os filtros sem alterar a loja ou o armazenamento", () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    render(<Demonstracao aoVoltar={() => {}} aoCriarConta={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar obra pelo nome" }), {
      target: { value: "Berserk" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Filtros\s*1$/ }));
    const painel = within(screen.getByRole("dialog", { name: "Filtros da estante" }));
    fireEvent.click(painel.getByRole("button", { name: "Mangá/Manhwa", exact: true }));
    fireEvent.click(painel.getByRole("button", { name: "#ação", exact: true }));
    fireEvent.click(painel.getByRole("button", { name: "Ver 1 obra", exact: true }));
    remover("Remover o filtro Mangá/Manhwa");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remover o filtro #ação" })
    );
    remover('Remover o filtro "Berserk"');
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Remover o filtro #ação" })
    );
    remover("Remover o filtro #ação");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Filtros", exact: true })
    );
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });
});
