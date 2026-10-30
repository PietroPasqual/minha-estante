import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";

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

// O suporte a notificação decide se a sexta linha existe; cada teste
// escolhe o que o navegador "sabe".
const suporta = vi.hoisted(() => ({ valor: true }));
vi.mock("../../../lib/notificacao", () => ({
  suportaNotificacao: () => suporta.valor,
  permissaoAtual: () => "default",
  pedirPermissao: vi.fn(async () => "default"),
  pushConfigurado: () => false,
  inscreverPush: vi.fn(async () => null),
  avisosPausados: () => false,
  pausarAvisos: vi.fn(),
  avisoDeTeste: vi.fn(async () => true),
  endpointDestaInscricao: vi.fn(async () => null),
}));

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";

const SEIS = ["Sua conta", "Segurança", "Privacidade", "Notificações", "Aparência", "Seus dados"];

const montar = () => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "" },
    obras: [],
    toast: null,
    saindo: false,
    painelConfig: null,
  });
  return render(<ConfiguracoesTab />);
};

const categorias = () => within(screen.getByRole("list", { name: "Categorias" }));

beforeEach(() => {
  suporta.valor = true;
});
afterEach(cleanup);

// ---------- o índice ----------
// A aba deixou de ser uma coluna só: abre num índice com seis categorias
// (cinco onde o navegador não sabe notificar), e cada linha leva a um
// painel com cabeçalho próprio. Este arquivo guarda a navegação; o que
// cada painel FAZ continua nos testes de antes, que só mudaram de porta.
describe("o índice de Configurações", () => {
  it("mostra as seis categorias, nesta ordem", () => {
    montar();
    const nomes = categorias()
      .getAllByRole("button")
      .map((b) => b.textContent.trim());
    for (const [i, titulo] of SEIS.entries()) expect(nomes[i]).toContain(titulo);
    expect(nomes).toHaveLength(6);
  });

  // O `AvisosCard` já se esconde quando não há como avisar; a linha do
  // índice some junto, senão o painel abriria vazio.
  it("são cinco quando o navegador não suporta notificação", () => {
    suporta.valor = false;
    montar();
    expect(categorias().queryByRole("button", { name: "Notificações" })).toBeNull();
    expect(categorias().getAllByRole("button")).toHaveLength(5);
  });

  // O nome acessível é o título, e a descrição vem por `aria-describedby`:
  // quem navega por lista de botões ouve "Privacidade", e não seis frases.
  it("cada linha tem o título como nome e a descrição como descrição", () => {
    montar();
    const linha = categorias().getByRole("button", { name: "Privacidade" });
    const descricao = document.getElementById(linha.getAttribute("aria-describedby"));
    expect(descricao.textContent).toMatch(/quem vê seu perfil/i);
  });

  it("tocar numa linha abre o painel certo, com um h2 só", () => {
    montar();
    fireEvent.click(categorias().getByRole("button", { name: "Privacidade" }));
    const titulos = screen.getAllByRole("heading", { level: 2 });
    expect(titulos).toHaveLength(1);
    expect(titulos[0].textContent).toBe("Privacidade");
    expect(useStore.getState().painelConfig).toBe("privacidade");
    // e o índice saiu da tela
    expect(screen.queryByRole("list", { name: "Categorias" })).toBeNull();
  });

  // Quem usa leitor de tela precisa saber que a tela mudou: o foco vai
  // para o título do painel ao abrir.
  it("ao abrir, o foco vai para o título do painel", () => {
    montar();
    fireEvent.click(categorias().getByRole("button", { name: "Aparência" }));
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 2 }));
  });

  it("cada categoria abre o painel com o próprio nome", () => {
    montar();
    for (const titulo of SEIS) {
      fireEvent.click(categorias().getByRole("button", { name: titulo }));
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(titulo);
      fireEvent.click(screen.getByRole("button", { name: /← Configurações/ }));
    }
  });

  it("voltar retorna ao índice com o foco na linha de onde a pessoa saiu", () => {
    montar();
    fireEvent.click(categorias().getByRole("button", { name: "Seus dados" }));
    fireEvent.click(screen.getByRole("button", { name: /← Configurações/ }));

    expect(useStore.getState().painelConfig).toBeNull();
    const linha = categorias().getByRole("button", { name: "Seus dados" });
    expect(document.activeElement).toBe(linha);
  });

  // O X escreve o @nick embaixo do título; aqui ele saiu a pedido do
  // dono — já está no cabeçalho do Perfil e no campo de Sua conta.
  it("o cabeçalho do painel não repete o @nick", () => {
    montar();
    fireEvent.click(categorias().getByRole("button", { name: "Segurança" }));
    expect(screen.queryByText("@pietro")).toBeNull();
  });

  // ---------- a saída fica no índice, e só nele ----------
  // Uma porta por tela (ver `sair-uma-porta.test.jsx`): no índice ela
  // está a um toque; dentro de "Sua conta", ao lado de um "Salvar", não.
  it("o Sair da conta está no índice e não no painel Sua conta", () => {
    montar();
    expect(screen.getByRole("button", { name: /sair da conta/i })).toBeTruthy();
    fireEvent.click(categorias().getByRole("button", { name: "Sua conta" }));
    expect(screen.queryByRole("button", { name: /sair da conta/i })).toBeNull();
    // e o apagar a conta continua no fim de Sua conta
    expect(screen.getByRole("heading", { name: /apagar minha conta/i })).toBeTruthy();
  });

  // Um link com o painel (`?secao=perfil&config=dados`) chega pela loja já
  // com o painel aberto; a aba nem passa pelo índice.
  it("com o painel já na loja, abre direto nele", () => {
    useStore.setState({ painelConfig: "dados" });
    render(<ConfiguracoesTab />);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Seus dados");
  });
});
