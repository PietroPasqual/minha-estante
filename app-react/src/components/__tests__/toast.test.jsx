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
