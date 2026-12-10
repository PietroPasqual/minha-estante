import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- "Sua conta" e "Segurança" (Passo 16n, ADR 0068) ----------
// As regras moram no serviço (conta-servico.test); aqui, o que a tela faz
// com elas: começa com o que o servidor tem, só salva o que mudou, diz o
// resultado e limpa as senhas.
const mockBack = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: mockBack }),
  Stack: { Screen: () => null },
}));
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
jest.mock("@/componentes/Tela", () => {
  const { View, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  const { createElement } = jest.requireActual<typeof import("react")>("react");
  return {
    Tela: ({ children }: { children: React.ReactNode }) => createElement(View, null, children),
    TituloDeSecao: ({ children }: { children: React.ReactNode }) =>
      createElement(Text, { accessibilityRole: "header" }, children),
  };
});
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));
jest.mock("@/dados/useSessao", () => ({
  useSessao: () => ({ userId: "ana", email: "ana@exemplo.invalid", pronto: true }),
}));
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: jest.fn(), info: jest.fn() },
}));

const mockCliente = {
  lerConta: jest.fn(),
  gravarConta: jest.fn(),
  nickDisponivel: jest.fn(async () => true),
  atualizarLogin: jest.fn(async () => ({ error: null })),
  conferirSenha: jest.fn(async () => true),
  sairDosOutros: jest.fn(async () => ({ error: null })),
};
let mockNome: unknown = "Ana Clara";
jest.mock("@/recursos/perfil/contexto", () => ({
  clienteDaConta: () => mockCliente,
  nomeDaSessao: async () => mockNome,
  metadadosDoLogin: async () => ({ username: "ana", display_name: "Ana Clara" }),
}));

const EditarConta = (
  jest.requireActual("../../app/editar-conta") as { default: () => React.ReactElement }
).default;
const Seguranca = (
  jest.requireActual("../../app/seguranca") as { default: () => React.ReactElement }
).default;

const desenhar = (Tela: () => React.ReactElement) =>
  render(
    <ProvedorDeTema>
      <Tela />
    </ProvedorDeTema>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockNome = "Ana Clara";
  mockCliente.lerConta.mockResolvedValue({
    data: { display_name: "Ana", username: "ana", bio: "oi" },
    error: null,
  });
  mockCliente.gravarConta.mockImplementation(async (_u: string, campos: object) => ({
    data: { username: "ana", bio: "oi", ...campos },
    error: null,
  }));
});

describe("Sua conta", () => {
  it("começa com o que o servidor tem, e Salvar só acende quando algo mudou", async () => {
    desenhar(EditarConta);
    expect((await screen.findByLabelText("Nome")).props.value).toBe("Ana Clara");
    expect(screen.getByLabelText("@nick").props.value).toBe("ana");
    expect(screen.getByLabelText("Bio").props.value).toBe("oi");
    expect(screen.getByText("2/300")).toBeTruthy();
    const salvar = screen.getByRole("button", { name: "Salvar alterações" });
    expect(salvar.props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(screen.getByLabelText("@nick"), "Bía");
    expect(screen.getByLabelText("@nick").props.value).toBe("bia");
    expect(
      screen.getByRole("button", { name: "Salvar alterações" }).props.accessibilityState
    ).toMatchObject({ disabled: false });
  });

  it("salva e diz que salvou", async () => {
    desenhar(EditarConta);
    fireEvent.changeText(await screen.findByLabelText("Bio"), "nova");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Salvar alterações" }));
    });
    expect(mockCliente.gravarConta).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Perfil atualizado.")).toBeTruthy();
  });

  it("a recusa aparece como alerta, e a parcial também", async () => {
    mockCliente.nickDisponivel.mockResolvedValueOnce(false);
    desenhar(EditarConta);
    fireEvent.changeText(await screen.findByLabelText("@nick"), "bia");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Salvar alterações" }));
    });
    expect(screen.getByRole("alert").props.children).toBe("O @bia já está em uso — escolha outro.");

    mockCliente.gravarConta.mockResolvedValueOnce({ data: null, error: { code: "x" } });
    fireEvent.changeText(screen.getByLabelText("Nome"), "Bia");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Salvar alterações" }));
    });
    expect(screen.getByRole("alert").props.children).toMatch(/^Atenção: o nome da conta/);
  });

  it("a conta sem linha nasce na hora, com o @nick do cadastro", async () => {
    mockCliente.lerConta
      .mockResolvedValueOnce({ data: null, error: null }) // garantirPerfil: confere
      .mockResolvedValueOnce({ data: null, error: null }) // 1ª leitura da tela
      .mockResolvedValue({
        data: { display_name: "Ana Clara", username: "ana", bio: "" },
        error: null,
      });
    mockCliente.gravarConta.mockResolvedValueOnce({ data: { user_id: "ana" }, error: null });
    desenhar(EditarConta);
    expect(await screen.findByLabelText("@nick")).toBeTruthy();
    expect(mockCliente.gravarConta).toHaveBeenCalledWith(
      "ana",
      { display_name: "Ana Clara", username: "ana" },
      "user_id"
    );
  });

  it("sem linha e sem conseguir criar, e a leitura que falha, dizem por quê", async () => {
    mockCliente.lerConta.mockResolvedValue({ data: null, error: null });
    mockCliente.gravarConta.mockResolvedValue({ data: null, error: { code: "500" } });
    const { unmount } = desenhar(EditarConta);
    expect(await screen.findByText(/Não deu para criar o seu perfil/)).toBeTruthy();
    unmount();
    mockCliente.lerConta.mockReset();
    mockCliente.lerConta.mockRejectedValueOnce(new Error("rede"));
    desenhar(EditarConta);
    expect(await screen.findByText(/Não deu para ler a sua conta/)).toBeTruthy();
  });

  it("Voltar volta", async () => {
    mockNome = null;
    desenhar(EditarConta);
    fireEvent.press(await screen.findByRole("button", { name: "Voltar" }));
    expect(mockBack).toHaveBeenCalled();
  });
});

describe("Segurança", () => {
  it("troca a senha, diz que trocou e limpa os campos", async () => {
    desenhar(Seguranca);
    const botao = () => screen.getByRole("button", { name: "Trocar a senha" });
    expect(botao().props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.changeText(screen.getByLabelText("Senha atual"), "velha1");
    fireEvent.changeText(screen.getByLabelText("Senha nova"), "nova12");
    fireEvent.changeText(screen.getByLabelText("Repita a senha nova"), "nova12");
    await act(async () => {
      fireEvent.press(botao());
    });
    expect(mockCliente.conferirSenha).toHaveBeenCalledWith("ana@exemplo.invalid", "velha1");
    expect(await screen.findByText(/^Senha trocada/)).toBeTruthy();
    expect(screen.getByLabelText("Senha atual").props.value).toBe("");
  });

  it("a senha que não confere vira alerta", async () => {
    desenhar(Seguranca);
    fireEvent.changeText(screen.getByLabelText("Senha atual"), "velha1");
    fireEvent.changeText(screen.getByLabelText("Senha nova"), "nova12");
    fireEvent.changeText(screen.getByLabelText("Repita a senha nova"), "nova13");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Trocar a senha" }));
    });
    expect(screen.getByRole("alert").props.children).toBe("As senhas não conferem.");
  });

  it("sair dos outros pergunta antes, e diz em quanto tempo", async () => {
    desenhar(Seguranca);
    fireEvent.press(screen.getByRole("button", { name: "Sair de todos os outros aparelhos" }));
    expect(mockCliente.sairDosOutros).not.toHaveBeenCalled();
    // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
    expect(screen.getByRole("header", { name: "Sair dos outros aparelhos?" })).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Sair dos outros" }));
    });
    expect(mockCliente.sairDosOutros).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText(/em até uma hora\.$/)).toBeTruthy());
  });
});
