import { fireEvent, render, screen } from "@testing-library/react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { CartaoDaObra } from "@/componentes/CartaoDaObra";
import { BotaoReler, EditarObra, VezesQueLeu, tagsParaGravar } from "@/componentes/FimDaLeitura";
import { ProvedorDeTema } from "@/design/tema";
import { avisoDoAvanco, avisoDoReler, avisoDoSalto } from "@/recursos/estante/avisoDoAvanco";
import type { Obra } from "@/recursos/estante/repositorio";

// `TituloDeSecao` mora em Tela.tsx, que importa o expo-router (ESM que o
// Jest não carrega). O router de mentira só existe para o import.
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const obra = (campos: Partial<Obra> = {}): Obra => ({
  id: "o1",
  name: "Berserk",
  chapter: 370,
  lastChapter: 375,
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
  criadaEm: "2026-01-10T15:00:00.000Z",
  resenha: null,
  resenhaSpoiler: false,
  nota: null,
  notaPublica: false,
  volumes: [],
  temporada: null,
  midiaId: null,
  pubStatus: null,
  atualizadaEm: 0,
  ...campos,
});

describe("o que se diz depois do +", () => {
  const volta = { status: "lendo", finalizacoes: [] };

  it("chegou ao fim: a frase da web, com desfazer", () => {
    expect(avisoDoAvanco(obra(), { capitulo: 375, mudou: true, fim: { volta } })).toEqual({
      texto: '🏁 Chegou ao fim de "Berserk"!',
      volta,
    });
  });

  it("esbarrou no total: o aviso do repositório, sem desfazer", () => {
    expect(avisoDoAvanco(obra(), { capitulo: 375, mudou: false, teto: "Você já está…" })).toEqual({
      texto: "Você já está…",
    });
  });

  it("travada: a saída depende de como terminou", () => {
    const pelosCapitulos = obra({ status: "finalizado", chapter: 375 });
    const aMao = obra({ status: "finalizado", chapter: 10, lastChapter: null });
    const travada = { capitulo: 0, mudou: false, travada: true };
    expect(avisoDoAvanco(pelosCapitulos, travada)?.texto).toMatch(/use Reler.*cap\. novo/);
    expect(avisoDoAvanco(aMao, travada)?.texto).toMatch(/ou mude o status/);
  });

  it("andou e mais nada: silêncio", () => {
    expect(avisoDoAvanco(obra(), { capitulo: 371, mudou: true })).toBeNull();
  });

  it("o salto e o Reler dizem o que aconteceu", () => {
    expect(avisoDoSalto(obra(), 375, volta).texto).toBe(
      '🏁 Chegou ao fim de "Berserk" — progresso em 375.'
    );
    expect(avisoDoReler(obra(), ["2026-10-01T00:00:00.000Z"], volta).texto).toBe(
      '"Berserk" — 2ª vez começando agora.'
    );
  });
});

describe("o aviso com desfazer", () => {
  it("o botão Desfazer só existe quando há o que desfazer", () => {
    const aoDesfazer = jest.fn();
    const aoFechar = jest.fn();
    const { rerender } = comTema(
      <AvisoComDesfazer texto="Fim" aoDesfazer={aoDesfazer} aoFechar={aoFechar} />
    );
    fireEvent.press(screen.getByLabelText("Desfazer"));
    fireEvent.press(screen.getByLabelText("Fechar o aviso"));
    expect(aoDesfazer).toHaveBeenCalledTimes(1);
    expect(aoFechar).toHaveBeenCalledTimes(1);

    rerender(
      <ProvedorDeTema>
        <AvisoComDesfazer texto="Teto" aoFechar={aoFechar} />
      </ProvedorDeTema>
    );
    expect(screen.queryByLabelText("Desfazer")).toBeNull();
  });
});

describe("o card de uma obra finalizada", () => {
  const montar = (o: Obra) => {
    const aoReler = jest.fn();
    comTema(
      <CartaoDaObra
        obra={o}
        aoAbrir={() => {}}
        aoAvancar={() => {}}
        aoReler={aoReler}
        aoFavoritar={() => {}}
      />
    );
    return aoReler;
  };

  it("no lugar do +1, o Reler", () => {
    const aoReler = montar(obra({ status: "finalizado", chapter: 375 }));
    expect(screen.queryByLabelText(/Avançar um/)).toBeNull();
    fireEvent.press(screen.getByLabelText("Reler Berserk do começo"));
    expect(aoReler).toHaveBeenCalledTimes(1);
  });

  it("lendo, o +1 continua lá e o Reler não", () => {
    montar(obra());
    expect(screen.getByLabelText("Avançar um capítulo de Berserk")).toBeTruthy();
    expect(screen.queryByLabelText(/do começo/)).toBeNull();
  });

  it("relida, ganha o selo da vez", () => {
    montar(obra({ releituras: ["2026-05-01T00:00:00.000Z"] }));
    expect(screen.getByText("2ª vez")).toBeTruthy();
  });
});

describe("o verbo vem do tipo", () => {
  it("dorama se revê", () => {
    comTema(<BotaoReler obra={obra({ tipo: "dorama", name: "X" })} aoReler={() => {}} />);
    expect(screen.getByLabelText("Rever X do começo")).toBeTruthy();
  });
});

describe("as vezes que leu", () => {
  it("lida uma vez só, a seção não aparece", () => {
    comTema(<VezesQueLeu obra={obra()} leituras={[]} />);
    expect(screen.queryByText("Quantas vezes você já leu")).toBeNull();
  });

  it("relida, uma linha por vez, a mais recente primeiro, com as datas locais", () => {
    comTema(
      <VezesQueLeu
        obra={obra({
          releituras: ["2026-03-01T15:00:00.000Z"],
          finalizacoes: ["2026-02-20T15:00:00.000Z"],
        })}
        leituras={[]}
      />
    );
    expect(screen.getByText("Quantas vezes você já leu")).toBeTruthy();
    const linhas = screen.getAllByText(/começou/).map((n) => n.props.children.join(""));
    expect(linhas).toEqual([
      "começou em 01/03/2026",
      "começou em 10/01/2026 · terminou em 20/02/2026",
    ]);
  });
});

describe("editar nome, tags e pasta", () => {
  it("salvar fica desligado até mudar alguma coisa", () => {
    const aoSalvar = jest.fn();
    comTema(<EditarObra obra={obra({ tags: ["seinen"] })} aoSalvar={aoSalvar} />);
    const salvar = screen.getByLabelText("Salvar nome, tags e pasta");
    expect(salvar.props.accessibilityState).toEqual({ disabled: true });

    fireEvent.changeText(screen.getByLabelText("Tags, separadas por vírgula"), "seinen, dark");
    fireEvent.press(screen.getByLabelText("Salvar nome, tags e pasta"));
    expect(aoSalvar).toHaveBeenCalledWith({ name: "Berserk", tags: ["seinen", "dark"], serie: "" });
  });

  // A pasta é o único jeito de criar uma pilha pelo app (ADR 0030).
  it("a pasta vem preenchida, e mudar só ela já liga o salvar", () => {
    const aoSalvar = jest.fn();
    comTema(<EditarObra obra={obra({ serie: "Berserk" })} aoSalvar={aoSalvar} />);
    const campo = screen.getByLabelText("Pasta ou coleção");
    expect(campo.props.value).toBe("Berserk");
    fireEvent.changeText(campo, "Berserk  ");
    expect(screen.getByLabelText("Salvar nome, tags e pasta").props.accessibilityState).toEqual({
      disabled: true,
    });
    fireEvent.changeText(campo, "Kentaro Miura");
    fireEvent.press(screen.getByLabelText("Salvar nome, tags e pasta"));
    expect(aoSalvar).toHaveBeenCalledWith({ name: "Berserk", tags: [], serie: "Kentaro Miura" });
  });

  // Editar as tags de uma obra arquivada não pode desarquivá-la sem querer.
  it("a tag reservada não aparece no campo e não se perde ao salvar", () => {
    const aoSalvar = jest.fn();
    comTema(<EditarObra obra={obra({ tags: ["seinen", "_arquivada"] })} aoSalvar={aoSalvar} />);
    expect(screen.getByLabelText("Tags, separadas por vírgula").props.value).toBe("seinen");
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk Deluxe");
    fireEvent.press(screen.getByLabelText("Salvar nome, tags e pasta"));
    expect(aoSalvar).toHaveBeenCalledWith({
      name: "Berserk Deluxe",
      tags: ["seinen", "_arquivada"],
      serie: "",
    });
  });

  it("digitar a tag reservada não arquiva", () => {
    expect(tagsParaGravar({ tags: [] }, "a, _arquivada")).toEqual(["a"]);
  });
});
