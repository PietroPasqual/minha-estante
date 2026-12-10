import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { StyleSheet, Switch, type TextStyle } from "react-native";

import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";
import { AVISO_DO_LINK_ANTIGO, FRASES } from "@/nucleo/compartilhar";
import type { LinhaDoLink, Resposta } from "@/recursos/compartilhar/estantePublica";
import { sumiu } from "@/testes/esperar";

// ---------- a tela Estante pública (ADR 0036) ----------
const TOKEN = "0f8e7d6c-5b4a-4321-9876-0123456789ab";
const NOVO = "11111111-2222-4333-8444-555555555555";
const LINK = `https://estanty.com.br/?share=${TOKEN}`;

jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555" }));
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));

const mockMarcas = new Map<string, string>();
const mockLocal = {
  ler: jest.fn(async (k: string) => mockMarcas.get(k) ?? null),
  gravar: jest.fn(async (k: string, v: string) => void mockMarcas.set(k, v)),
};
jest.mock("@/dados/local", () => ({ local: mockLocal }));

// O servidor de mentira: uma linha (ou nenhuma), e falhas por fila.
let mockLinha: { user_id: string; share_id: string; share_enabled: boolean } | null = null;
const mockFalhasDeLeitura: Resposta["error"][] = [];
const mockFalhasDeGravacao: Resposta["error"][] = [];
const mockGravadas: LinhaDoLink[] = [];
let mockEspera: Promise<void> | null = null;
const mockLer = jest.fn();
jest.mock("@/recursos/compartilhar/contexto", () => ({
  fonteDoLink: () => ({
    ler: async () => {
      mockLer();
      const erro = mockFalhasDeLeitura.shift();
      return erro ? { data: null, error: erro } : { data: mockLinha, error: null };
    },
    gravar: async (nova: LinhaDoLink) => {
      mockGravadas.push(nova);
      if (mockEspera) await mockEspera;
      const erro = mockFalhasDeGravacao.shift();
      if (erro) return { data: null, error: erro };
      mockLinha = {
        user_id: nova.user_id,
        share_id: nova.share_id ?? mockLinha?.share_id ?? TOKEN,
        share_enabled: nova.share_enabled ?? mockLinha?.share_enabled ?? false,
      };
      return { data: mockLinha, error: null };
    },
  }),
}));

const mockCompartilhar = jest.fn(async (_link: string) => "compartilhado");
jest.mock("@/recursos/compartilhar/folha", () => ({
  compartilharLink: (link: string) => mockCompartilhar(link),
}));

const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

const Compartilhar = (
  jest.requireActual("../../app/compartilhar") as { default: () => React.ReactElement }
).default;

const SEM_REDE = { code: "", message: "TypeError: Network request failed" };

async function montar() {
  render(
    <ProvedorDeTema>
      <Compartilhar />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
}

const interruptor = () => screen.getByLabelText("Estante pública");

beforeEach(() => {
  jest.clearAllMocks();
  mockMarcas.clear();
  mockMarcas.set("aviso-link-antigo:ana", "1");
  mockLinha = { user_id: "ana", share_id: TOKEN, share_enabled: true };
  mockFalhasDeLeitura.length = 0;
  mockFalhasDeGravacao.length = 0;
  mockGravadas.length = 0;
  mockEspera = null;
  mockCompartilhar.mockResolvedValue("compartilhado");
});

describe("abrir", () => {
  it("ligada: o estado, o link selecionável e o Compartilhar", async () => {
    await montar();
    expect(screen.getByText("Ativada")).toBeTruthy();
    expect(interruptor().props.value).toBe(true);
    expect(screen.getByLabelText("Link da estante pública").props.children).toBe(LINK);
    expect(screen.getByLabelText("Link da estante pública").props.selectable).toBe(true);
    expect(screen.getByText("Compartilhar")).toBeTruthy();
  });

  it("conta sem linha: desligada, sem link e sem girar", async () => {
    mockLinha = null;
    await montar();
    expect(screen.getByText("Desativada")).toBeTruthy();
    expect(screen.queryByLabelText("Link da estante pública")).toBeNull();
    expect(screen.queryByText("Gerar novo link")).toBeNull();
    expect(screen.getByText(/o link não abre para ninguém/)).toBeTruthy();
  });

  it("desligada com token: sem link à mostra, mas com o girar (a web aprendeu isso)", async () => {
    mockLinha = { user_id: "ana", share_id: TOKEN, share_enabled: false };
    await montar();
    expect(screen.queryByLabelText("Link da estante pública")).toBeNull();
    expect(screen.queryByText("Compartilhar")).toBeNull();
    expect(screen.getByText("Gerar novo link", { exact: true })).toBeTruthy();
  });

  it("a leitura que falha não vira 'desativada': vira erro com Tentar de novo", async () => {
    mockFalhasDeLeitura.push(SEM_REDE);
    await montar();
    expect(screen.queryByLabelText("Estante pública")).toBeNull();
    expect(screen.getByText(/^Sem conexão/)).toBeTruthy();
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler a estante pública", expect.anything());
    fireEvent.press(screen.getByText("Tentar de novo"));
    await waitFor(() => expect(screen.getByText("Ativada")).toBeTruthy());
    expect(screen.queryByText(/^Sem conexão/)).toBeNull();
  });
});

describe("ligar e desligar", () => {
  it("ligar manda o valor querido e mostra o link que voltou", async () => {
    mockLinha = null;
    await montar();
    await act(async () => fireEvent(interruptor(), "valueChange", true));
    expect(mockGravadas).toEqual([{ user_id: "ana", share_enabled: true }]);
    expect(screen.getByText(FRASES.ligada)).toBeTruthy();
    expect(screen.getByLabelText("Link da estante pública").props.children).toBe(LINK);
  });

  it("desligar diz que desligou, e o link some da tela", async () => {
    await montar();
    await act(async () => fireEvent(interruptor(), "valueChange", false));
    expect(mockGravadas).toEqual([{ user_id: "ana", share_enabled: false }]);
    expect(screen.getByText(FRASES.desligada)).toBeTruthy();
    expect(screen.queryByLabelText("Link da estante pública")).toBeNull();
  });

  it("a gravação que falha relê o servidor: a tela mostra o que ele diz", async () => {
    await montar();
    expect(mockLer).toHaveBeenCalledTimes(1);
    mockFalhasDeGravacao.push(SEM_REDE);
    await act(async () => fireEvent(interruptor(), "valueChange", false));
    expect(screen.getByText("Sem conexão. Não deu para alterar a estante pública.")).toBeTruthy();
    expect(mockLer).toHaveBeenCalledTimes(2);
    expect(interruptor().props.value).toBe(true);
    expect(screen.getByText("Ativada")).toBeTruthy();
  });

  it("e se nem a releitura responde, os controles somem em vez de mentir", async () => {
    await montar();
    mockFalhasDeGravacao.push(SEM_REDE);
    mockFalhasDeLeitura.push(SEM_REDE);
    await act(async () => fireEvent(interruptor(), "valueChange", false));
    expect(screen.queryByLabelText("Estante pública")).toBeNull();
    expect(screen.queryByText("Desativada")).toBeNull();
    expect(screen.getByText("Tentar de novo")).toBeTruthy();
  });

  it("uma gravação de cada vez: o toque durante a anterior não sai do aparelho", async () => {
    await montar();
    let soltar: () => void = () => {};
    const segura = new Promise<void>((r) => (soltar = r));
    mockEspera = segura;
    await act(async () => {
      fireEvent(interruptor(), "valueChange", false);
    });
    expect(interruptor().props.disabled).toBe(true);
    // o Switch desligado não deixa tocar; a guarda vale para quem chamar mesmo assim
    const { onValueChange } = screen.UNSAFE_getByType(Switch).props as {
      onValueChange: (v: boolean) => void;
    };
    await act(async () => onValueChange(true));
    soltar();
    await act(async () => segura);
    await waitFor(() => expect(screen.getByText(FRASES.desligada)).toBeTruthy());
    expect(mockGravadas).toEqual([{ user_id: "ana", share_enabled: false }]);
  });

  it("outro erro tem a frase dele", async () => {
    await montar();
    mockFalhasDeGravacao.push({ code: "42501", message: "permission denied" });
    await act(async () => fireEvent(interruptor(), "valueChange", false));
    expect(screen.getByText("Não foi possível alterar a estante pública.")).toBeTruthy();
    expect(mockAviso).toHaveBeenCalledWith(
      "a estante pública não conseguiu alterar",
      expect.anything()
    );
  });
});

describe("gerar um link novo", () => {
  it("pede confirmação; cancelar não grava nada", async () => {
    await montar();
    fireEvent.press(screen.getByText("Gerar novo link", { exact: true }));
    expect(screen.getByText("Confirmar? O link atual para de funcionar")).toBeTruthy();
    fireEvent.press(screen.getByText("Cancelar"));
    expect(screen.getByText("Gerar novo link", { exact: true })).toBeTruthy();
    expect(mockGravadas).toEqual([]);
  });

  it("confirmado, troca o token e mostra o endereço novo", async () => {
    await montar();
    fireEvent.press(screen.getByText("Gerar novo link", { exact: true }));
    await act(async () =>
      fireEvent.press(screen.getByText("Confirmar? O link atual para de funcionar"))
    );
    expect(mockGravadas).toEqual([{ user_id: "ana", share_id: NOVO }]);
    expect(screen.getByText(FRASES.girado)).toBeTruthy();
    expect(screen.getByLabelText("Link da estante pública").props.children).toBe(
      `https://estanty.com.br/?share=${NOVO}`
    );
  });

  it("a falha diz que não gerou e relê", async () => {
    await montar();
    mockFalhasDeGravacao.push({ code: "23505", message: "duplicate key" });
    fireEvent.press(screen.getByText("Gerar novo link", { exact: true }));
    await act(async () =>
      fireEvent.press(screen.getByText("Confirmar? O link atual para de funcionar"))
    );
    expect(screen.getByText("Não foi possível gerar um link novo.")).toBeTruthy();
    expect(mockLer).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Link da estante pública").props.children).toBe(LINK);
  });
});

describe("a folha do sistema", () => {
  it("leva o link; compartilhar ou cancelar não pedem aviso", async () => {
    await montar();
    await act(async () => fireEvent.press(screen.getByText("Compartilhar")));
    expect(mockCompartilhar).toHaveBeenCalledWith(LINK);
    mockCompartilhar.mockResolvedValueOnce("cancelado");
    await act(async () => fireEvent.press(screen.getByText("Compartilhar")));
    expect(screen.queryByText(FRASES.folhaFalhou)).toBeNull();
  });

  it("a folha que não abre ensina a copiar à mão", async () => {
    mockCompartilhar.mockResolvedValueOnce("falhou");
    await montar();
    await act(async () => fireEvent.press(screen.getByText("Compartilhar")));
    expect(screen.getByText(FRASES.folhaFalhou)).toBeTruthy();
  });
});

describe("o aviso do link antigo", () => {
  it("aparece uma vez por conta; Entendi grava a marca e some", async () => {
    mockMarcas.clear();
    await montar();
    await waitFor(() => expect(screen.getByText(AVISO_DO_LINK_ANTIGO)).toBeTruthy());
    expect(mockLocal.ler).toHaveBeenCalledWith("aviso-link-antigo:ana");
    await act(async () => fireEvent.press(screen.getByText("Entendi")));
    expect(screen.queryByText(AVISO_DO_LINK_ANTIGO)).toBeNull();
    expect(mockMarcas.get("aviso-link-antigo:ana")).toBe("1");
  });

  it('só a marca "1" conta como dispensado, como na web', async () => {
    mockMarcas.set("aviso-link-antigo:ana", "0");
    await montar();
    await waitFor(() => expect(screen.getByText(AVISO_DO_LINK_ANTIGO)).toBeTruthy());
  });

  it("já dispensado, não aparece", async () => {
    await montar();
    expect(screen.queryByText(AVISO_DO_LINK_ANTIGO)).toBeNull();
  });

  it("sem link, não aparece (como na web)", async () => {
    mockMarcas.clear();
    mockLinha = null;
    await montar();
    await waitFor(() => expect(mockLocal.ler).toHaveBeenCalled());
    expect(screen.queryByText(AVISO_DO_LINK_ANTIGO)).toBeNull();
  });

  it("a marca que não se lê mostra o aviso — errar para o lado de avisar", async () => {
    mockLocal.ler.mockRejectedValueOnce(new Error("disco"));
    await montar();
    await waitFor(() => expect(screen.getByText(AVISO_DO_LINK_ANTIGO)).toBeTruthy());
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para ler a marca do aviso do link",
      expect.anything()
    );
  });

  it("a marca que não se grava esconde agora e fica no log", async () => {
    mockMarcas.clear();
    mockLocal.gravar.mockRejectedValueOnce(new Error("disco cheio"));
    await montar();
    await waitFor(() => expect(screen.getByText(AVISO_DO_LINK_ANTIGO)).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByText("Entendi")));
    expect(screen.queryByText(AVISO_DO_LINK_ANTIGO)).toBeNull();
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para guardar a marca do aviso do link",
      expect.anything()
    );
  });
});

describe("o desenho da estante pública", () => {
  const estilo = (no: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(no.props.style as TextStyle);

  it("carregando, mostra o esqueleto com o nome de sempre", async () => {
    render(
      <ProvedorDeTema>
        <Compartilhar />
      </ProvedorDeTema>
    );
    const carregando = screen.getByLabelText("Carregando");
    expect(
      carregando.findAll(
        (n) =>
          typeof n.type === "string" && n.props.importantForAccessibility === "no-hide-descendants"
      ).length
    ).toBe(3);
    await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  });

  it("o selo diz se está ativada, em verde, ou desativada, apagado", async () => {
    await montar();
    expect(estilo(screen.getByTestId("selo-da-estante-publica"))).toMatchObject({
      borderWidth: borda.fina,
      borderColor: cores.claro.green,
    });
    expect(estilo(screen.getByText("Ativada"))).toMatchObject({
      color: cores.claro.green,
      textTransform: "uppercase",
    });
    await act(async () => fireEvent(interruptor(), "valueChange", false));
    expect(estilo(screen.getByTestId("selo-da-estante-publica")).borderColor).toBe(
      cores.claro.contorno
    );
    expect(estilo(screen.getByText("Desativada")).color).toBe(cores.claro.muted);
  });

  it("a caixa do link só informa: borda fina, e o link continua selecionável", async () => {
    await montar();
    const link = screen.getByLabelText("Link da estante pública");
    expect(link.props.selectable).toBe(true);
    expect(estilo(link)).toMatchObject({
      borderWidth: borda.fina,
      borderColor: cores.claro.contorno,
      backgroundColor: cores.claro.surface2,
    });
  });

  it("o sucesso e a falha vêm no aviso do formulário, e só a falha é alerta", async () => {
    await montar();
    await act(async () => fireEvent(interruptor(), "valueChange", false));
    expect(screen.getByText(FRASES.desligada).props.accessibilityRole).not.toBe("alert");
    expect(screen.getByTestId("aviso-do-formulario")).toBeTruthy();
    mockFalhasDeGravacao.push(SEM_REDE);
    await act(async () => fireEvent(interruptor(), "valueChange", true));
    expect(
      screen.getByText("Sem conexão. Não deu para alterar a estante pública.").props
        .accessibilityRole
    ).toBe("alert");
  });

  it("a leitura que falha vem no aviso, com o alerta", async () => {
    mockFalhasDeLeitura.push(SEM_REDE);
    await montar();
    expect(screen.getByTestId("aviso-do-formulario")).toBeTruthy();
    expect(screen.getByText(/^Sem conexão/).props.accessibilityRole).toBe("alert");
  });

  it("os botões guardam os 48 no próprio toque", async () => {
    await montar();
    const botao = screen.getByRole("button", { name: "Compartilhar" });
    expect(estilo(botao)).toMatchObject({ minHeight: 48 });
    expect(estilo(botao).backgroundColor).toBeUndefined();
    expect(estilo(screen.getByTestId("fundo-de-Compartilhar")).backgroundColor).toBe(
      cores.claro.red
    );
  });
});
