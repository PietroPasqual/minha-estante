import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Linking, StyleSheet, type ViewStyle } from "react-native";

import { ProvedorDeTema } from "@/design/tema";
import { DICA_SENHA } from "@/nucleo/auth/senha";
import { SITE } from "@/nucleo/compartilhar";
import { sumiu } from "@/testes/esperar";

// ---------- a tela de entrar (Passo 14c, ADR 0050) ----------
// O serviço (recursos/auth/servico) tem teste próprio; a tela só tinha
// conferências no texto-fonte. Aqui ela é desenhada de verdade, com o
// serviço de verdade e o cliente do Auth simulado: os três modos, o que
// cada um manda, o que diz no sucesso e na falha, e os dois documentos.
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
const mockVibrar = jest.fn();
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: (...a: unknown[]) => mockVibrar(...a),
  NotificationFeedbackType: { Warning: "warning" },
}));
const mockAuth = {
  signInWithPassword: jest.fn(),
  signUp: jest.fn(),
  resetPasswordForEmail: jest.fn(),
  signOut: jest.fn(),
};
jest.mock("@/recursos/auth/contexto", () => ({ clienteDeAuth: () => mockAuth }));
const mockErro = jest.fn();
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: {
    erro: (...a: unknown[]) => mockErro(...a),
    aviso: (...a: unknown[]) => mockAviso(...a),
    info: jest.fn(),
  },
}));

const Entrar = (jest.requireActual("../../app/entrar") as { default: () => React.ReactElement })
  .default;

const SENHA = "segredo123";

function abrir() {
  render(
    <ProvedorDeTema>
      <Entrar />
    </ProvedorDeTema>
  );
}

const digitar = (rotulo: string, texto: string) =>
  fireEvent.changeText(screen.getByLabelText(rotulo), texto);

// O botão principal é o único "button" cujo texto é o do modo.
const botao = (texto: string) => screen.getByRole("button", { name: texto });

beforeAll(() => {
  abrir();
  screen.unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth.signInWithPassword.mockResolvedValue({ error: null });
  mockAuth.signUp.mockResolvedValue({ error: null });
  mockAuth.resetPasswordForEmail.mockResolvedValue({ error: null });
});

describe("entrar", () => {
  it("manda o e-mail aparado e em minúscula, e a senha como veio", async () => {
    abrir();
    digitar("E-mail", "  Ana@Exemplo.invalid ");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledWith({
      email: "ana@exemplo.invalid",
      password: SENHA,
    });
    // o sucesso não diz nada: a sessão chega e o layout troca a tela
    sumiu(screen.queryByRole("alert"));
  });

  it("sem e-mail ou senha, diz o que falta e não chama o servidor", async () => {
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Preencha e-mail e senha.");
    expect(mockAuth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("a recusa do servidor vira frase, e o aparelho vibra", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({
      error: { message: "Invalid login credentials" },
    });
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
    expect(mockVibrar).toHaveBeenCalledWith("warning");
  });

  it("enquanto espera, o botão fica ocupado e não manda de novo", async () => {
    let responder: (r: { error: null }) => void = () => {};
    mockAuth.signInWithPassword.mockImplementation(
      () =>
        new Promise((r) => {
          responder = r;
        })
    );
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    // a roda gira, e o botão continua com nome para o leitor de tela
    const ocupado = screen.getByRole("button", { name: "Entrar", busy: true, disabled: true });
    await act(async () => {
      fireEvent.press(ocupado);
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(1);
    await act(async () => responder({ error: null }));
    expect(screen.getByRole("button", { name: "Entrar", busy: false })).toBeTruthy();
  });

  it("dois toques antes de a tela redesenhar mandam um pedido só", async () => {
    mockAuth.signInWithPassword.mockReturnValue(new Promise(() => {}));
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    const entrar = botao("Entrar");
    await act(async () => {
      fireEvent.press(entrar);
      fireEvent.press(entrar);
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("uma falha não prevista é dita, e vai ao registro sem a senha", async () => {
    mockAuth.signInWithPassword.mockRejectedValue(new Error("rede caiu"));
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não foi possível continuar. Tente de novo."
    );
    expect(mockErro).toHaveBeenCalledWith(
      "a entrada falhou de um jeito não previsto",
      expect.any(Error)
    );
    expect(JSON.stringify(mockErro.mock.calls)).not.toContain(SENHA);
    // e o botão volta, com a trava solta: tentar de novo manda de novo
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(2);
  });

  it("a senha fica escondida até a pessoa pedir", () => {
    abrir();
    expect(screen.getByLabelText("Senha").props.secureTextEntry).toBe(true);
    fireEvent.press(screen.getByLabelText("Mostrar a senha"));
    expect(screen.getByLabelText("Senha").props.secureTextEntry).toBe(false);
    fireEvent.press(screen.getByLabelText("Esconder a senha"));
    expect(screen.getByLabelText("Senha").props.secureTextEntry).toBe(true);
  });

  // Passo 16a (ADR 0056): centrado no rótulo mais o campo, o "Ver" subia e
  // sobrava do campo. Pela base, e da mesma altura, ele fica rente.
  it("o Ver fica rente ao campo da senha: alinhado pela base, da mesma altura", () => {
    abrir();
    const ver = screen.getByLabelText("Mostrar a senha");
    let linha = ver.parent;
    while (
      linha &&
      !(
        typeof linha.type === "string" &&
        StyleSheet.flatten(linha.props.style as ViewStyle)?.flexDirection === "row"
      )
    ) {
      linha = linha.parent;
    }
    expect(StyleSheet.flatten(linha?.props.style as ViewStyle)?.alignItems).toBe("flex-end");
    const altura = (no: { props: { style?: unknown } }) =>
      StyleSheet.flatten(no.props.style as ViewStyle)?.minHeight;
    expect(altura(ver)).toBe(altura(screen.getByLabelText("Senha")));
  });

  it("o gerenciador de senhas recebe a senha atual", () => {
    abrir();
    expect(screen.getByLabelText("E-mail").props.autoComplete).toBe("email");
    expect(screen.getByLabelText("Senha").props.autoComplete).toBe("current-password");
  });
});

describe("criar conta", () => {
  it("pede o nome, mostra a regra da senha e avisa o gerenciador que a senha é nova", () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Criar uma conta" }));
    expect(screen.getByLabelText("Seu nome")).toBeTruthy();
    expect(screen.getByLabelText("@nick")).toBeTruthy();
    expect(screen.getByText(DICA_SENHA)).toBeTruthy();
    expect(screen.getByLabelText("Senha").props.autoComplete).toBe("new-password");
  });

  it("sem @nick, não cria a conta", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Criar uma conta" }));
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Criar conta"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha seu @nick para continuar.");
    expect(mockAuth.signUp).not.toHaveBeenCalled();
  });

  it("a senha fraca é barrada antes da rede", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Criar uma conta" }));
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", "abcdef");
    await act(async () => {
      fireEvent.press(botao("Criar conta"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "A senha precisa ter pelo menos um número."
    );
    expect(mockAuth.signUp).not.toHaveBeenCalled();
  });

  it("cria com o nome, diz para conferir o e-mail e volta a entrar sem a senha", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Criar uma conta" }));
    digitar("Seu nome", "  Ana  ");
    digitar("@nick", "Ána_1");
    digitar("E-mail", "Ana@Exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Criar conta"));
    });
    expect(mockAuth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "ana@exemplo.invalid",
        password: SENHA,
        options: { data: { display_name: "Ana", username: "ana_1" } },
      })
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Conta criada. Confira seu e-mail se for pedido, e depois entre."
    );
    expect(botao("Entrar")).toBeTruthy();
    expect(screen.getByLabelText("Senha").props.value).toBe("");
    // o e-mail fica, para entrar logo
    expect(screen.getByLabelText("E-mail").props.value).toBe("Ana@Exemplo.invalid");
  });
});

describe("recuperar a senha", () => {
  it("só pede o e-mail, e o link vai para o site", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Esqueci a senha" }));
    sumiu(screen.queryByLabelText("Senha"));
    digitar("E-mail", " ana@exemplo.invalid");
    await act(async () => {
      fireEvent.press(botao("Enviar link"));
    });
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledWith("ana@exemplo.invalid", {
      redirectTo: SITE,
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Link enviado. Troque a senha pelo link e volte aqui para entrar."
    );
    expect(botao("Entrar")).toBeTruthy();
  });

  it("sem e-mail, pede o e-mail", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Esqueci a senha" }));
    await act(async () => {
      fireEvent.press(botao("Enviar link"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Digite o e-mail da conta.");
    expect(mockAuth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("trocar de modo", () => {
  it("limpa o aviso de sucesso do modo anterior", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Esqueci a senha" }));
    digitar("E-mail", "ana@exemplo.invalid");
    await act(async () => {
      fireEvent.press(botao("Enviar link"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/Link enviado/);
    fireEvent.press(screen.getByRole("button", { name: "Criar uma conta" }));
    sumiu(screen.queryByRole("alert"));
  });

  it("limpa o erro do modo anterior", async () => {
    abrir();
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Esqueci a senha" }));
    sumiu(screen.queryByRole("alert"));
    fireEvent.press(screen.getByRole("button", { name: "Já tenho conta" }));
    expect(botao("Entrar")).toBeTruthy();
  });
});

describe("os documentos", () => {
  it("os Termos e a Política abrem as páginas do site", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    abrir();
    await act(async () => {
      fireEvent.press(screen.getByRole("link", { name: "Termos de uso" }));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole("link", { name: "Política de privacidade" }));
    });
    expect(abrirUrl.mock.calls).toEqual([[`${SITE}/termos.html`], [`${SITE}/privacidade.html`]]);
    abrirUrl.mockRestore();
  });

  it("se o navegador não abre, vai ao registro", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("sem navegador"));
    abrir();
    await act(async () => {
      fireEvent.press(screen.getByRole("link", { name: "Termos de uso" }));
    });
    await waitFor(() =>
      expect(mockAviso).toHaveBeenCalledWith(
        "não deu para abrir um documento do site",
        expect.any(Error)
      )
    );
    abrirUrl.mockRestore();
  });
});
