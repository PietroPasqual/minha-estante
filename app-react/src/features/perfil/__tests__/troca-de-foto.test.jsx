import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/avatarService", () => ({
  enviarAvatar: vi.fn(async () => ({ url: "https://x/nova.jpg", caminho: "u1/nova.jpg" })),
  limparAvatarsAntigos: vi.fn(async () => {}),
  descartarAvatar: vi.fn(async () => {}),
}));
vi.mock("../../../services/perfilService", () => ({
  salvarPerfil: vi.fn(async (id, c) => ({ user_id: id, ...c })),
  buscarPerfil: vi.fn(async () => ({})),
}));

import * as avatarService from "../../../services/avatarService";
import * as perfilService from "../../../services/perfilService";
import { useStore } from "../../../store/useStore";
import HeroCard from "../HeroCard";

// ---------- trocar a foto de perfil apagava a anterior cedo demais ----------
// São dois sistemas — o arquivo, no Storage, e a URL, na tabela `perfis`
// — e a ordem antiga era: envia a nova, APAGA todas as anteriores, e só
// então grava a URL no perfil. Quando a gravação falhava (rede, RLS, aba
// fechada), o perfil ficava apontando para um arquivo que tinha acabado
// de ser apagado: a foto sumia da tela de todo mundo, sem volta.

const ANTIGA = "https://x/antiga.jpg";

const montar = () => {
  useStore.setState({
    user: { id: "u1", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", avatar_url: ANTIGA },
    toast: null,
  });
  return render(<HeroCard amigosCount={0} obrasCount={0} />);
};

// O corte já aconteceu: o `HeroCard` recebe o arquivo pronto pelo
// `onSave` do modal. Aqui entramos pelo input, e o modal é dispensado
// chamando o serviço direto — é o trecho depois do corte que importa.
const trocarFoto = async () => {
  const input = document.querySelector('input[type="file"]');
  const file = new File(["x"], "foto.jpg", { type: "image/jpeg" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  fireEvent.change(input);

  // jsdom não busca imagem nenhuma, então o `onLoad` do modal nunca
  // dispara sozinho e o botão fica desabilitado. Damos as dimensões e o
  // evento na mão: o que se testa aqui é o que vem DEPOIS do corte.
  const img = await waitFor(() => {
    const el = document.querySelector(".crop-area img");
    if (!el) throw new Error("o modal de corte não abriu");
    return el;
  });
  Object.defineProperty(img, "naturalWidth", { value: 800, configurable: true });
  Object.defineProperty(img, "naturalHeight", { value: 600, configurable: true });
  fireEvent.load(img);

  const usar = await screen.findByRole("button", { name: /usar esta foto/i });
  fireEvent.click(usar);
};

beforeEach(() => {
  vi.clearAllMocks();
  avatarService.enviarAvatar.mockResolvedValue({
    url: "https://x/nova.jpg",
    caminho: "u1/nova.jpg",
  });
  perfilService.salvarPerfil.mockImplementation(async (id, c) => ({ user_id: id, ...c }));
  globalThis.URL.createObjectURL = vi.fn(() => "blob:foto");
  globalThis.URL.revokeObjectURL = vi.fn();
  globalThis.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: vi.fn() });
  globalThis.HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new Blob(["x"], { type: "image/jpeg" }));
  };
});

afterEach(cleanup);

describe("o perfil recusa a foto nova", () => {
  beforeEach(() => {
    perfilService.salvarPerfil.mockRejectedValue(new Error("permission denied"));
  });

  it("a foto ANTERIOR não é apagada", async () => {
    montar();
    await trocarFoto();
    await waitFor(() => expect(perfilService.salvarPerfil).toHaveBeenCalled());
    expect(
      avatarService.limparAvatarsAntigos,
      "apagou a foto anterior mesmo com o perfil recusando a nova"
    ).not.toHaveBeenCalled();
  });

  it("a foto que acabou de subir é descartada", async () => {
    montar();
    await trocarFoto();
    await waitFor(() => expect(avatarService.descartarAvatar).toHaveBeenCalledWith("u1/nova.jpg"));
  });

  it("o perfil continua com a foto de antes", async () => {
    montar();
    await trocarFoto();
    await waitFor(() => expect(avatarService.descartarAvatar).toHaveBeenCalled());
    expect(useStore.getState().perfil.avatar_url).toBe(ANTIGA);
  });

  it("e a pessoa é avisada", async () => {
    montar();
    await trocarFoto();
    await waitFor(() => {
      const t = useStore.getState().toast;
      expect(String(t?.msg || t || "")).toMatch(/permission denied|não foi possível/i);
    });
  });
});

describe("o perfil aceita a foto nova", () => {
  it("a faxina só roda DEPOIS de o perfil confirmar", async () => {
    const ordem = [];
    perfilService.salvarPerfil.mockImplementation(async (id, c) => {
      ordem.push("perfil");
      return { user_id: id, ...c };
    });
    avatarService.limparAvatarsAntigos.mockImplementation(async () => {
      ordem.push("faxina");
    });

    montar();
    await trocarFoto();
    await waitFor(() => expect(avatarService.limparAvatarsAntigos).toHaveBeenCalled());
    expect(ordem, "a faxina veio antes de o perfil confirmar").toEqual(["perfil", "faxina"]);
  });

  it("a faxina recebe o caminho da foto que ficou", async () => {
    montar();
    await trocarFoto();
    await waitFor(() =>
      expect(avatarService.limparAvatarsAntigos).toHaveBeenCalledWith("u1", "u1/nova.jpg")
    );
  });

  it("o perfil passa a apontar para a nova", async () => {
    montar();
    await trocarFoto();
    await waitFor(() => expect(useStore.getState().perfil.avatar_url).toBe("https://x/nova.jpg"));
  });

  // A faxina é oportunista: já não há nada em risco quando ela roda.
  it("faxina que falha não estraga a troca", async () => {
    avatarService.limparAvatarsAntigos.mockRejectedValue(new Error("sem permissão"));
    montar();
    await trocarFoto();
    await waitFor(() => expect(useStore.getState().perfil.avatar_url).toBe("https://x/nova.jpg"));
  });
});

describe("o envio falha antes de tudo", () => {
  it("nada é apagado nem descartado", async () => {
    avatarService.enviarAvatar.mockRejectedValue(new Error("Imagem muito grande (máx. 5 MB)."));
    montar();
    await trocarFoto();
    await waitFor(() => {
      const t = useStore.getState().toast;
      expect(String(t?.msg || t || "")).toMatch(/muito grande/i);
    });
    expect(avatarService.limparAvatarsAntigos).not.toHaveBeenCalled();
    expect(avatarService.descartarAvatar).not.toHaveBeenCalled();
    expect(useStore.getState().perfil.avatar_url).toBe(ANTIGA);
  });
});
