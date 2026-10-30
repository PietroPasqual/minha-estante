import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  salvarAparencia: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
}));

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";
import PainelAparencia from "../config/PainelAparencia";
import { resumoDaCategoria } from "../config/categorias";
import { preferenciaTema } from "../../../lib/helpers";

const montar = (perfil = {}, extra = {}) => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "", ...perfil },
    obras: [],
    leituras: [],
    capasQuebradas: {},
    toast: null,
    saindo: false,
    painelConfig: null,
    ...extra,
  });
};

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(cleanup);

// ---------- o índice diz como está, sem abrir o painel ----------
describe("o resumo de cada categoria", () => {
  it("Privacidade resume perfil, estante e link", () => {
    const r = resumoDaCategoria("privacidade", {
      perfil: { visibilidade: "amigos", estante_visivel: "privado", share_enabled: false },
    });
    expect(r.texto).toBe("Perfil: Amigos · Estante: Só eu · Link público: Desativado");
  });

  it("Aparência resume tema e cor", () => {
    const r = resumoDaCategoria("aparencia", {
      perfil: { cor_destaque: "carmim" },
      tema: "dark",
      insignias: 3,
    });
    expect(r.texto).toBe("Tema escuro · Cor: Carmim · 3 insígnias");
  });

  it("Seus dados só fala quando falta capa, e como alerta", () => {
    expect(resumoDaCategoria("dados", { capasFaltando: 0 })).toBeNull();
    expect(resumoDaCategoria("dados", { capasFaltando: 12 })).toEqual({
      texto: "12 capas faltando",
      alerta: true,
    });
  });

  it("aparece na linha, junto da descrição", () => {
    montar({ visibilidade: "publico", estante_visivel: "amigos" });
    render(<ConfiguracoesTab />);
    const lista = within(screen.getByRole("list", { name: "Categorias" }));
    const linha = lista.getByRole("button", { name: "Privacidade" });
    const desc = document.getElementById(linha.getAttribute("aria-describedby"));
    expect(desc.textContent).toMatch(/quem vê seu perfil/i);
    expect(desc.textContent).toMatch(/Perfil: Qualquer pessoa · Estante: Amigos/);
  });
});

// ---------- o tema tem três escolhas ----------
describe("o tema", () => {
  it("'Do aparelho' tira a escolha gravada e o data-theme", () => {
    montar();
    render(<PainelAparencia />);
    fireEvent.click(screen.getByRole("button", { name: /Escuro/ }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(preferenciaTema()).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: /Do aparelho/ }));
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(preferenciaTema()).toBe("sistema");
    expect(screen.getByRole("button", { name: /Do aparelho/ }).getAttribute("aria-pressed")).toBe(
      "true"
    );
  });
});

// ---------- a busca mostra onde pousou ----------
describe("vindo da busca", () => {
  it("o campo encontrado ganha o destaque, que sai sozinho", () => {
    vi.useFakeTimers();
    try {
      montar();
      render(<ConfiguracoesTab />);
      fireEvent.change(screen.getByLabelText("Buscar configuração"), {
        target: { value: "nível" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Seu nível de leitor" }));
      const campo = document.getElementById("g-nivel").closest(".field");
      expect(campo.classList.contains("campo-destacado")).toBe(true);
      act(() => vi.advanceTimersByTime(1600));
      expect(campo.classList.contains("campo-destacado")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
