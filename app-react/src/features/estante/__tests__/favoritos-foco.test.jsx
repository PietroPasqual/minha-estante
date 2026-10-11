import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import Estante from "../Estante";
import Tabs from "../../../components/Tabs";
import Demonstracao from "../../auth/Demonstracao";

const inicial = useStore.getState();
const obra = {
  id: "obra",
  name: "Minha história",
  tipo: "livro",
  chapter: 12,
  last_chapter: 13,
  status: "lendo",
  tags: [],
  favorite: true,
};
afterEach(() => {
  cleanup();
  useStore.setState(inicial, true);
});

function montar(viewMode, extra = {}) {
  const abrirForm = vi.fn();
  const favoritar = vi.fn((id) =>
    useStore.setState({
      obras: useStore
        .getState()
        .obras.map((o) => (o.id === id ? { ...o, favorite: !o.favorite } : o)),
    })
  );
  useStore.setState({
    obras: [obra],
    viewMode,
    carregando: false,
    aba: "favoritos",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    notaMin: 0,
    mostrarArquivadas: false,
    pastaAberta: null,
    selecionadas: [],
    toggleFavorito: favoritar,
    abrirForm,
    ...extra,
  });
  render(
    <>
      <Tabs />
      <Estante />
      <button>Outro controle</button>
    </>
  );
  return { abrirForm, favoritar };
}

describe("favoritos nas visualizações da estante", () => {
  const prepararExclusao = (pastaAberta = null) => {
    const pedirExclusao = vi.fn((id) => {
      const estado = useStore.getState();
      if (estado.confirmarId !== id) useStore.setState({ confirmarId: id });
      else
        useStore.setState({
          confirmarId: null,
          obras: estado.obras.filter((item) => item.id !== id),
        });
    });
    montar("lista", {
      aba: "todos",
      confirmarId: null,
      pedirExclusao,
      pastaAberta,
      obras: [{ ...obra, serie: pastaAberta }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Mais ações para Minha história" }));
    const excluir = screen.getByRole("menuitem", { name: "Excluir Minha história" });
    act(() => excluir.focus());
    fireEvent.click(excluir);
    expect(screen.getByRole("article", { name: obra.name })).toBeTruthy();
    expect(document.activeElement).toBe(excluir);
    fireEvent.click(screen.getByRole("menuitem", { name: "Confirmar exclusão de Minha história" }));
    expect(pedirExclusao).toHaveBeenCalledTimes(2);
  };

  it.each([null, "Coleção"])(
    "excluir pelo menu entrega o foco à aba, inclusive dentro da pasta (%s)",
    async (pastaAberta) => {
      prepararExclusao(pastaAberta);
      await waitFor(() =>
        expect(document.activeElement).toBe(document.getElementById("aba-todos"))
      );
    }
  );

  it("excluir não rouba o foco de outro controle escolhido em seguida", async () => {
    prepararExclusao();
    const outro = screen.getByRole("button", { name: "Outro controle" });
    act(() => outro.focus());
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(document.activeElement).toBe(outro);
  });

  it.each(["lista", "compacto", "grade"])(
    "%s entrega o foco à aba ao remover o favorito e preserva um controle externo",
    async (modo) => {
      const { favoritar } = montar(modo);
      const estrela = await screen.findByRole("button", {
        name: "Remover dos favoritos",
        exact: true,
      });
      act(() => estrela.focus());
      fireEvent.click(estrela);
      expect(favoritar).toHaveBeenCalledExactlyOnceWith(obra.id);
      await waitFor(() =>
        expect(document.activeElement).toBe(document.getElementById("aba-favoritos"))
      );
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: "Remover dos favoritos", exact: true })
        ).toBeNull()
      );
      act(() => useStore.setState({ obras: [obra] }));
      const novamente = await screen.findByRole("button", {
        name: "Remover dos favoritos",
        exact: true,
      });
      act(() => novamente.focus());
      fireEvent.click(novamente);
      const outro = screen.getByRole("button", { name: "Outro controle" });
      act(() => outro.focus());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      expect(document.activeElement).toBe(outro);
      expect(useStore.getState().obras[0].chapter).toBe(12);
    }
  );

  it.each(["lista", "compacto", "grade"])(
    "%s mantém o foco quando a obra permanece em Todos",
    async (modo) => {
      montar(modo, { aba: "todos" });
      const estrela = await screen.findByRole("button", {
        name: "Remover dos favoritos",
        exact: true,
      });
      act(() => estrela.focus());
      fireEvent.click(estrela);
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      expect(document.activeElement).toBe(estrela);
      expect(estrela.getAttribute("aria-pressed")).toBe("false");
    }
  );

  it.each(["Enter", " "])(
    "%s na estrela da grade preserva a ativação nativa e não abre edição",
    async (key) => {
      const { abrirForm, favoritar } = montar("grade", { aba: "todos" });
      const estrela = screen.getByRole("button", { name: "Remover dos favoritos", exact: true });
      act(() => estrela.focus());
      expect(fireEvent.keyDown(estrela, { key })).toBe(true);
      fireEvent.click(estrela);
      expect(abrirForm).not.toHaveBeenCalled();
      expect(favoritar).toHaveBeenCalledExactlyOnceWith(obra.id);
      const tile = screen.getByRole("button", { name: "Editar Minha história", exact: true });
      expect(fireEvent.keyDown(tile, { key })).toBe(false);
      expect(abrirForm).toHaveBeenCalledExactlyOnceWith(useStore.getState().obras[0]);
    }
  );

  it("remover um favorito dentro da pasta mantém o foco na obra que permanece", async () => {
    montar("lista", { pastaAberta: "Coleção", obras: [{ ...obra, serie: "Coleção" }] });
    const estrela = screen.getByRole("button", { name: "Remover dos favoritos", exact: true });
    act(() => estrela.focus());
    fireEvent.click(estrela);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(document.activeElement).toBe(estrela);
    expect(screen.getByRole("article", { name: obra.name })).toBeTruthy();
  });

  it("concluir dentro da pasta mantém o foco mesmo quando a aba externa é Lendo", async () => {
    montar("lista", {
      aba: "lendo",
      pastaAberta: "Coleção",
      obras: [{ ...obra, serie: "Coleção" }],
      mudarCap: () =>
        useStore.setState({
          obras: [{ ...obra, serie: "Coleção", chapter: 13, status: "finalizado" }],
        }),
    });
    const aumentar = screen.getByRole("button", { name: "Aumentar página", exact: true });
    act(() => aumentar.focus());
    fireEvent.click(aumentar);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "↺ Reler", exact: true })
    );
    expect(screen.getByRole("article", { name: obra.name })).toBeTruthy();
  });

  it("a demo sai de Favoritos sem alterar a loja ou o armazenamento", async () => {
    const loja = useStore.getState();
    const armazenamento = { ...localStorage };
    render(<Demonstracao aoVoltar={() => {}} aoCriarConta={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar obra pelo nome" }), {
      target: { value: "Berserk" },
    });
    fireEvent.click(screen.getByRole("tab", { name: /Favoritos/ }));
    const estrela = within(screen.getByRole("article", { name: "Berserk" })).getByRole("button", {
      name: "Remover dos favoritos",
      exact: true,
    });
    act(() => estrela.focus());
    fireEvent.click(estrela);
    await waitFor(() =>
      expect(document.activeElement).toBe(document.getElementById("demo-aba-favoritos"))
    );
    expect(screen.queryByRole("article", { name: "Berserk" })).toBeNull();
    expect(useStore.getState()).toBe(loja);
    expect({ ...localStorage }).toEqual(armazenamento);
  });
});
