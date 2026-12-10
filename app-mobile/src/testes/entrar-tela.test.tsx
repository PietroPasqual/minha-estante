import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { KeyboardAvoidingView, Linking, StyleSheet, type ViewStyle } from "react-native";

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
  resend: jest.fn(),
};
const mockNickLivre = jest.fn();
jest.mock("@/recursos/auth/contexto", () => ({
  clienteDeAuth: () => mockAuth,
  nickLivre: (nick: string) => mockNickLivre(nick),
}));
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
  mockAuth.resend.mockResolvedValue({ error: null });
  mockNickLivre.mockResolvedValue(true);
});

const criarConta = () => fireEvent.press(screen.getByRole("tab", { name: "Criar conta" }));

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
    criarConta();
    expect(screen.getByLabelText("Seu nome")).toBeTruthy();
    expect(screen.getByLabelText("@nick")).toBeTruthy();
    expect(screen.getByText(DICA_SENHA)).toBeTruthy();
    expect(screen.getByLabelText("Senha").props.autoComplete).toBe("new-password");
  });

  it("sem @nick, não cria a conta", async () => {
    abrir();
    criarConta();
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
    criarConta();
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
    criarConta();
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
    // o aviso diz para onde o link foi, e o reenvio espera o minuto
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Confirme seu e-mail. Enviamos um link para Ana@Exemplo.invalid. Abra o link e depois entre aqui."
    );
    expect(
      screen.getByRole("button", { name: "Reenviar e-mail em 60s", disabled: true })
    ).toBeTruthy();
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
    criarConta();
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

describe("a porta de entrada", () => {
  it("as duas portas no alto do cartão, a de entrar acesa", () => {
    abrir();
    expect(screen.getByRole("tab", { name: "Entrar", selected: true })).toBeTruthy();
    criarConta();
    expect(screen.getByRole("tab", { name: "Criar conta", selected: true })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Entrar", selected: false })).toBeTruthy();
    // o link pequeno embaixo do cartão não existe mais
    sumiu(screen.queryByText("Criar uma conta"));
  });

  it("diz o que o app é antes de pedir qualquer coisa", () => {
    abrir();
    expect(
      screen.getByLabelText(
        "Mangás, animes, séries e livros. Funciona offline. Sincroniza com a web"
      )
    ).toBeTruthy();
  });

  it("o teclado não cobre o formulário", () => {
    abrir();
    expect(screen.UNSAFE_getByType(KeyboardAvoidingView)).toBeTruthy();
  });
});

describe("o teclado leva de campo em campo", () => {
  it("cada campo diz 'próximo', e o último, 'pronto'", () => {
    abrir();
    criarConta();
    const tecla = (rotulo: string) => screen.getByLabelText(rotulo).props.returnKeyType;
    expect(["Seu nome", "@nick", "E-mail", "Senha"].map(tecla)).toEqual([
      "next",
      "next",
      "next",
      "done",
    ]);
  });

  it("o 'pronto' da senha entra", async () => {
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent(screen.getByLabelText("Senha"), "submitEditing");
    });
    expect(mockAuth.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it("na recuperação, o 'pronto' do e-mail manda o link", async () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "Esqueci a senha" }));
    expect(screen.getByLabelText("E-mail").props.returnKeyType).toBe("done");
    digitar("E-mail", "ana@exemplo.invalid");
    await act(async () => {
      fireEvent(screen.getByLabelText("E-mail"), "submitEditing");
    });
    expect(mockAuth.resetPasswordForEmail).toHaveBeenCalledTimes(1);
  });
});

describe("o @nick enquanto se digita", () => {
  it("o nome sugere o @nick, até a pessoa mexer nele", () => {
    abrir();
    criarConta();
    digitar("Seu nome", "Pietro Silva");
    expect(screen.getByLabelText("@nick").props.value).toBe("pietrosilva");
    digitar("@nick", "pietro_");
    digitar("Seu nome", "Pietro Silva Souza");
    expect(screen.getByLabelText("@nick").props.value).toBe("pietro_");
    // apagado o @nick, a sugestão volta
    digitar("@nick", "");
    digitar("Seu nome", "Ana");
    expect(screen.getByLabelText("@nick").props.value).toBe("ana");
  });

  it("a sugestão ainda curta não é erro: a pessoa está digitando o nome", () => {
    abrir();
    criarConta();
    digitar("Seu nome", "An");
    sumiu(screen.queryByText("O @nick precisa ter ao menos 3 caracteres."));
  });

  it("a regra local responde na hora, sem rede", () => {
    abrir();
    criarConta();
    digitar("@nick", "ab");
    expect(screen.getByText("O @nick precisa ter ao menos 3 caracteres.")).toBeTruthy();
    digitar("@nick", "admin");
    expect(screen.getByText("O @admin é um endereço do site — escolha outro.")).toBeTruthy();
    expect(mockNickLivre).not.toHaveBeenCalled();
  });

  it("confere a disponibilidade depois da pausa, uma vez só", async () => {
    abrir();
    criarConta();
    digitar("@nick", "ana");
    digitar("@nick", "ana_1");
    expect(screen.getByText("Conferindo disponibilidade…")).toBeTruthy();
    expect(await screen.findByText("@ana_1 disponível ✓")).toBeTruthy();
    expect(mockNickLivre.mock.calls).toEqual([["ana_1"]]);
  });

  it("em uso, diz na hora e nem tenta criar a conta", async () => {
    mockNickLivre.mockResolvedValue(false);
    abrir();
    criarConta();
    digitar("@nick", "ana_1");
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    expect(await screen.findByText("Esse @nick já está em uso.")).toBeTruthy();
    await act(async () => {
      fireEvent.press(botao("Criar conta"));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("O @ana_1 já está em uso — escolha outro.");
    expect(mockAuth.signUp).not.toHaveBeenCalled();
  });

  it("sem resposta do servidor, não diz nada e o cadastro segue", async () => {
    mockNickLivre.mockRejectedValue(new Error("fora do ar"));
    abrir();
    criarConta();
    digitar("@nick", "ana_1");
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await waitFor(() => sumiu(screen.queryByText("Conferindo disponibilidade…")));
    await act(async () => {
      fireEvent.press(botao("Criar conta"));
    });
    expect(mockAuth.signUp).toHaveBeenCalledTimes(1);
  });
});

describe("a confirmação do e-mail", () => {
  it("o cadastro que já entra não mostra o aviso do link", async () => {
    mockAuth.signUp.mockResolvedValue({ data: { session: { access_token: "x" } }, error: null });
    abrir();
    criarConta();
    digitar("@nick", "ana_1");
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Criar conta"));
    });
    expect(mockAuth.signUp).toHaveBeenCalledTimes(1);
    sumiu(screen.queryByText(/Enviamos um link/));
  });

  it("entrar sem ter confirmado oferece reenviar, e o reenvio espera o minuto", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed" } });
    abrir();
    digitar("E-mail", " ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(screen.getByText(/Enviamos um link para/)).toHaveTextContent(/ana@exemplo\.invalid/);
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Reenviar e-mail" }));
    });
    expect(mockAuth.resend).toHaveBeenCalledWith({ type: "signup", email: "ana@exemplo.invalid" });
    expect(screen.getByText("Enviamos de novo. Confira também o spam.")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Reenviar e-mail em 60s", disabled: true })
    ).toBeTruthy();
  });

  it("o reenvio recusado diz o porquê", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed" } });
    mockAuth.resend.mockResolvedValue({ error: { message: "rate limit exceeded" } });
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Reenviar e-mail" }));
    });
    expect(
      screen.getByText("Muitas tentativas seguidas. Espere um pouco e tente de novo.")
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reenviar e-mail" })).toBeTruthy();
  });

  it("outro e-mail é outro cartão, com o endereço novo e sem o resultado do anterior", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed" } });
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Reenviar e-mail" }));
    });
    expect(screen.getByText("Enviamos de novo. Confira também o spam.")).toBeTruthy();
    digitar("E-mail", "bia@exemplo.invalid");
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    expect(screen.getByText(/Enviamos um link para/)).toHaveTextContent(/bia@exemplo\.invalid/);
    sumiu(screen.queryByText("Enviamos de novo. Confira também o spam."));
    expect(screen.getByRole("button", { name: "Reenviar e-mail" })).toBeTruthy();
  });

  it("trocar de porta tira o aviso", async () => {
    mockAuth.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed" } });
    abrir();
    digitar("E-mail", "ana@exemplo.invalid");
    digitar("Senha", SENHA);
    await act(async () => {
      fireEvent.press(botao("Entrar"));
    });
    criarConta();
    sumiu(screen.queryByText(/Enviamos um link/));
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
