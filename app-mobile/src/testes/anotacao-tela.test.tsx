import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { EditarAnotacao, EditarResenha } from "@/componentes/AnotacaoEResenha";
import { ProvedorDeTema } from "@/design/tema";
import { cores, familias } from "@/design/tokens";
import { LIMITE_RESENHA } from "@/nucleo/resenha";
import type { Obra } from "@/recursos/estante/repositorio";

// `TituloDeSecao` mora em Tela.tsx, que importa o expo-router (ESM que o
// Jest não carrega). O router de mentira só existe para o import.
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const obra = (campos: Partial<Obra> = {}): Obra => ({
  id: "o1",
  name: "Berserk",
  chapter: 1,
  lastChapter: null,
  status: "lendo",
  tipo: "manga",
  coverUrl: null,
  favorite: false,
  rating: null,
  tags: [],
  serie: null,
  primeiroCapitulo: null,
  releituras: [],
  finalizacoes: [],
  criadaEm: null,
  resenha: null,
  resenhaSpoiler: false,
  nota: null,
  notaPublica: false,
  volumes: [],
  temporada: null,
  midiaId: null,
  pubStatus: null,
  link: null,
  atualizadaEm: 0,
  ...campos,
});

const MARCA = "Mostrar esta anotação no meu perfil";

describe("a anotação", () => {
  it("sem texto, não há marca de perfil para oferecer", () => {
    comTema(<EditarAnotacao obra={obra()} aoSalvar={() => {}} />);
    expect(screen.queryByLabelText(MARCA)).toBeNull();
  });

  it("com texto, a marca aparece desmarcada — o padrão é privado", () => {
    const aoSalvar = jest.fn();
    comTema(<EditarAnotacao obra={obra()} aoSalvar={aoSalvar} />);
    fireEvent.changeText(screen.getByLabelText("Anotações sobre a obra"), "só minha");
    expect(screen.getByLabelText(MARCA).props.accessibilityState).toEqual({ checked: false });
    fireEvent.press(screen.getByLabelText("Salvar anotação"));
    expect(aoSalvar).toHaveBeenCalledWith("só minha", false);
  });

  it("marcar e salvar publica; o rótulo diz quem passa a ler", () => {
    const aoSalvar = jest.fn();
    comTema(<EditarAnotacao obra={obra()} aoSalvar={aoSalvar} />);
    fireEvent.changeText(screen.getByLabelText("Anotações sobre a obra"), "para o perfil");
    fireEvent.press(screen.getByLabelText(MARCA));
    expect(screen.getByLabelText(MARCA).props.accessibilityHint).toMatch(/passa a ler/);
    fireEvent.press(screen.getByLabelText("Salvar anotação"));
    expect(aoSalvar).toHaveBeenCalledWith("para o perfil", true);
  });

  it("apagar o texto oferece apagar a anotação, e a marca não vai junto", () => {
    const aoSalvar = jest.fn();
    comTema(
      <EditarAnotacao obra={obra({ nota: "velha", notaPublica: true })} aoSalvar={aoSalvar} />
    );
    fireEvent.changeText(screen.getByLabelText("Anotações sobre a obra"), "");
    fireEvent.press(screen.getByLabelText("Apagar anotação"));
    expect(aoSalvar).toHaveBeenCalledWith("", false);
  });

  it("salvar fica desligado até mudar alguma coisa", () => {
    comTema(<EditarAnotacao obra={obra({ nota: "igual" })} aoSalvar={() => {}} />);
    expect(screen.getByLabelText("Salvar anotação").props.accessibilityState).toEqual({
      disabled: true,
    });
  });
});

describe("a resenha", () => {
  it("conta os caracteres e salva com o spoiler", () => {
    const aoSalvar = jest.fn();
    comTema(<EditarResenha obra={obra()} aoSalvar={aoSalvar} />);
    fireEvent.changeText(screen.getByLabelText("Sua resenha"), "Linda.");
    expect(screen.getByText("6/2000")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Contém spoiler"));
    fireEvent.press(screen.getByLabelText("Salvar resenha"));
    expect(aoSalvar).toHaveBeenCalledWith("Linda.", true);
  });

  it.each([
    ["vazia", "   "],
    ["acima do teto", "x".repeat(2001)],
  ])("%s não se salva", (_nome, texto) => {
    comTema(<EditarResenha obra={obra()} aoSalvar={() => {}} />);
    fireEvent.changeText(screen.getByLabelText("Sua resenha"), texto);
    expect(screen.getByLabelText("Salvar resenha").props.accessibilityState).toEqual({
      disabled: true,
    });
  });
});

describe("o desenho dos campos da anotação e da resenha", () => {
  it("a anotação mostra um exemplo e fica vermelha com o foco", () => {
    comTema(<EditarAnotacao obra={obra()} aoSalvar={() => {}} />);
    const campo = screen.getByLabelText("Anotações sobre a obra");
    expect(campo.props.placeholder).toBe("Onde parou, uma citação, uma teoria…");
    expect(campo.props.placeholderTextColor).toBe(cores.claro.muted);
    expect(StyleSheet.flatten(campo.props.style).borderColor).toBe(cores.claro.ink);
    fireEvent(campo, "focus");
    expect(
      StyleSheet.flatten(screen.getByLabelText("Anotações sobre a obra").props.style).borderColor
    ).toBe(cores.claro.red);
    fireEvent(screen.getByLabelText("Anotações sobre a obra"), "blur");
    expect(
      StyleSheet.flatten(screen.getByLabelText("Anotações sobre a obra").props.style).borderColor
    ).toBe(cores.claro.ink);
  });

  it("a resenha mostra um exemplo que não promete o feed, e fica vermelha com o foco", () => {
    comTema(<EditarResenha obra={obra()} aoSalvar={() => {}} />);
    const campo = screen.getByLabelText("Sua resenha");
    expect(campo.props.placeholder).toBe("O que você achou desta obra?");
    fireEvent(campo, "focus");
    expect(StyleSheet.flatten(screen.getByLabelText("Sua resenha").props.style).borderColor).toBe(
      cores.claro.red
    );
  });

  it("o contador avisa aos 80% e fica vermelho depois do limite", () => {
    comTema(<EditarResenha obra={obra()} aoSalvar={() => {}} />);
    const estilo = (n: number) =>
      StyleSheet.flatten(screen.getByLabelText(`${n} de ${LIMITE_RESENHA} caracteres`).props.style);
    const perto = Math.floor(LIMITE_RESENHA * 0.8);

    fireEvent.changeText(screen.getByLabelText("Sua resenha"), "a".repeat(perto - 1));
    expect(estilo(perto - 1)).toMatchObject({
      color: cores.claro.muted,
      fontFamily: familias.corpo,
    });

    fireEvent.changeText(screen.getByLabelText("Sua resenha"), "a".repeat(perto));
    expect(estilo(perto)).toMatchObject({
      color: cores.claro.badgeRatingInk,
      fontFamily: familias.corpoBold,
    });

    fireEvent.changeText(screen.getByLabelText("Sua resenha"), "a".repeat(LIMITE_RESENHA + 1));
    expect(estilo(LIMITE_RESENHA + 1)).toMatchObject({
      color: cores.claro.red,
      fontFamily: familias.corpoBold,
    });
    expect(StyleSheet.flatten(screen.getByLabelText("Sua resenha").props.style).borderColor).toBe(
      cores.claro.red
    );
  });

  it("o Salvar e a marca guardam o alvo de 44 no botão, e o fundo numa peça de dentro", () => {
    comTema(<EditarResenha obra={obra()} aoSalvar={() => {}} />);
    for (const nome of ["Salvar resenha", "Contém spoiler"]) {
      const botao = screen.getByLabelText(nome);
      expect(StyleSheet.flatten(botao.props.style)).toMatchObject({
        minHeight: 44,
        overflow: "hidden",
      });
    }
    expect(StyleSheet.flatten(screen.getByTestId("fundo-do-salvar").props.style)).toMatchObject({
      backgroundColor: cores.claro.disabledBg,
      opacity: 1,
    });
    expect(StyleSheet.flatten(screen.getByTestId("fundo-da-marca").props.style)).toMatchObject({
      backgroundColor: "transparent",
    });
  });
});
