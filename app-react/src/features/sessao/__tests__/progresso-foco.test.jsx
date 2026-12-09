import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import { criarSessaoLeitura } from "../../../lib/sessaoLeitura";
import SessaoLeituraGlobal from "../SessaoLeituraGlobal";

const inicial = useStore.getState();
afterEach(() => {
  cleanup();
  useStore.setState(inicial, true);
  localStorage.clear();
});

describe("progresso no Modo Foco", () => {
  it.each([
    ["manga", "Capítulo", "Reler", "Lendo"],
    ["serie", "Episódio", "Rever", "Vendo"],
    ["anime", "Episódio", "Rever", "Vendo"],
    ["dorama", "Episódio", "Rever", "Vendo"],
    ["livro", "Página", "Reler", "Lendo"],
    ["filme", "Minuto", "Rever", "Vendo"],
  ])("acompanha a unidade de %s sem reiniciar a sessão", (tipo, unidade, verbo, estado) => {
    const obra = {
      id: "obra",
      name: "Minha história",
      tipo,
      chapter: 12,
      last_chapter: 13,
      status: "lendo",
      tags: [],
    };
    const sessao = criarSessaoLeitura(obra.id);
    const editar = (p) => useStore.setState({ obras: [{ ...useStore.getState().obras[0], ...p }] });
    const mudar = vi.fn(() => editar({ chapter: 13, status: "finalizado" }));
    const reler = vi.fn(() => editar({ chapter: 0, status: "lendo" }));
    useStore.setState({
      obras: [obra],
      user: null,
      carregando: false,
      sessaoLeitura: sessao,
      modoFocoAberto: true,
      sessaoLeituraAntiga: false,
      trocaSessaoPendente: null,
      confirmarEncerrarSessao: false,
      mudarCap: mudar,
      reler,
    });
    render(<SessaoLeituraGlobal />);
    const grupo = screen.getByRole("group", { name: `${unidade} 12 de 13` });
    expect(within(grupo).getByText(unidade)).toBeTruthy();
    // O selo agora carrega o relógio da sessão ("Lendo · 00:00"): o
    // verbo do tipo é a parte dele que diz o que se está fazendo.
    expect(document.querySelector(".sessao-estado-rotulo").textContent).toBe(estado);
    const aumentar = within(grupo).getByRole("button", {
      name: `Aumentar ${unidade.toLowerCase()}`,
    });
    act(() => aumentar.focus());
    fireEvent.click(aumentar);
    expect(mudar).toHaveBeenCalledExactlyOnceWith("obra", 1);
    const recomeçar = screen.getByRole("button", { name: `${verbo} Minha história` });
    expect(recomeçar).toBe(aumentar);
    expect(document.activeElement).toBe(recomeçar);
    expect(screen.queryByRole("button", { name: /^Diminuir / })).toBeNull();
    fireEvent.click(recomeçar);
    expect(reler).toHaveBeenCalledExactlyOnceWith("obra");
    expect(screen.getByRole("group", { name: `${unidade} 0 de 13` })).toBeTruthy();
    expect(useStore.getState().sessaoLeitura).toBe(sessao);
    expect(screen.getByRole("button", { name: `Aumentar ${unidade.toLowerCase()}` })).toBe(
      document.activeElement
    );
  });
});
