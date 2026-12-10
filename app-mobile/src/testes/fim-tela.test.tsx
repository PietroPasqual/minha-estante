import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";

import { AvisoComDesfazer } from "@/componentes/AvisoComDesfazer";
import { CartaoDaObra } from "@/componentes/CartaoDaObra";
import { BotaoReler, VezesQueLeu } from "@/componentes/FimDaLeitura";
import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";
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
  link: null,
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
    expect(screen.getByTestId("faixa-do-aviso").props.style).toMatchObject({
      width: 4,
      backgroundColor: cores.claro.red,
    });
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
    expect(screen.getByText("↺ 2ª vez")).toBeTruthy();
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

describe("o desenho das vezes que leu e do Reler", () => {
  const estilo = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style) as ViewStyle;
  const relendo = (campos: Partial<Obra> = {}) =>
    obra({
      releituras: ["2026-03-01T15:00:00.000Z"],
      finalizacoes: ["2026-02-20T15:00:00.000Z"],
      ...campos,
    });

  it("as linhas ficam num cartão discreto, com a divisória de 1 em linha entre elas", () => {
    comTema(<VezesQueLeu obra={relendo()} leituras={[]} />);
    expect(estilo("linha-da-leitura-2").borderTopWidth).toBe(0);
    expect(estilo("linha-da-leitura-1")).toMatchObject({
      borderTopWidth: borda.fina,
      borderTopColor: cores.claro.linha,
    });
    expect(estilo("linha-da-leitura-1").borderBottomWidth).toBeUndefined();
    let pai = screen.getByTestId("linha-da-leitura-2").parent;
    while (pai && StyleSheet.flatten(pai.props.style)?.borderWidth === undefined) pai = pai.parent;
    expect(StyleSheet.flatten(pai?.props.style)).toMatchObject({
      borderWidth: borda.fina,
      borderColor: cores.claro.contorno,
    });
  });

  it("a leitura em andamento diz que está em andamento, em vermelho", () => {
    comTema(<VezesQueLeu obra={relendo()} leituras={[]} />);
    const marca = within(screen.getByTestId("linha-da-leitura-2")).getByText("Em andamento");
    expect(StyleSheet.flatten(marca.props.style)).toMatchObject({
      color: cores.claro.red,
      textTransform: "uppercase",
    });
    expect(within(screen.getByTestId("linha-da-leitura-1")).queryByText("Em andamento")).toBeNull();
  });

  it("finalizada, nenhuma leitura fica em andamento, mesmo sem a data do fim", () => {
    comTema(<VezesQueLeu obra={relendo({ status: "finalizado" })} leituras={[]} />);
    expect(screen.getByTestId("linha-da-leitura-2")).toBeTruthy();
    expect(screen.queryByText("Em andamento")).toBeNull();
  });

  it("o Reler guarda o 72x44 e a borda, e o fundo do toque fica na peça de dentro", () => {
    comTema(<BotaoReler obra={obra({ status: "finalizado" })} aoReler={() => {}} />);
    expect(
      StyleSheet.flatten(screen.getByLabelText("Reler Berserk do começo").props.style)
    ).toMatchObject({
      minWidth: 72,
      minHeight: 44,
      borderWidth: borda.padrao,
      borderColor: cores.claro.ink,
      overflow: "hidden",
    });
    expect(estilo("fundo-do-reler").backgroundColor).toBe(cores.claro.surface);
  });
});
