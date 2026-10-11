import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Card, { CardConteudo } from "../Card";
import { useStore } from "../../store/useStore";

const obra = {
  id: "exemplo",
  name: "Berserk",
  tipo: "manga",
  chapter: 12,
  last_chapter: 364,
  status: "lendo",
  tags: [],
  favorite: false,
};
const acoes = () => ({
  mudarCap: vi.fn(),
  toggleFavorito: vi.fn(),
  mudarStatus: vi.fn(),
  abrirForm: vi.fn(),
  pedirExclusao: vi.fn(),
  definirCap: vi.fn(),
  reler: vi.fn(),
  recomendar: vi.fn(),
  abrirHistorico: vi.fn(),
  alternarArquivo: vi.fn(),
  iniciarSessaoLeitura: vi.fn(),
  alternarSelecao: vi.fn(),
  registrarCapaQuebrada: vi.fn(),
  confirmarCapaFuncionando: vi.fn(),
  alternarTag: vi.fn(),
});
const montar = () => {
  const callbacks = acoes();
  render(<CardConteudo obra={obra} acoes={callbacks} />);
  return callbacks;
};
const abridor = () => screen.getByRole("button", { name: "Mais ações para Berserk" });
const menu = () => screen.getByRole("menu", { name: "Ações para Berserk" });
afterEach(cleanup);

describe("menu do cartão", () => {
  it("anuncia as ações da obra e leva o foco ao primeiro item ao abrir", () => {
    montar();
    expect(abridor().getAttribute("aria-haspopup")).toBe("menu");
    expect(abridor().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(abridor());
    expect(abridor().getAttribute("aria-controls")).toBe(menu().id);
    expect(within(menu()).getAllByRole("menuitem")).toHaveLength(6);
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Modo Foco" }));
  });

  it("abre pelas setas nos extremos sem executar a ação", () => {
    const callbacks = montar();
    abridor().focus();
    fireEvent.keyDown(abridor(), { key: "ArrowUp" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Excluir Berserk" }));
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    fireEvent.keyDown(abridor(), { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Modo Foco" }));
    expect(callbacks.iniciarSessaoLeitura).not.toHaveBeenCalled();
    expect(callbacks.alternarArquivo).not.toHaveBeenCalled();
  });

  it("navega pelas setas, Home e End com retorno nos extremos", () => {
    montar();
    fireEvent.click(abridor());
    for (const [tecla, item] of [
      ["ArrowDown", "Histórico"],
      ["ArrowRight", "Recomendar"],
      ["End", "Excluir Berserk"],
      ["ArrowDown", "Modo Foco"],
      ["ArrowUp", "Excluir Berserk"],
      ["ArrowLeft", "Editar Berserk"],
      ["Home", "Modo Foco"],
    ]) {
      expect(fireEvent.keyDown(document.activeElement, { key: tecla })).toBe(false);
      expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: item }));
    }
  });

  it("Escape fecha e devolve o foco ao abridor sem propagar à janela", () => {
    montar();
    fireEvent.click(abridor());
    const fora = vi.fn();
    window.addEventListener("keydown", fora);
    try {
      expect(fireEvent.keyDown(document.activeElement, { key: "Escape" })).toBe(false);
      expect(screen.queryByRole("menu")).toBeNull();
      expect(document.activeElement).toBe(abridor());
      expect(fora).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("keydown", fora);
    }
  });

  it.each([false, true])("Tab fecha sem bloquear a navegação (Shift: %s)", (shiftKey) => {
    montar();
    fireEvent.click(abridor());
    expect(fireEvent.keyDown(document.activeElement, { key: "Tab", shiftKey })).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(abridor());
  });

  it("fecha ao tocar fora ou focar outro controle e preserva o foco externo", () => {
    montar();
    fireEvent.click(abridor());
    expect(fireEvent.click(document.body)).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(abridor());
    const avancar = screen.getByRole("button", { name: "Aumentar capítulo" });
    act(() => avancar.focus());
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(avancar);
  });

  it("abrir outro cartão fecha o anterior e mantém os controles separados", () => {
    render(
      <>
        <CardConteudo obra={obra} acoes={acoes()} />
        <CardConteudo obra={{ ...obra, id: "outra", name: "Arcane" }} acoes={acoes()} />
      </>
    );
    fireEvent.click(abridor());
    const primeiroId = menu().id;
    const outro = screen.getByRole("button", { name: "Mais ações para Arcane" });
    fireEvent.click(outro);
    const outroMenu = screen.getByRole("menu", { name: "Ações para Arcane" });
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    expect(outroMenu.id).not.toBe(primeiroId);
    expect(outro.getAttribute("aria-controls")).toBe(outroMenu.id);
    expect(abridor().getAttribute("aria-expanded")).toBe("false");
    expect(outroMenu.contains(document.activeElement)).toBe(true);
  });

  it.each(["mouse", "toque"])(
    "preserva a posição do outro controle até completar o %s",
    (entrada) => {
      const callbacks = montar();
      fireEvent.click(abridor());
      const avancar = screen.getByRole("button", { name: "Aumentar capítulo" });
      fireEvent.pointerDown(avancar);
      // No toque, o foco chega com o mousedown sintetizado após pointerup.
      if (entrada === "toque") fireEvent.pointerUp(avancar);
      act(() => avancar.focus());
      expect(menu()).toBeTruthy();
      if (entrada === "mouse") fireEvent.pointerUp(avancar);
      fireEvent.click(avancar);
      expect(callbacks.mudarCap).toHaveBeenCalledExactlyOnceWith(obra.id, 1);
      expect(screen.queryByRole("menu")).toBeNull();
      expect(document.activeElement).toBe(avancar);
    }
  );

  it.each([
    ["Modo Foco", "iniciarSessaoLeitura", obra],
    ["Histórico", "abrirHistorico", obra],
    ["Recomendar", "recomendar", obra],
    ["Arquivar", "alternarArquivo", obra.id],
    ["Editar Berserk", "abrirForm", obra],
  ])("%s devolve o foco antes de executar a ação", (nome, acao, valor) => {
    const callbacks = acoes();
    let focoNaAcao;
    callbacks[acao].mockImplementation(() => {
      focoNaAcao = document.activeElement;
    });
    render(<CardConteudo obra={obra} acoes={callbacks} />);
    fireEvent.click(abridor());
    fireEvent.click(screen.getByRole("menuitem", { name: nome }));
    expect(callbacks[acao]).toHaveBeenCalledExactlyOnceWith(valor);
    expect(focoNaAcao).toBe(abridor());
    expect(screen.queryByRole("menu")).toBeNull();
    expect(abridor().getAttribute("aria-expanded")).toBe("false");
  });

  it("mantém a confirmação de exclusão no menu sem perder o foco", () => {
    const callbacks = acoes();
    const { rerender } = render(<CardConteudo obra={obra} acoes={callbacks} />);
    fireEvent.click(abridor());
    const excluir = screen.getByRole("menuitem", { name: "Excluir Berserk" });
    excluir.focus();
    fireEvent.click(excluir);
    expect(callbacks.pedirExclusao).toHaveBeenCalledExactlyOnceWith(obra.id);
    rerender(<CardConteudo obra={obra} acoes={callbacks} confirmando />);
    expect(document.activeElement).toBe(
      screen.getByRole("menuitem", { name: "Confirmar exclusão de Berserk" })
    );
    expect(menu()).toBeTruthy();
    fireEvent.click(document.activeElement);
    expect(callbacks.pedirExclusao).toHaveBeenCalledTimes(2);
  });

  it("arquivar pela estante entrega o foco à aba que permanece na tela", () => {
    const anterior = useStore.getState();
    const alternarArquivo = vi.fn();
    useStore.setState({ alternarArquivo, aba: "lendo", selecionadas: [] });
    try {
      render(
        <>
          <button id="aba-lendo">Lendo</button>
          <Card obra={obra} />
        </>
      );
      fireEvent.click(abridor());
      fireEvent.click(screen.getByRole("menuitem", { name: "Arquivar" }));
      expect(alternarArquivo).toHaveBeenCalledExactlyOnceWith(obra.id);
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Lendo" }));
    } finally {
      act(() => useStore.setState(anterior, true));
    }
  });

  it("remove os ouvintes ao desmontar sem interferir nos outros controles", () => {
    const { unmount } = render(<CardConteudo obra={obra} acoes={acoes()} />);
    fireEvent.click(abridor());
    unmount();
    expect(fireEvent.pointerDown(document.body)).toBe(true);
    expect(fireEvent.keyDown(document.body, { key: "ArrowDown" })).toBe(true);
  });
});
