import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/avatarService", () => ({
  enviarAvatar: vi.fn(async () => ({ url: "https://x/nova.jpg", caminho: "u1/nova.jpg" })),
  limparAvatarsAntigos: vi.fn(async () => {}),
  descartarAvatar: vi.fn(async () => {}),
}));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => ({ user_id: id, ...c })),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import * as perfilService from "../../../services/perfilService";
import { useStore } from "../../../store/useStore";
import HeroCard from "../HeroCard";
import ConfiguracoesTab from "../ConfiguracoesTab";

// ---------- a foto se troca por duas portas ----------
// Pedido do dono: no Perfil, a própria foto é o botão, SEM o lápis (ele
// ficava por cima da moldura); em Configurações → Sua conta, a foto SEM
// moldura e COM o lápis. O caminho da troca é um só (useTrocarFoto), e
// este arquivo guarda as duas portas e o caminho pela segunda.

const estado = () =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: {
      user_id: "u1",
      username: "pietro",
      bio: "",
      avatar_url: "https://x/antiga.jpg",
      // uma moldura escolhida e liberada — ver `livre` abaixo
      moldura: "anel",
      moldura_cor: "preto",
    },
    obras: [],
    leituras: [],
    toast: null,
    painelConfig: null,
  });

const abrirSuaConta = () => {
  render(<ConfiguracoesTab />);
  fireEvent.click(screen.getByRole("button", { name: "Sua conta" }));
};

beforeEach(() => {
  vi.clearAllMocks();
  estado();
  globalThis.URL.createObjectURL = vi.fn(() => "blob:foto");
  globalThis.URL.revokeObjectURL = vi.fn();
  globalThis.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: vi.fn() });
  globalThis.HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new Blob(["x"], { type: "image/jpeg" }));
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("no Perfil, a foto é o botão", () => {
  it("sem o lápis por cima", () => {
    const { container } = render(<HeroCard amigosCount={0} obrasCount={0} />);
    expect(container.querySelector(".perfil-avatar-editar")).toBeNull();
  });

  it("tocar na foto abre a escolha do arquivo", () => {
    render(<HeroCard amigosCount={0} obrasCount={0} />);
    const clique = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Trocar foto de perfil" }));
    expect(clique).toHaveBeenCalledTimes(1);
  });
});

describe("em Sua conta, a foto crua com o lápis", () => {
  it("tem o lápis e não tem moldura, mesmo com uma escolhida", () => {
    abrirSuaConta();
    const botao = screen.getByRole("button", { name: "Trocar foto de perfil" });
    expect(botao.querySelector(".perfil-avatar-editar svg")).toBeTruthy();
    expect(botao.className).not.toMatch(/com-moldura/);
    expect(botao.querySelector(".moldura-arte")).toBeNull();
  });

  it("tocar na foto abre a escolha do arquivo", () => {
    abrirSuaConta();
    const clique = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    fireEvent.click(screen.getByRole("button", { name: "Trocar foto de perfil" }));
    expect(clique).toHaveBeenCalledTimes(1);
  });

  // O caminho inteiro, pela porta nova: escolher, cortar, e a foto nova
  // gravada no perfil — o mesmo do Perfil, que o troca-de-foto.test cobre
  // nos casos de falha.
  it("trocar por aqui grava a foto nova no perfil", async () => {
    abrirSuaConta();
    const input = document.querySelector('.conta-foto input[type="file"]');
    expect(input, "o campo de arquivo fica junto da foto").toBeTruthy();
    const file = new File(["x"], "foto.jpg", { type: "image/jpeg" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    fireEvent.change(input);

    const img = await waitFor(() => {
      const el = document.querySelector(".crop-area img");
      if (!el) throw new Error("o modal de corte não abriu");
      return el;
    });
    Object.defineProperty(img, "naturalWidth", { value: 800, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: 600, configurable: true });
    fireEvent.load(img);
    fireEvent.click(await screen.findByRole("button", { name: /usar esta foto/i }));

    await waitFor(() =>
      expect(perfilService.salvarPerfil).toHaveBeenCalledWith("u1", {
        avatar_url: "https://x/nova.jpg",
      })
    );
    await waitFor(() => expect(useStore.getState().perfil.avatar_url).toBe("https://x/nova.jpg"));
  });
});
