import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../store/useStore";
import Toast from "../Toast";

beforeEach(() => useStore.setState({ toast: null }));
afterEach(cleanup);

// ---------- dois botões possíveis, nunca o mesmo rótulo ----------
// `desfazer` sempre foi "Desfazer" — um verbo fixo para uma ideia fixa
// (voltar atrás). `acao` chegou depois para avisos que oferecem outra
// coisa, com rótulo PRÓPRIO (ver publicarComLegenda no estanteSlice) —
// por isso os dois são campos separados, e não uma reforma do que já
// existia.
describe("Toast com desfazer e com acao", () => {
  it("sem toast, não desenha nada", () => {
    const { container } = render(<Toast />);
    expect(container.firstChild).toBeNull();
  });

  it("desfazer aparece com o rótulo fixo e chama a função certa", () => {
    const desfazer = vi.fn();
    useStore.setState({ toast: { msg: "Obra excluída.", desfazer } });
    const { getByText } = render(<Toast />);
    fireEvent.click(getByText("Desfazer"));
    expect(desfazer).toHaveBeenCalledTimes(1);
  });

  it("acao aparece com o rótulo próprio e chama o onClick certo", () => {
    const onClick = vi.fn();
    useStore.setState({
      toast: { msg: "Publicado no feed.", acao: { label: "Adicionar legenda", onClick } },
    });
    const { getByText, queryByText } = render(<Toast />);
    expect(queryByText("Desfazer")).toBeNull();
    fireEvent.click(getByText("Adicionar legenda"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("um aviso simples não mostra botão nenhum", () => {
    useStore.setState({ toast: { msg: "Capa enviada!" } });
    const { container } = render(<Toast />);
    expect(container.querySelector("button")).toBeNull();
  });
});

// ---------- barra de tempo e pausa ----------
// A barra só faz sentido onde há o que desfazer; e parar o mouse em cima
// precisa parar o RELÓGIO, não só o desenho — senão a barra congelada
// mentiria e o aviso sumiria por baixo dela.
describe("Toast com prazo", () => {
  afterEach(() => {
    useStore.getState().fecharToast();
    vi.useRealTimers();
  });

  it("só o aviso com ação ganha a barra, com a duração do timer", () => {
    vi.useFakeTimers();
    useStore.getState().mostrarToast("Obra excluída.", () => {});
    const { container } = render(<Toast />);
    const el = container.querySelector(".toast");
    expect(el.classList.contains("com-prazo")).toBe(true);
    expect(el.style.getPropertyValue("--toast-ms")).toBe("5000ms");
    cleanup();
    useStore.getState().mostrarToast("Capa enviada!");
    expect(render(<Toast />).container.querySelector(".com-prazo")).toBeNull();
  });

  it("o mouse em cima pausa o aviso, e ao sair ele segue de onde parou", () => {
    vi.useFakeTimers();
    useStore.getState().mostrarToast("Obra excluída.", () => {});
    const { container } = render(<Toast />);
    const el = container.querySelector(".toast");
    vi.advanceTimersByTime(3000);
    fireEvent.mouseEnter(el);
    vi.advanceTimersByTime(60000);
    expect(useStore.getState().toast).not.toBeNull();
    fireEvent.mouseLeave(el);
    vi.advanceTimersByTime(1900);
    expect(useStore.getState().toast).not.toBeNull();
    vi.advanceTimersByTime(200);
    expect(useStore.getState().toast).toBeNull();
  });
});
