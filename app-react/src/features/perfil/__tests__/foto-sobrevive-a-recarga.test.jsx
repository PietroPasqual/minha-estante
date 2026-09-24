import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

// ---------- a aba que o Android derrubou logo depois do envio ----------
// Em 24/09/2026 a troca de foto no celular do dono subia o arquivo e,
// logo em seguida, o Chrome recarregava a página: o perfil nunca recebia
// a URL, três vezes seguidas. A anotação (lib/avatarPendente.js) é o
// que sobrevive à queda — este arquivo prova que ela nasce ANTES do
// envio, fica enquanto o perfil não responde, e some quando responde.

const NOVA = { url: "https://x/u1/nova.jpg", caminho: "u1/nova.jpg" };

vi.mock("../../../services/avatarService", () => ({
  enviarAvatar: vi.fn(async (_f, _id, opcoes) => {
    opcoes?.antesDeEnviar?.(NOVA);
    return NOVA;
  }),
  limparAvatarsAntigos: vi.fn(async () => {}),
  descartarAvatar: vi.fn(async () => {}),
}));
vi.mock("../../../services/perfilService", () => ({
  salvarPerfil: vi.fn(async (id, c) => ({ user_id: id, ...c })),
  buscarPerfil: vi.fn(async () => ({})),
}));

import * as avatarService from "../../../services/avatarService";
import * as perfilService from "../../../services/perfilService";
import { lerAvatarPendente } from "../../../lib/avatarPendente";
import { useStore } from "../../../store/useStore";
import HeroCard from "../HeroCard";

const montar = () => {
  useStore.setState({
    user: { id: "u1", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", avatar_url: null },
    toast: null,
  });
  return render(<HeroCard amigosCount={0} obrasCount={0} />);
};

const trocarFoto = async () => {
  const input = document.querySelector('input[type="file"]');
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
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  globalThis.URL.createObjectURL = vi.fn(() => "blob:foto");
  globalThis.URL.revokeObjectURL = vi.fn();
  globalThis.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: vi.fn() });
  globalThis.HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new Blob(["x"], { type: "image/jpeg" }));
  };
  perfilService.salvarPerfil.mockImplementation(async (id, c) => ({ user_id: id, ...c }));
});
afterEach(cleanup);

describe("a troca de foto deixa rastro enquanto o perfil não responde", () => {
  it("a página 'cai' depois do envio (o perfil nunca responde): a anotação fica", async () => {
    perfilService.salvarPerfil.mockImplementation(() => new Promise(() => {}));
    montar();
    await trocarFoto();
    await waitFor(() => expect(perfilService.salvarPerfil).toHaveBeenCalled());
    expect(lerAvatarPendente("u1")).toEqual({ url: NOVA.url, caminho: NOVA.caminho });
  });

  it("o perfil aceitou: a anotação some", async () => {
    montar();
    await trocarFoto();
    await waitFor(() => expect(useStore.getState().perfil?.avatar_url).toBe(NOVA.url));
    expect(lerAvatarPendente("u1")).toBeNull();
  });

  it("o perfil recusou: a anotação some e o arquivo é descartado", async () => {
    perfilService.salvarPerfil.mockRejectedValue(new Error("recusado"));
    montar();
    await trocarFoto();
    await waitFor(() => expect(avatarService.descartarAvatar).toHaveBeenCalledWith(NOVA.caminho));
    expect(lerAvatarPendente("u1")).toBeNull();
  });

  it("o envio falhou: a anotação some — a pessoa está vendo o erro", async () => {
    avatarService.enviarAvatar.mockImplementationOnce(async (_f, _id, opcoes) => {
      opcoes?.antesDeEnviar?.(NOVA);
      throw new Error("Não foi possível enviar a imagem.");
    });
    montar();
    await trocarFoto();
    await waitFor(() =>
      expect(String(useStore.getState().toast?.msg)).toMatch(/não foi possível/i)
    );
    expect(lerAvatarPendente("u1")).toBeNull();
  });
});
