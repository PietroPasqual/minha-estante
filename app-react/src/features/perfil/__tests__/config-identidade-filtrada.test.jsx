import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  atualizarConta: vi.fn(async () => ({ id: "u1", email: "eu@x.com" })),
  salvarPerfil: vi.fn(async (id, c) => ({ user_id: id, ...c })),
  buscarPerfil: vi.fn(async () => null),
  conferirSenha: vi.fn(async () => true),
  nickDisponivel: vi.fn(async () => true),
  salvarTitulo: vi.fn(async () => null),
  alternarEstantePublica: vi.fn(async () => ({})),
  girarLinkPublico: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));

import * as perfilService from "../../../services/perfilService";
import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";

// ---------- nome, @nick e bio passam pelo filtro ----------
// São as primeiras coisas que um estranho — e um revisor de loja — vê,
// sem abrir conversa nenhuma. O filtro de `lib/moderacao.js` já valia
// para chat, comentário, post, resenha e legenda; aqui ele vale para a
// identidade, e ANTES de a conta mudar: uma recusa depois de
// `atualizarConta` deixaria o nome do Auth trocado e o perfil não.

const aviso = () => {
  const t = useStore.getState().toast;
  return String(t?.msg || t || "");
};

const montar = () => {
  useStore.setState({
    user: { id: "u1", email: "eu@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "" },
    toast: null,
    saindo: false,
    painelConfig: null,
  });
  render(<ConfiguracoesTab />);
  fireEvent.click(screen.getByRole("button", { name: "Sua conta" }));
};

const digitar = (id, valor) =>
  fireEvent.change(document.getElementById(id), { target: { value: valor } });

const salvar = () => fireEvent.click(screen.getByRole("button", { name: /salvar alterações/i }));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("a identidade é filtrada antes de a conta mudar", () => {
  it.each([
    ["p-name", "O nome"],
    ["p-nick", "O @nick"],
    ["p-bio", "A bio"],
  ])("%s com termo recusado não chega ao servidor", async (id, campo) => {
    montar();
    digitar(id, "euodeiomerda");
    salvar();
    await waitFor(() => expect(aviso()).toContain(`${campo} não pode conter`));
    expect(perfilService.atualizarConta).not.toHaveBeenCalled();
    expect(perfilService.salvarPerfil).not.toHaveBeenCalled();
    expect(perfilService.nickDisponivel).not.toHaveBeenCalled();
  });

  it("um nome limpo continua salvando", async () => {
    montar();
    digitar("p-name", "Pietro Pasqual");
    salvar();
    await waitFor(() => expect(perfilService.salvarPerfil).toHaveBeenCalled());
    expect(aviso()).not.toContain("não pode conter");
  });
});
