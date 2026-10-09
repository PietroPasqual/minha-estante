import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import Estante from "../Estante";
import Tabs from "../../../components/Tabs";

const inicial = useStore.getState();
afterEach(() => {
  cleanup();
  useStore.setState(inicial, true);
});

describe("progresso no modo compacto", () => {
  it.each(["lendo", "finalizado"])(
    "ao sair da aba %s entrega o foco à aba, preservando um controle externo",
    async (aba) => {
      const finalizado = aba === "finalizado";
      const obra = {
        id: "obra",
        name: "Minha história",
        tipo: "livro",
        chapter: finalizado ? 13 : 12,
        last_chapter: 13,
        status: aba,
        tags: [],
      };
      const editar = () =>
        useStore.setState({
          obras: [
            { ...obra, chapter: finalizado ? 0 : 13, status: finalizado ? "lendo" : "finalizado" },
          ],
        });
      useStore.setState({
        obras: [obra],
        viewMode: "compacto",
        carregando: false,
        aba,
        busca: "",
        filtroTipo: "",
        tagsAtivas: [],
        notaMin: 0,
        mostrarArquivadas: false,
        mudarCap: editar,
        reler: editar,
      });
      render(
        <>
          <Tabs />
          <Estante />
          <button>Outro controle</button>
        </>
      );
      const acao = await screen.findByRole("button", {
        name: finalizado ? "Reler Minha história" : "Aumentar página de Minha história",
      });
      act(() => acao.focus());
      fireEvent.click(acao);
      await waitFor(() =>
        expect(document.activeElement).toBe(document.getElementById(`aba-${aba}`))
      );
      expect(document.querySelector(".lc-row")).toBeNull();
      act(() => useStore.setState({ obras: [obra] }));
      const novaAcao = screen.getByRole("button", {
        name: finalizado ? "Reler Minha história" : "Aumentar página de Minha história",
      });
      act(() => novaAcao.focus());
      fireEvent.click(novaAcao);
      const fora = screen.getByRole("button", { name: "Outro controle" });
      act(() => fora.focus());
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
      expect(document.activeElement).toBe(fora);
    }
  );
  it.each([
    ["manga", "capítulo", "Reler"],
    ["serie", "episódio", "Rever"],
    ["anime", "episódio", "Rever"],
    ["dorama", "episódio", "Rever"],
    ["livro", "página", "Reler"],
    ["filme", "minuto", "Rever"],
  ])("identifica %s e preserva o foco ao concluir e recomeçar", async (tipo, unidade, verbo) => {
    const obra = {
      id: "obra",
      name: "Minha história",
      tipo,
      chapter: 12,
      last_chapter: 13,
      status: "lendo",
      tags: [],
    };
    const editar = (p) => useStore.setState({ obras: [{ ...useStore.getState().obras[0], ...p }] });
    const mudar = vi.fn(() => editar({ chapter: 13, status: "finalizado" }));
    const reler = vi.fn(() => editar({ chapter: 0, status: "lendo" }));
    useStore.setState({
      obras: [obra],
      viewMode: "compacto",
      carregando: false,
      aba: "todos",
      busca: "",
      filtroTipo: "",
      tagsAtivas: [],
      notaMin: 0,
      mostrarArquivadas: false,
      mudarCap: mudar,
      reler,
    });
    render(<Estante />);
    const aumentar = await screen.findByRole("button", {
      name: `Aumentar ${unidade} de Minha história`,
    });
    expect(
      screen.getByRole("button", { name: `Diminuir ${unidade} de Minha história` })
    ).toBeTruthy();
    act(() => aumentar.focus());
    fireEvent.click(aumentar);
    expect(mudar).toHaveBeenCalledExactlyOnceWith("obra", 1);
    const recomeçar = screen.getByRole("button", { name: `${verbo} Minha história` });
    expect(recomeçar).toBe(aumentar);
    expect(document.activeElement).toBe(recomeçar);
    expect(screen.queryByRole("button", { name: /^Diminuir / })).toBeNull();
    fireEvent.click(recomeçar);
    expect(reler).toHaveBeenCalledExactlyOnceWith("obra");
    expect(screen.getByRole("button", { name: `Aumentar ${unidade} de Minha história` })).toBe(
      document.activeElement
    );
    expect(document.querySelector(".lc-num").textContent).toBe("0 / 13");
  });
});
