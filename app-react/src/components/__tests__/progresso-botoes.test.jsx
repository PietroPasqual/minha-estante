import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CardConteudo } from "../Card";
import Tabs from "../Tabs";
import Estante from "../../features/estante/Estante";
import Demonstracao from "../../features/auth/Demonstracao";
import { useStore } from "../../store/useStore";

const inicial = useStore.getState();
const obra = {
  id: "obra",
  name: "Minha história",
  tipo: "livro",
  chapter: 12,
  last_chapter: 13,
  status: "lendo",
  tags: [],
};
afterEach(() => {
  cleanup();
  useStore.setState(inicial, true);
});

describe("concluir e recomeçar pelos botões do cartão", () => {
  it.each([
    ["manga", "capítulo", "Reler"],
    ["serie", "episódio", "Rever"],
    ["anime", "episódio", "Rever"],
    ["dorama", "episódio", "Rever"],
    ["livro", "página", "Reler"],
    ["filme", "minuto", "Rever"],
  ])("preserva o foco de %s ao concluir e recomeçar", (tipo, unidade, verbo) => {
    const item = { ...obra, tipo };
    const acoes = {
      mudarCap: vi.fn(() =>
        tela.rerender(
          <CardConteudo obra={{ ...item, chapter: 13, status: "finalizado" }} acoes={acoes} />
        )
      ),
      reler: vi.fn(() =>
        tela.rerender(<CardConteudo obra={{ ...item, chapter: 0 }} acoes={acoes} />)
      ),
    };
    const tela = render(<CardConteudo obra={item} acoes={acoes} />);
    const aumentar = screen.getByRole("button", { name: `Aumentar ${unidade}` });
    act(() => aumentar.focus());
    fireEvent.click(aumentar);
    expect(acoes.mudarCap).toHaveBeenCalledExactlyOnceWith(obra.id, 1);
    const recomeçar = screen.getByRole("button", { name: `↺ ${verbo}` });
    expect(document.activeElement).toBe(recomeçar);
    fireEvent.click(recomeçar);
    expect(acoes.reler).toHaveBeenCalledExactlyOnceWith(obra.id);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: `Aumentar ${unidade}` })
    );
    expect(screen.getByRole("button", { name: "0" })).toBeTruthy();
  });

  it.each(["lendo", "finalizado", "comecar"])(
    "entrega o foco à aba %s quando a obra sai da estante",
    async (aba) => {
      const terminou = aba === "finalizado";
      const fila = aba === "comecar";
      const item = { ...obra, status: aba, chapter: terminou ? 13 : fila ? 0 : 12 };
      const editar = () =>
        useStore.setState({
          obras: [
            {
              ...item,
              chapter: terminou ? 0 : fila ? 1 : 13,
              status: terminou || fila ? "lendo" : "finalizado",
            },
          ],
        });
      useStore.setState({
        obras: [item],
        aba,
        mudarCap: editar,
        reler: editar,
        carregando: false,
        selecionadas: [],
        busca: "",
        filtroTipo: "",
        tagsAtivas: [],
        notaMin: 0,
        viewMode: "lista",
        mostrarArquivadas: false,
      });
      render(
        <>
          <Tabs />
          <Estante />
          <button>Outro controle</button>
        </>
      );
      const nome = terminou ? "↺ Reler" : "Aumentar página";
      const acao = screen.getByRole("button", { name: nome });
      act(() => acao.focus());
      fireEvent.click(acao);
      await waitFor(() =>
        expect(document.activeElement).toBe(document.getElementById(`aba-${aba}`))
      );
      await waitFor(() => expect(screen.queryByRole("article")).toBeNull());
      act(() => useStore.setState({ obras: [item] }));
      const novamente = screen.getByRole("button", { name: nome });
      act(() => novamente.focus());
      fireEvent.click(novamente);
      const fora = screen.getByRole("button", { name: "Outro controle" });
      act(() => fora.focus());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      expect(document.activeElement).toBe(fora);
    }
  );
  it("mudar o status também entrega o foco à aba que permanece", async () => {
    useStore.setState({
      obras: [obra],
      aba: "lendo",
      carregando: false,
      selecionadas: [],
      busca: "",
      filtroTipo: "",
      tagsAtivas: [],
      notaMin: 0,
      viewMode: "lista",
      mostrarArquivadas: false,
      mudarStatus: (_id, status) => useStore.setState({ obras: [{ ...obra, status }] }),
    });
    render(
      <>
        <Tabs />
        <Estante />
      </>
    );
    const status = screen.getByRole("combobox", { name: "Status de Minha história" });
    act(() => status.focus());
    fireEvent.change(status, { target: { value: "em_pausa" } });
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("aba-lendo")));
  });
});

describe("o foco da demonstração acompanha a lista filtrada", () => {
  it.each(["lendo", "finalizado", "comecar"])(
    "volta à aba %s sem alterar a loja ou o armazenamento",
    async (aba) => {
      const loja = useStore.getState();
      const armazenamento = { ...localStorage };
      render(<Demonstracao aoVoltar={() => {}} aoCriarConta={() => {}} />);
      const terminou = aba === "finalizado";
      const fila = aba === "comecar";
      const nome = terminou ? "Arcane" : fila ? "O jardim das histórias" : "Berserk";
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar obra pelo nome" }), {
        target: { value: nome },
      });
      const tab = screen.getByRole("tab", {
        name: terminou ? /Finalizado/ : fila ? /Fila/ : /Lendo/,
      });
      fireEvent.click(tab);
      const card = within(screen.getByRole("article", { name: nome }));
      if (!terminou && !fila) {
        fireEvent.click(card.getByRole("button", { name: "212" }));
        const campo = card.getByRole("spinbutton", { name: "Capítulo atual de Berserk" });
        fireEvent.change(campo, { target: { value: "363" } });
        fireEvent.keyDown(campo, { key: "Enter" });
      }
      const acao = card.getByRole("button", {
        name: terminou ? "↺ Rever" : fila ? "Aumentar página" : "Aumentar capítulo",
      });
      act(() => acao.focus());
      fireEvent.click(acao);
      await waitFor(() => expect(document.activeElement).toBe(tab));
      expect(screen.queryByRole("article", { name: nome })).toBeNull();
      expect(useStore.getState()).toBe(loja);
      expect({ ...localStorage }).toEqual(armazenamento);
    }
  );
});
