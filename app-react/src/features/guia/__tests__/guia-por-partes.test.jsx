import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import GuiaModal from "../GuiaModal";
import { GUIA, PARTES_DO_GUIA, DICAS } from "../../../lib/guia";
import { ACOES_DO_GUIA, acaoDoVerbete } from "../../../lib/acoesDoGuia";
import { useStore } from "../../../store/useStore";

afterEach(cleanup);

// ---------- todo verbete mora numa parte que existe ----------
// Um verbete sem `parte` (ou com um id errado) não aparece em aba
// nenhuma: some do Guia sem erro nenhum na tela.
describe("as partes do Guia", () => {
  const ids = new Set(PARTES_DO_GUIA.map((p) => p.id));

  it("nenhum verbete fica fora das abas", () => {
    const fora = GUIA.filter((g) => !ids.has(g.parte)).map((g) => g.nome);
    expect(fora).toEqual([]);
  });

  it("nenhuma parte fica vazia", () => {
    for (const p of PARTES_DO_GUIA) {
      expect(
        GUIA.some((g) => g.parte === p.id),
        `${p.rotulo} vazia`
      ).toBe(true);
    }
  });

  // O Segmentado é feito para até quatro opções; um quinto rótulo já
  // não cabe a 360px.
  it("são no máximo quatro", () => {
    expect(PARTES_DO_GUIA.length).toBeLessThanOrEqual(4);
  });

  it("nenhum verbete repete o nome de outro", () => {
    const nomes = GUIA.map((g) => g.nome);
    expect(new Set(nomes).size).toBe(nomes.length);
  });
});

// ---------- o nome na tela é "For you" ----------
// O rótulo mudou de "Em alta" para "For you"; uma dica que manda
// procurar o nome velho manda procurar o que não existe.
describe("nada manda procurar um nome que saiu da tela", () => {
  it("nenhuma dica fala em Em alta", () => {
    expect(DICAS.filter((d) => /em alta/i.test(d))).toEqual([]);
  });
});

describe("as ações dos verbetes", () => {
  it("toda ação aponta para um verbete que existe", () => {
    const nomes = new Set(GUIA.map((g) => g.nome));
    expect(Object.keys(ACOES_DO_GUIA).filter((n) => !nomes.has(n))).toEqual([]);
  });

  it("Sortear só aparece com algo na Fila", () => {
    expect(acaoDoVerbete("Sortear", { obras: [] })).toBe(null);
    expect(acaoDoVerbete("Sortear", { obras: [{ status: "comecar" }] })).toBeTruthy();
  });

  it("a privacidade abre o Perfil já no painel", () => {
    const setSecao = vi.fn();
    const abrirConfigEm = vi.fn();
    ACOES_DO_GUIA["Quem vê sua estante"].fazer({ setSecao, abrirConfigEm });
    expect(setSecao).toHaveBeenCalledWith("perfil");
    expect(abrirConfigEm).toHaveBeenCalledWith("privacidade");
  });
});

describe("o modal mostra uma parte por vez", () => {
  const nomesNaTela = () =>
    [...document.querySelectorAll(".guia-grid .nm")].map((n) => n.textContent);

  it("abre na primeira parte e troca pela aba", () => {
    render(<GuiaModal />);
    const daParte = (id) => GUIA.filter((g) => g.parte === id).map((g) => g.nome);
    expect(nomesNaTela()).toEqual(daParte(PARTES_DO_GUIA[0].id));

    fireEvent.click(screen.getByRole("tab", { name: "Conta" }));
    expect(nomesNaTela()).toEqual(daParte("conta"));
  });

  // O aviso de afiliado continua no Guia, inteiro — só mudou de aba.
  it("o Comprar continua com a frase literal do associado", () => {
    render(<GuiaModal />);
    fireEvent.click(screen.getByRole("tab", { name: "Conta" }));
    expect(
      screen.getByText(/Como associado da Amazon, eu ganho com compras qualificadas/)
    ).toBeTruthy();
  });

  it("o botão fecha o Guia e leva até lá", () => {
    const fecharGuia = vi.fn();
    const abrirPastas = vi.fn();
    useStore.setState({ fecharGuia, abrirPastas });
    render(<GuiaModal />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir Pastas" }));
    expect(fecharGuia).toHaveBeenCalled();
    expect(abrirPastas).toHaveBeenCalled();
  });
});
