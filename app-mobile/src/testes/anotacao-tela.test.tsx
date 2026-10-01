import { fireEvent, render, screen } from "@testing-library/react-native";

import { EditarAnotacao, EditarResenha } from "@/componentes/AnotacaoEResenha";
import { ProvedorDeTema } from "@/design/tema";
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
