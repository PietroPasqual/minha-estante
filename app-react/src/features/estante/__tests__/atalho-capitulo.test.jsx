import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import AtalhoCapitulo from "../AtalhoCapitulo";

// ---------- o "marcar capítulo" que chega pelo endereço ----------
// A extensão do navegador e o "Onde parei" abrem `/?atualizar=…`. O
// título é um palpite: a tela pergunta, e só grava com a confirmação.
const obra = (id, name, campos = {}) => ({
  id,
  name,
  chapter: 180,
  status: "lendo",
  tags: [],
  ...campos,
});

let definirCap, abrirForm, mostrarToast, onFechar;

const montar = (atalho, obras) => {
  useStore.setState({ obras, definirCap, abrirForm, mostrarToast });
  render(<AtalhoCapitulo atalho={atalho} onFechar={onFechar} />);
};

beforeEach(() => {
  cleanup();
  definirCap = vi.fn(async () => ({}));
  abrirForm = vi.fn();
  mostrarToast = vi.fn();
  onFechar = vi.fn();
  history.replaceState(null, "", "/?secao=estante&atualizar=Vinland+Saga&cap=187");
});

describe("o atalho do capítulo", () => {
  it("achou a obra: confirma e grava o número, e o atalho sai do endereço", async () => {
    montar({ titulo: "Vinland Saga", cap: 187 }, [obra("1", "Vinland Saga")]);
    expect(definirCap).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Marcar cap. 187" }));
    await waitFor(() => expect(definirCap).toHaveBeenCalledWith("1", 187));
    expect(mostrarToast).toHaveBeenCalledWith("Vinland Saga: cap. 187 marcado.");
    expect(onFechar).toHaveBeenCalled();
    expect(location.search).toBe("?secao=estante");
  });

  it("fechar sem confirmar não grava nada", () => {
    montar({ titulo: "Vinland Saga", cap: 187 }, [obra("1", "Vinland Saga")]);
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(definirCap).not.toHaveBeenCalled();
    expect(location.search).toBe("?secao=estante");
  });

  it("mais de uma possível: a pessoa escolhe qual", async () => {
    montar({ titulo: "Vinland Saga", cap: 187 }, [
      obra("1", "Vinland Saga"),
      obra("2", "Vinland Saga (Deluxe)", { chapter: 20 }),
    ]);
    fireEvent.click(screen.getByLabelText(/Vinland Saga \(Deluxe\)/));
    fireEvent.click(screen.getByRole("button", { name: "Marcar cap. 187" }));
    await waitFor(() => expect(definirCap).toHaveBeenCalledWith("2", 187));
  });

  it("sem número no título, o botão espera o número", () => {
    montar({ titulo: "Vinland Saga", cap: null }, [obra("1", "Vinland Saga")]);
    const botao = screen.getByRole("button", { name: "Marcar" });
    expect(botao.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Capítulo"), { target: { value: "188" } });
    expect(screen.getByRole("button", { name: "Marcar cap. 188" }).disabled).toBe(false);
  });

  it("não está na estante: oferece adicionar com o nome já escrito", () => {
    montar({ titulo: "Frieren", cap: 61 }, [obra("1", "Vinland Saga")]);
    expect(screen.getByText("Não achei na sua estante")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar à estante" }));
    expect(abrirForm).toHaveBeenCalledWith({ name: "Frieren" });
  });

  it("finalizada: explica a trava, e não promete gravar", () => {
    montar({ titulo: "Vinland Saga", cap: 187 }, [
      obra("1", "Vinland Saga", { status: "finalizado" }),
    ]);
    expect(screen.getByText(/está finalizada/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Marcar cap. 187" }).disabled).toBe(true);
  });
});
