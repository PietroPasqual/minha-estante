import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import RoletaModal from "../RoletaModal";

// ---------- o sorteio termina em ação, não em navegação ----------
// O botão principal era "Ver na estante": trocava para a aba Fila e
// fechava, e com quarenta obras na Fila a pessoa ainda tinha de achar a
// sorteada no olho. Uma obra só na Fila revela na hora, sem a animação —
// é o que deixa estes testes sem relógio falso.

const sorteada = {
  id: "s1",
  name: "Frieren",
  status: "comecar",
  tipo: "manga",
  chapter: 0,
  last_chapter: null,
  link: "",
  arquivada_em: null,
};

const montar = (p = {}) =>
  useStore.setState({
    obras: [p.obra || sorteada],
    fecharRoleta: vi.fn(),
    setAba: vi.fn(),
    mudarStatus: vi.fn(),
    iniciarSessaoLeitura: vi.fn(),
  });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("as ações da obra sorteada", () => {
  it("“Começar agora” põe a obra em Lendo e abre a estante nessa aba", () => {
    montar();
    render(<RoletaModal />);
    fireEvent.click(screen.getByRole("button", { name: "Começar agora" }));
    const s = useStore.getState();
    expect(s.mudarStatus).toHaveBeenCalledWith("s1", "lendo");
    expect(s.setAba).toHaveBeenCalledWith("lendo");
    expect(s.fecharRoleta).toHaveBeenCalled();
  });

  it("“Modo Foco” começa a obra e já abre a sessão dela", () => {
    montar();
    render(<RoletaModal />);
    fireEvent.click(screen.getByRole("button", { name: "Modo Foco" }));
    const s = useStore.getState();
    expect(s.mudarStatus).toHaveBeenCalledWith("s1", "lendo");
    expect(s.iniciarSessaoLeitura).toHaveBeenCalledWith(expect.objectContaining({ id: "s1" }));
  });

  it("o “Ver na estante”, que só navegava, saiu", () => {
    montar();
    render(<RoletaModal />);
    expect(screen.queryByRole("button", { name: "Ver na estante" })).toBeNull();
  });

  it("o link de leitura aparece quando a obra tem um", () => {
    montar({ obra: { ...sorteada, link: "https://exemplo.test/frieren" } });
    render(<RoletaModal />);
    expect(screen.getByRole("link", { name: /Ler ↗/ }).getAttribute("href")).toBe(
      "https://exemplo.test/frieren"
    );
  });

  it("e não aparece quando não tem", () => {
    montar();
    render(<RoletaModal />);
    expect(screen.queryByRole("link", { name: /Ler ↗/ })).toBeNull();
  });
});
