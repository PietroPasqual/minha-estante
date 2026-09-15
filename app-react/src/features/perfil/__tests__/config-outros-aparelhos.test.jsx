import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const sairDosOutrosAparelhos = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
  sairDosOutrosAparelhos: (...a) => sairDosOutrosAparelhos(...a),
}));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";

const montar = () => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "" },
    obras: [],
    toast: null,
    saindo: false,
    painelConfig: "seguranca",
  });
  return render(<ConfiguracoesTab />);
};

const aviso = () => String(useStore.getState().toast?.msg || "");
const botao = () => screen.getByRole("button", { name: /sair de todos os outros aparelhos/i });
const pergunta = () => screen.queryByRole("dialog", { name: /sair de todos os outros aparelhos/i });
const confirmar = () => fireEvent.click(screen.getByRole("button", { name: /^sair dos outros$/i }));

beforeEach(() => {
  sairDosOutrosAparelhos.mockClear();
  sairDosOutrosAparelhos.mockResolvedValue(undefined);
});
afterEach(cleanup);

// ---------- sair dos outros aparelhos ----------
// O item 22 do PENDENTE.md: um botão em Segurança que derruba as outras
// sessões da conta. O que este arquivo guarda é a parte que protege a
// pessoa — nada sai sem confirmação, a confirmação diz o custo (a fila
// offline dos outros aparelhos), e o resultado é dito, inclusive o erro.
describe("sair de todos os outros aparelhos", () => {
  it("o botão sozinho não derruba nada: abre a confirmação", () => {
    montar();
    fireEvent.click(botao());
    expect(pergunta()).toBeTruthy();
    expect(sairDosOutrosAparelhos).not.toHaveBeenCalled();
  });

  // O custo escrito na pergunta: os outros aparelhos não são avisados, e
  // o que estava sem rede neles só entra depois de entrar de novo lá.
  it("a confirmação diz que o que ficou sem internet nos outros só entra depois", () => {
    montar();
    fireEvent.click(botao());
    expect(pergunta().textContent).toMatch(/sem internet/i);
    expect(pergunta().textContent).toMatch(/entrar de novo/i);
    expect(pergunta().textContent).toMatch(/este aparelho continua/i);
  });

  it("cancelar fecha sem chamar o serviço", () => {
    montar();
    fireEvent.click(botao());
    fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(pergunta()).toBeNull();
    expect(sairDosOutrosAparelhos).not.toHaveBeenCalled();
  });

  it("confirmar chama o serviço, fecha e avisa com o prazo", async () => {
    montar();
    fireEvent.click(botao());
    confirmar();
    await waitFor(() => expect(sairDosOutrosAparelhos).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pergunta()).toBeNull());
    expect(aviso()).toMatch(/em até uma hora/i);
  });

  // Um erro do Auth não pode virar "feito": a pessoa acharia que o
  // computador emprestado saiu da conta, e ele continuaria dentro.
  it("erro do serviço vira aviso, e a pergunta continua aberta", async () => {
    sairDosOutrosAparelhos.mockRejectedValueOnce(new Error("Failed to fetch"));
    montar();
    fireEvent.click(botao());
    confirmar();
    await waitFor(() => expect(aviso()).toBeTruthy());
    expect(aviso()).not.toMatch(/feito/i);
    expect(pergunta()).toBeTruthy();
  });

  // Derrubar as outras sessões não é alteração do formulário: voltar ao
  // índice logo depois não pode perguntar "Descartar alterações?".
  it("não conta como alteração não salva", async () => {
    montar();
    fireEvent.click(botao());
    confirmar();
    await waitFor(() => expect(pergunta()).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /← Configurações/ }));
    expect(screen.queryByRole("dialog", { name: /descartar/i })).toBeNull();
    expect(useStore.getState().painelConfig).toBeNull();
  });

  it("a busca do índice encontra o botão", () => {
    useStore.setState({ painelConfig: null });
    montar();
    useStore.setState({ painelConfig: null });
    cleanup();
    useStore.setState({
      user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
      perfil: { user_id: "u1", username: "pietro", bio: "" },
      painelConfig: null,
    });
    render(<ConfiguracoesTab />);
    fireEvent.change(screen.getByLabelText("Buscar configuração"), {
      target: { value: "aparelhos" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sair de todos os outros aparelhos" }));
    expect(useStore.getState().painelConfig).toBe("seguranca");
    expect(document.activeElement).toBe(botao());
  });
});
