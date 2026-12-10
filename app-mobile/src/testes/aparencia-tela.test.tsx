import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Appearance, StyleSheet, Text } from "react-native";

import * as SystemUI from "expo-system-ui";

import { ProvedorDeTema, useTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type { EscolhaDeTema } from "@/nucleo/aparencia";

// ---------- a tela Aparência e o provedor do tema (Passo 12i, ADR 0045) ----------
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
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
jest.mock("expo-system-ui", () => ({
  setBackgroundColorAsync: jest.fn(() => Promise.resolve()),
}));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Aparencia = (
  jest.requireActual("../../app/aparencia") as { default: () => React.ReactElement }
).default;

// O tema que o provedor está dando, escrito na tela para o teste ler.
function Espiao() {
  const { nome, cor } = useTema();
  return <Text testID="espiao">{`${nome} ${cor.paper}`}</Text>;
}

const mockGravar = jest.fn<Promise<void>, [EscolhaDeTema]>();
let setColorScheme: jest.SpyInstance;

function montar(escolhaInicial?: EscolhaDeTema) {
  render(
    <ProvedorDeTema {...(escolhaInicial ? { escolhaInicial } : {})} gravar={mockGravar}>
      <Aparencia />
      <Espiao />
    </ProvedorDeTema>
  );
}

const radio = (nome: string) => screen.getByRole("radio", { name: nome });
const espiao = () => String(screen.getByTestId("espiao").props.children);

beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <Aparencia />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText("Tema")).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockGravar.mockResolvedValue(undefined);
  setColorScheme = jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => {});
});

afterEach(() => setColorScheme.mockRestore());

it("três opções, e a do sistema marcada quando nada foi escolhido", () => {
  montar();
  expect(screen.getAllByRole("radio")).toHaveLength(3);
  expect(radio("Do sistema").props.accessibilityState).toEqual({ checked: true });
  expect(radio("Claro").props.accessibilityState).toEqual({ checked: false });
  expect(radio("Escuro").props.accessibilityState).toEqual({ checked: false });
  expect(setColorScheme).toHaveBeenLastCalledWith("unspecified");
});

// A marcada não fica dita só pela cor da borda: o círculo do rádio tem o
// ponto, e o ponto anda junto com a escolha. É desenho: o leitor de tela
// não o vê (já ouve "marcado").
it("o ponto do rádio fica na marcada, e anda com a escolha", async () => {
  montar("claro");
  const dentro = (nome: string) => within(radio(nome));
  expect(
    dentro("Claro").getByTestId("radio-marcado", { includeHiddenElements: true })
  ).toBeTruthy();
  expect(dentro("Escuro").getByTestId("radio-vazio", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getAllByTestId("radio-marcado", { includeHiddenElements: true })).toHaveLength(1);
  await act(async () => {
    fireEvent.press(radio("Escuro"));
  });
  expect(
    dentro("Escuro").getByTestId("radio-marcado", { includeHiddenElements: true })
  ).toBeTruthy();
  expect(dentro("Claro").getByTestId("radio-vazio", { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId("radio-marcado")).toBeNull();
});

it("a escolha guardada abre marcada, e o tema já vem nela", () => {
  montar("escuro");
  expect(radio("Escuro").props.accessibilityState).toEqual({ checked: true });
  expect(espiao()).toMatch(/^escuro /);
  expect(setColorScheme).toHaveBeenLastCalledWith("dark");
});

it("escolher muda o tema na hora, diz ao sistema e grava no aparelho", async () => {
  montar("claro");
  expect(espiao()).toMatch(/^claro /);
  await act(async () => {
    fireEvent.press(radio("Escuro"));
  });
  expect(espiao()).toMatch(/^escuro /);
  expect(radio("Escuro").props.accessibilityState).toEqual({ checked: true });
  expect(radio("Claro").props.accessibilityState).toEqual({ checked: false });
  expect(setColorScheme).toHaveBeenLastCalledWith("dark");
  expect(mockGravar).toHaveBeenCalledWith("escuro");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("as cores mudam junto com o nome", async () => {
  montar("claro");
  const claro = espiao();
  await act(async () => {
    fireEvent.press(radio("Escuro"));
  });
  expect(espiao()).not.toBe(claro.replace(/^claro/, "escuro"));
});

it("voltar ao do sistema devolve a decisão ao celular", async () => {
  montar("escuro");
  await act(async () => {
    fireEvent.press(radio("Do sistema"));
  });
  expect(setColorScheme).toHaveBeenLastCalledWith("unspecified");
  expect(mockGravar).toHaveBeenCalledWith("sistema");
});

it("tocar na que já está marcada não grava de novo", async () => {
  montar("claro");
  await act(async () => {
    fireEvent.press(radio("Claro"));
  });
  expect(mockGravar).not.toHaveBeenCalled();
});

it("a gravação que falha é dita: o tema mudou, mas não ficou guardado", async () => {
  mockGravar.mockRejectedValueOnce(new Error("disco"));
  montar("claro");
  await act(async () => {
    fireEvent.press(radio("Escuro"));
  });
  await waitFor(() =>
    expect(screen.getByRole("alert").props.children).toBe(
      "O tema mudou, mas não deu para guardar a escolha neste aparelho: ao reabrir, o app volta ao tema anterior."
    )
  );
  expect(espiao()).toMatch(/^escuro /);
  expect(mockAviso).toHaveBeenCalledWith(
    "não deu para guardar a escolha do tema",
    expect.any(Error)
  );
  // e a próxima escolha que dá certo apaga o aviso
  await act(async () => {
    fireEvent.press(radio("Do sistema"));
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

// A janela nativa acompanha o papel do tema (ADR 0071): sem isso, o branco
// ou o cinza do Android aparecem numa transição ou atrás do teclado.
it("o fundo da janela vai para o papel do tema, e acompanha a troca", async () => {
  const pintar = jest.mocked(SystemUI.setBackgroundColorAsync);
  pintar.mockClear();
  montar("claro");
  await waitFor(() => expect(pintar).toHaveBeenLastCalledWith(cores.claro.paper));
  await act(async () => {
    fireEvent.press(radio("Escuro"));
  });
  await waitFor(() => expect(pintar).toHaveBeenLastCalledWith(cores.escuro.paper));
});

it("a janela que não pôde ser pintada é dita no log, e o tema segue", async () => {
  jest.mocked(SystemUI.setBackgroundColorAsync).mockRejectedValueOnce(new Error("sem janela"));
  montar("escuro");
  await waitFor(() =>
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para pintar o fundo da janela",
      expect.any(Error)
    )
  );
  expect(espiao()).toMatch(/^escuro /);
});

it("diz que a escolha é deste aparelho", () => {
  montar();
  expect(screen.getByText(/^A escolha fica neste aparelho/)).toBeTruthy();
});

it("sem quem grave (os testes das outras telas), o provedor funciona do mesmo jeito", async () => {
  render(
    <ProvedorDeTema>
      <Aparencia />
      <Espiao />
    </ProvedorDeTema>
  );
  await act(async () => {
    fireEvent.press(radio("Escuro"));
  });
  expect(espiao()).toMatch(/^escuro /);
  expect(screen.queryByRole("alert")).toBeNull();
});

describe("a miniatura de cada tema", () => {
  const meia = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
  const fundo = (id: string) => StyleSheet.flatten(meia(id).props.style).backgroundColor;

  it("Claro e Escuro mostram as próprias cores, seja qual for o tema do app", () => {
    for (const tema of ["claro", "escuro"] as const) {
      montar(tema);
      expect(fundo("miniatura-claro-claro")).toBe(cores.claro.paper);
      expect(
        screen.queryByTestId("miniatura-claro-escuro", { includeHiddenElements: true })
      ).toBeNull();
      expect(fundo("miniatura-escuro-escuro")).toBe(cores.escuro.paper);
      expect(
        screen.queryByTestId("miniatura-escuro-claro", { includeHiddenElements: true })
      ).toBeNull();
      screen.unmount();
    }
  });

  it("Do sistema mostra as duas metades com uma linha no meio", () => {
    montar();
    expect(fundo("miniatura-sistema-claro")).toBe(cores.claro.paper);
    expect(fundo("miniatura-sistema-escuro")).toBe(cores.escuro.paper);
    expect(meia("miniatura-sistema-divisa")).toBeTruthy();
  });

  it("a faixa de cima é o vermelho de cada tema", () => {
    montar("claro");
    const faixa = (id: string) => {
      const primeira = meia(id).children[0];
      return !primeira || typeof primeira === "string"
        ? {}
        : StyleSheet.flatten(primeira.props.style);
    };
    expect(faixa("miniatura-claro-claro")).toMatchObject({
      height: 6,
      backgroundColor: cores.claro.red,
    });
    expect(faixa("miniatura-escuro-escuro")).toMatchObject({
      height: 6,
      backgroundColor: cores.escuro.red,
    });
  });

  it("a miniatura fica fora do leitor de tela, e o cartão guarda os 56 e o papel de rádio", () => {
    montar();
    expect(screen.queryByTestId("miniatura-claro")).toBeNull();
    expect(meia("miniatura-claro")).toBeTruthy();
    expect(StyleSheet.flatten(radio("Claro").props.style)).toMatchObject({
      minHeight: 56,
      overflow: "hidden",
    });
  });
});
