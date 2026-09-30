import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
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

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";

const montar = (painel = "Sua conta", perfil = { user_id: "u1", username: "pietro", bio: "" }) => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil,
    obras: [],
    toast: null,
    saindo: false,
    painelConfig: null,
  });
  const tela = render(<ConfiguracoesTab />);
  fireEvent.click(screen.getByRole("button", { name: painel }));
  return tela;
};

const digitar = (id, valor) =>
  fireEvent.change(document.getElementById(id), { target: { value: valor } });
const voltar = () => fireEvent.click(screen.getByRole("button", { name: /← Configurações/ }));
const pergunta = () => screen.queryByRole("dialog", { name: /descartar alterações/i });

afterEach(cleanup);

// ---------- voltar com algo não salvo pergunta antes ----------
// A coluna única não tinha para onde "voltar": tudo estava na mesma
// tela, e a pessoa só perdia o que digitou ao trocar de aba. Com
// painéis, a volta ao índice é um toque — e um toque não pode levar
// embora um nome ou uma senha digitados. É o `Modal.jsx` do app, não o
// `window.confirm`.
describe("descartar alterações", () => {
  it("alterar o nome e voltar pede confirmação", () => {
    montar();
    digitar("p-name", "Pietro Novo");
    voltar();
    expect(pergunta()).toBeTruthy();
    // e o painel continua aberto por baixo
    expect(useStore.getState().painelConfig).toBe("conta");
  });

  it("sem alteração, não pede", () => {
    montar();
    voltar();
    expect(pergunta()).toBeNull();
    expect(useStore.getState().painelConfig).toBeNull();
  });

  it("'Continuar editando' fecha a pergunta e mantém o que foi digitado", () => {
    montar();
    digitar("p-name", "Pietro Novo");
    voltar();
    fireEvent.click(screen.getByRole("button", { name: /continuar editando/i }));
    expect(pergunta()).toBeNull();
    expect(document.getElementById("p-name").value).toBe("Pietro Novo");
    expect(useStore.getState().painelConfig).toBe("conta");
  });

  it("'Descartar' volta ao índice", () => {
    montar();
    digitar("p-name", "Pietro Novo");
    voltar();
    fireEvent.click(screen.getByRole("button", { name: /^descartar$/i }));
    expect(useStore.getState().painelConfig).toBeNull();
  });

  // Uma senha digitada também é trabalho não salvo.
  it("no painel Segurança, uma senha digitada também pede", () => {
    montar("Segurança");
    digitar("p-pass", "NovaSenha1");
    voltar();
    expect(pergunta()).toBeTruthy();
  });

  // O perfil chegando tarde preenche o @nick e a bio sozinho — e isso
  // NÃO é alteração da pessoa: voltar logo depois não pode perguntar.
  it("o perfil que chega tarde não conta como alteração", () => {
    montar("Sua conta", null);
    useStore.setState({ perfil: { user_id: "u1", username: "pietro", bio: "Oi." } });
    voltar();
    expect(pergunta()).toBeNull();
  });

  // O "Salvar" de Sua conta só acende quando há o que salvar.
  it("o Salvar de Sua conta fica desabilitado até algo mudar", () => {
    montar();
    const salvar = screen.getByRole("button", { name: /salvar alterações/i });
    expect(salvar.disabled).toBe(true);
    digitar("p-bio", "Leio manhwa.");
    expect(salvar.disabled).toBe(false);
  });
});
