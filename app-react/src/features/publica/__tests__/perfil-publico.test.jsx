import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/publicaService", async (original) => ({
  ...(await original()),
  perfilPorNick: vi.fn(),
  estantePorNick: vi.fn(),
}));

import {
  perfilPorNick,
  estantePorNick,
  PerfilPublicoIndisponivel,
} from "../../../services/publicaService";
import PerfilPublico from "../PerfilPublico";

// ---------- estanty.com.br/<nick>, sem conta ----------
// O visitante vê o perfil como um amigo veria a vitrine, e só o que a
// pessoa marcou "Qualquer pessoa". As regras de QUEM aparece moram no
// banco (supabase/perfil-sem-login.sql, provadas no provas-seguranca.sql);
// aqui se prova que a tela obedece ao que o banco respondeu.

const perfil = (extra = {}) => ({
  nick: "pietro",
  nome: "Pietro",
  avatarUrl: null,
  bio: "Lendo tudo de Urasawa.",
  titulo: null,
  cor: null,
  moldura: null,
  molduraCor: null,
  insignias: [],
  mostrarNivel: true,
  statusEmoji: null,
  statusTexto: null,
  estanteAberta: true,
  destaques: [],
  totais: { capitulos: 0, episodios: 0, paginas: 0, minutos: 0 },
  ...extra,
});

const obra = (id, name, extra = {}) => ({
  id,
  name,
  chapter: 12,
  last_chapter: null,
  status: "lendo",
  tipo: "manga",
  cover_url: null,
  favorite: false,
  rating: null,
  tags: [],
  updated_at: "2026-12-01T10:00:00Z",
  ...extra,
});

let aoEntrar;
let aoIndisponivel;
const montar = (nick = "pietro") =>
  render(<PerfilPublico nick={nick} aoEntrar={aoEntrar} aoIndisponivel={aoIndisponivel} />);

beforeEach(() => {
  aoEntrar = vi.fn();
  aoIndisponivel = vi.fn();
  perfilPorNick.mockReset();
  estantePorNick.mockReset().mockResolvedValue([]);
  document.title = "Estanty";
});
afterEach(cleanup);

describe("perfil e estante em “Qualquer pessoa”", () => {
  it("mostra quem é, a bio e a estante", async () => {
    perfilPorNick.mockResolvedValue(perfil());
    estantePorNick.mockResolvedValue([obra("o1", "Monster"), obra("o2", "20th Century Boys")]);
    montar();

    expect(await screen.findByText("Monster")).toBeTruthy();
    expect(screen.getByText("20th Century Boys")).toBeTruthy();
    expect(screen.getAllByText("Pietro").length).toBeGreaterThan(0);
    expect(screen.getByText("Lendo tudo de Urasawa.")).toBeTruthy();
    expect(perfilPorNick).toHaveBeenCalledWith("pietro");
    expect(estantePorNick).toHaveBeenCalledWith("pietro");
  });

  it("estante vazia diz que está vazia, e não “não encontrado”", async () => {
    perfilPorNick.mockResolvedValue(perfil());
    montar();
    expect(await screen.findByText("A estante ainda está vazia.")).toBeTruthy();
  });
});

describe("estante em “Amigos” ou “Só eu”", () => {
  it("mostra o perfil, diz que a estante é fechada e nem a pede", async () => {
    perfilPorNick.mockResolvedValue(perfil({ estanteAberta: false, totais: null }));
    montar();

    expect(await screen.findByText(/não é aberta a todos/)).toBeTruthy();
    expect(screen.getByText("Lendo tudo de Urasawa.")).toBeTruthy();
    expect(estantePorNick).not.toHaveBeenCalled();
  });
});

describe("perfil fechado ou inexistente", () => {
  // O banco responde igual nos dois casos, de propósito: fechar o perfil
  // não pode ser distinguível de não ter conta.
  it("uma tela só, com o caminho para entrar", async () => {
    perfilPorNick.mockResolvedValue(null);
    montar("ninguem_aqui");

    expect(await screen.findByText("Perfil não encontrado")).toBeTruthy();
    expect(screen.getByText(/O @ninguem_aqui não existe/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Entrar para ver" }));
    expect(aoEntrar).toHaveBeenCalledWith("login");
  });
});

describe("os convites", () => {
  it("“Criar minha conta” leva ao cadastro; “Já tenho conta”, ao login", async () => {
    perfilPorNick.mockResolvedValue(perfil({ estanteAberta: false, totais: null }));
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Criar minha conta" }));
    expect(aoEntrar).toHaveBeenLastCalledWith("cadastro");
    fireEvent.click(screen.getByRole("button", { name: "Já tenho conta" }));
    expect(aoEntrar).toHaveBeenLastCalledWith("login");
  });
});

describe("quando dá errado", () => {
  // Sem o SQL rodado, a tela volta a ser a de antes (a porta de entrada
  // com o aviso do @) — e não um "Perfil não encontrado" mentiroso.
  it("banco sem a função: devolve a vez à porta de entrada", async () => {
    perfilPorNick.mockRejectedValue(new PerfilPublicoIndisponivel());
    montar();
    await waitFor(() => expect(aoIndisponivel).toHaveBeenCalled());
    expect(screen.queryByText("Perfil não encontrado")).toBeNull();
  });

  it("falha de rede não diz que a pessoa não existe, e deixa tentar de novo", async () => {
    perfilPorNick.mockRejectedValueOnce(new Error("rede")).mockResolvedValue(perfil());
    montar();

    expect(await screen.findByText("Não consegui abrir o perfil")).toBeTruthy();
    expect(screen.queryByText("Perfil não encontrado")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Lendo tudo de Urasawa.")).toBeTruthy();
    expect(perfilPorNick).toHaveBeenCalledTimes(2);
  });
});

describe("o buscador", () => {
  it("a página leva noindex e o nome no título, e devolve os dois ao sair", async () => {
    perfilPorNick.mockResolvedValue(perfil());
    const { unmount } = montar();
    await screen.findByText("Lendo tudo de Urasawa.");

    const meta = document.head.querySelector('meta[name="robots"]');
    expect(meta?.getAttribute("content")).toBe("noindex, nofollow");
    expect(document.title).toBe("Pietro (@pietro) · Estanty");

    unmount();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.title).toBe("Estanty");
  });
});
