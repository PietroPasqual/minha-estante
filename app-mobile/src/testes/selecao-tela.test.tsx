import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text } from "react-native";

import { BarraDeSelecao, Marcavel } from "@/componentes/BarraDeSelecao";
import { CartaoDaObra, CartaoDeGrade } from "@/componentes/CartaoDaObra";
import { CartaoDePasta, PastaDeGrade } from "@/componentes/CartaoDePasta";
import { Lombada } from "@/componentes/Lombada";
import { ProvedorDeTema } from "@/design/tema";
import {
  ALVO_MINIMO,
  borda,
  cores,
  ORDEM_DOS_STATUS,
  status as tokensDeStatus,
} from "@/design/tokens";
import { TAG_ARQUIVO } from "@/nucleo/filtros";
import { membrosDaPasta } from "@/nucleo/pastas";
import { avisoDoArquivo, avisoDoLote } from "@/recursos/estante/avisoDoAvanco";
import type { Obra } from "@/recursos/estante/repositorio";

// O card importa o `BotaoReler`, que importa Tela.tsx e com ela o
// expo-router — ESM que o Jest não carrega. O router de mentira só existe
// para o import.
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const obra = (campos: Partial<Obra> = {}): Obra => ({
  id: "o1",
  name: "Berserk",
  chapter: 10,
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

// ---------- a pasta (ADR 0030) ----------
describe("o card da pasta", () => {
  const membros = [
    obra({ id: "a", name: "Fate/Zero", chapter: 25, tipo: "anime" }),
    obra({ id: "b", name: "Fate/stay night", chapter: 12, tipo: "anime" }),
    obra({ id: "c", name: "Fate/Apocrypha", chapter: 0 }),
    obra({ id: "d", name: "Fate/strange Fake", chapter: 7 }),
  ];

  it("diz o que abre e quantas obras tem, e abre", () => {
    const aoAbrir = jest.fn();
    comTema(<CartaoDePasta serie="Fate" membros={membros} aoAbrir={aoAbrir} />);
    fireEvent.press(screen.getByLabelText("Abrir pasta Fate com 4 obras"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
    // o quanto já leu, separado por unidade
    expect(screen.getByText("4 obras · 7 cap. · 37 ep.")).toBeTruthy();
  });

  // O "+1" repetiria a contagem que o nome do botão já diz.
  it("o '+N' das capas que o leque não mostra fica fora do leitor de tela", () => {
    comTema(<CartaoDePasta serie="Fate" membros={membros} aoAbrir={() => {}} />);
    expect(screen.queryByText("+1")).toBeNull();
    expect(screen.getByText("+1", { includeHiddenElements: true })).toBeTruthy();
  });

  it("com três ou menos, não há '+N'", () => {
    comTema(<CartaoDePasta serie="Fate" membros={membros.slice(0, 3)} aoAbrir={() => {}} />);
    expect(screen.queryByText(/^\+\d/, { includeHiddenElements: true })).toBeNull();
  });

  it("na grade, o mesmo alvo com o mesmo nome", () => {
    const aoAbrir = jest.fn();
    comTema(<PastaDeGrade serie="Fate" membros={membros} largura={100} aoAbrir={aoAbrir} />);
    fireEvent.press(screen.getByLabelText("Abrir pasta Fate com 4 obras"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });

  const estilo = (id: string) =>
    StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

  it("cada capa do leque tem um recorte na cor do cartão e desce um degrau", () => {
    comTema(<CartaoDePasta serie="Fate" membros={membros} aoAbrir={() => {}} />);
    for (const i of [0, 1, 2]) {
      expect(estilo(`capa-do-leque-${i}`)).toMatchObject({
        top: i * 2,
        borderWidth: borda.padrao,
        borderColor: cores.claro.surface,
      });
    }
    const leque = screen.getByTestId("capa-do-leque-0").parent?.parent;
    const caixa = StyleSheet.flatten(leque?.props.style);
    expect(caixa).toMatchObject({ width: 44 + 2 * Math.round(44 * 0.18), height: 60 + 4 });
  });

  it("na grade, o recorte é na cor do papel", () => {
    comTema(<PastaDeGrade serie="Fate" membros={membros} largura={100} aoAbrir={() => {}} />);
    expect(estilo("capa-do-leque-1").borderColor).toBe(cores.claro.paper);
    expect(estilo("mais-do-leque").borderColor).toBe(cores.claro.paper);
  });

  it("o '+N' vem invertido, na tinta com a letra no papel", () => {
    comTema(<CartaoDePasta serie="Fate" membros={membros} aoAbrir={() => {}} />);
    expect(estilo("mais-do-leque")).toMatchObject({
      backgroundColor: cores.claro.ink,
      borderColor: cores.claro.surface,
    });
    expect(
      StyleSheet.flatten(screen.getByText("+1", { includeHiddenElements: true }).props.style)
    ).toMatchObject({ color: cores.claro.paper });
  });

  it("na lista, uma seta diz que a pasta abre, e o fundo do toque fica na peça de dentro", () => {
    comTema(<CartaoDePasta serie="Fate" membros={membros} aoAbrir={() => {}} />);
    expect(screen.getByTestId("seta-da-pasta", { includeHiddenElements: true })).toBeTruthy();
    expect(estilo("fundo-da-pasta")).toMatchObject({
      flexDirection: "row",
      backgroundColor: "transparent",
    });
  });

  it("na grade, a resposta ao toque fica na peça de dentro", () => {
    comTema(<PastaDeGrade serie="Fate" membros={membros} largura={100} aoAbrir={() => {}} />);
    expect(estilo("conteudo-da-pasta-de-grade")).toMatchObject({ opacity: 1 });
    expect(
      StyleSheet.flatten(screen.getByLabelText("Abrir pasta Fate com 4 obras").props.style)
    ).toMatchObject({ width: 100 });
  });
});

describe("dentro da pasta", () => {
  const todas = [
    obra({ id: "z", name: "Zeta", serie: "S" }),
    obra({ id: "a", name: "Álbum", serie: "S" }),
    obra({ id: "b", name: "Beta", serie: "S", tags: [TAG_ARQUIVO] }),
    obra({ id: "x", name: "Fora", serie: "Outra" }),
  ];

  it("só as obras dela, de A a Z, e obedecendo o arquivo", () => {
    expect(membrosDaPasta(todas, "S", false).map((o) => o.id)).toEqual(["a", "z"]);
    expect(membrosDaPasta(todas, "S", true).map((o) => o.id)).toEqual(["b"]);
  });
});

// ---------- os volumes no card ----------
describe("o card com volume e temporada", () => {
  const mapa = [
    { v: 1, de: 1, ate: 4 },
    { v: 2, de: 5, ate: 12 },
  ];
  const montar = (o: Obra) =>
    comTema(
      <CartaoDaObra
        obra={o}
        aoAbrir={() => {}}
        aoAvancar={() => {}}
        aoReler={() => {}}
        aoFavoritar={() => {}}
      />
    );

  it("o selo diz o volume do capítulo atual", () => {
    montar(obra({ volumes: mapa }));
    expect(screen.getByText("vol. 2")).toBeTruthy();
  });

  it("a temporada entra na frente do progresso, e o selo some", () => {
    montar(obra({ tipo: "serie", volumes: mapa, temporada: 2, lastChapter: 24 }));
    expect(screen.getByLabelText("Abrir Berserk, Vendo, T2 · 10 de 24 ep.")).toBeTruthy();
    expect(screen.queryByText(/^T\d$/)).toBeNull();
  });
});

// ---------- a seleção ----------
describe("segurar começa a seleção", () => {
  it("no card da lista, na grade e na lombada", () => {
    const aoSegurar = jest.fn();
    const o = obra();
    comTema(
      <>
        <CartaoDaObra
          obra={o}
          aoAbrir={() => {}}
          aoAvancar={() => {}}
          aoReler={() => {}}
          aoFavoritar={() => {}}
          aoSegurar={aoSegurar}
        />
        <CartaoDeGrade
          obra={{ ...o, name: "Grade" }}
          largura={100}
          aoAbrir={() => {}}
          aoFavoritar={() => {}}
          aoSegurar={aoSegurar}
        />
        <Lombada obra={{ ...o, name: "Lombada" }} aoAbrir={() => {}} aoSegurar={aoSegurar} />
      </>
    );
    fireEvent(screen.getByLabelText("Abrir Berserk, Lendo, 10 de 375 cap."), "longPress");
    fireEvent(screen.getByLabelText("Abrir Grade, Lendo, 10 de 375 cap."), "longPress");
    fireEvent(screen.getByLabelText("Lombada, Lendo"), "longPress");
    expect(aoSegurar).toHaveBeenCalledTimes(3);
  });

  // Segurar a estrela não seleciona: é outro alvo, como na web.
  it("segurar a estrela não seleciona", () => {
    const aoSegurar = jest.fn();
    comTema(
      <CartaoDaObra
        obra={obra()}
        aoAbrir={() => {}}
        aoAvancar={() => {}}
        aoReler={() => {}}
        aoFavoritar={() => {}}
        aoSegurar={aoSegurar}
      />
    );
    fireEvent(screen.getByLabelText("Favoritar Berserk"), "longPress");
    expect(aoSegurar).not.toHaveBeenCalled();
  });
});

describe("o card enquanto se seleciona", () => {
  it("vira uma caixa de marcar com o nome da obra, e o de dentro sai do leitor de tela", () => {
    const aoAlternar = jest.fn();
    const { rerender } = comTema(
      <Marcavel nome="Berserk" marcada={false} aoAlternar={aoAlternar}>
        <Text accessibilityRole="button">Abrir Berserk</Text>
      </Marcavel>
    );
    const caixa = screen.getByRole("checkbox", { name: "Berserk" });
    expect(caixa.props.accessibilityState).toEqual({ checked: false });
    expect(screen.queryByRole("button", { name: "Abrir Berserk" })).toBeNull();
    fireEvent.press(caixa);
    expect(aoAlternar).toHaveBeenCalledTimes(1);

    rerender(
      <ProvedorDeTema>
        <Marcavel nome="Berserk" marcada aoAlternar={aoAlternar}>
          <Text>Abrir Berserk</Text>
        </Marcavel>
      </ProvedorDeTema>
    );
    expect(screen.getByRole("checkbox", { name: "Berserk" }).props.accessibilityState).toEqual({
      checked: true,
    });
  });
});

describe("a marcação no próprio cartão", () => {
  const lista = (marcacao?: boolean, campos: Partial<Obra> = {}) =>
    comTema(
      <CartaoDaObra
        obra={obra(campos)}
        aoAbrir={() => {}}
        aoAvancar={() => {}}
        aoReler={() => {}}
        aoFavoritar={() => {}}
        marcacao={marcacao}
      />
    );
  const bordaDe = (no: ReturnType<typeof screen.getByTestId>) => {
    let atual = no.parent;
    while (atual && StyleSheet.flatten(atual.props.style)?.borderWidth === undefined) {
      atual = atual.parent;
    }
    return StyleSheet.flatten(atual?.props.style);
  };

  it("fora da seleção, a estrela e o +1 continuam e não há caixa", () => {
    lista();
    expect(screen.getByLabelText("Favoritar Berserk")).toBeTruthy();
    expect(screen.queryByTestId("caixa-de-marcar", { includeHiddenElements: true })).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId("acao-do-cartao").props.style).opacity).toBe(1);
  });

  it("na seleção, a caixa toma o lugar da estrela e o +1 some sem mexer na altura", () => {
    lista(false);
    expect(screen.queryByLabelText("Favoritar Berserk")).toBeNull();
    expect(screen.getByTestId("caixa-de-marcar", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("✓", { includeHiddenElements: true })).toBeNull();
    const acao = screen.getByTestId("acao-do-cartao");
    expect(StyleSheet.flatten(acao.props.style).opacity).toBe(0);
    expect(acao.props.pointerEvents).toBe("none");
    expect(screen.queryByTestId("borda-da-marcacao")).toBeNull();
    expect(
      bordaDe(screen.getByTestId("faixa-do-status", { includeHiddenElements: true }))
    ).toMatchObject({
      borderColor: cores.claro.ink,
    });
  });

  it("marcada, a borda do próprio cartão vira vermelha e a caixa ganha o ✓", () => {
    lista(true);
    expect(screen.getByText("✓", { includeHiddenElements: true })).toBeTruthy();
    expect(
      StyleSheet.flatten(
        screen.getByTestId("caixa-de-marcar", { includeHiddenElements: true }).props.style
      )
    ).toMatchObject({
      width: 28,
      height: 28,
      backgroundColor: cores.claro.red,
    });
    expect(
      bordaDe(screen.getByTestId("faixa-do-status", { includeHiddenElements: true }))
    ).toMatchObject({
      borderColor: cores.claro.red,
    });
    expect(StyleSheet.flatten(screen.getByTestId("borda-da-marcacao").props.style)).toMatchObject({
      top: 0,
      left: 0,
      borderColor: cores.claro.red,
    });
  });

  it("na grade, a caixa fica no lugar da estrela e a capa marcada ganha a borda vermelha", () => {
    const { rerender } = comTema(
      <CartaoDeGrade
        obra={obra()}
        largura={100}
        aoAbrir={() => {}}
        aoFavoritar={() => {}}
        marcacao={false}
      />
    );
    expect(screen.queryByLabelText("Favoritar Berserk")).toBeNull();
    expect(screen.getByTestId("caixa-de-marcar", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId("borda-da-marcacao")).toBeNull();
    rerender(
      <ProvedorDeTema>
        <CartaoDeGrade
          obra={obra()}
          largura={100}
          aoAbrir={() => {}}
          aoFavoritar={() => {}}
          marcacao
        />
      </ProvedorDeTema>
    );
    expect(screen.getByText("✓", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("borda-da-marcacao")).toBeTruthy();
  });

  it("na lombada, a caixa fica no alto e o nome encurta para não passar por baixo dela", () => {
    const { rerender } = comTema(<Lombada obra={obra()} aoAbrir={() => {}} />);
    const largo = StyleSheet.flatten(
      screen.getByText("Berserk", { includeHiddenElements: true }).parent?.parent?.props.style
    ).width;
    expect(screen.queryByTestId("caixa-de-marcar", { includeHiddenElements: true })).toBeNull();
    rerender(
      <ProvedorDeTema>
        <Lombada obra={obra()} aoAbrir={() => {}} marcacao />
      </ProvedorDeTema>
    );
    expect(screen.getByText("✓", { includeHiddenElements: true })).toBeTruthy();
    expect(
      StyleSheet.flatten(
        screen.getByText("Berserk", { includeHiddenElements: true }).parent?.parent?.props.style
      ).width
    ).toBeLessThan(largo);
    expect(screen.getByTestId("borda-da-marcacao")).toBeTruthy();
  });

  it("o invólucro da seleção não apaga o cartão", () => {
    comTema(
      <Marcavel nome="Berserk" marcada={false} aoAlternar={() => {}}>
        <Text>Berserk</Text>
      </Marcavel>
    );
    const caixa = screen.getByRole("checkbox", { name: "Berserk" });
    const dentro = caixa.findAll((n) => n.props.pointerEvents === "none")[0];
    expect(dentro).toBeTruthy();
    expect(StyleSheet.flatten(dentro?.props.style)?.opacity).toBeUndefined();
  });
});

describe("a barra de seleção", () => {
  const montar = (marcadas: number) => {
    const f = {
      aoMudarStatus: jest.fn(),
      aoFavoritar: jest.fn(),
      aoArquivar: jest.fn(),
      aoCancelar: jest.fn(),
    };
    comTema(<BarraDeSelecao marcadas={marcadas} {...f} />);
    return f;
  };

  it("sem nada marcado, ensina e deixa as ações desligadas", () => {
    const f = montar(0);
    expect(screen.getByText("Toque nas obras para marcar")).toBeTruthy();
    const mover = screen.getByLabelText("Mover para Finalizado");
    expect(mover.props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(mover);
    expect(f.aoMudarStatus).not.toHaveBeenCalled();
  });

  it("com obras marcadas, cada ação chama a sua", () => {
    const f = montar(2);
    expect(screen.getByText(/obras marcadas/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Mover para Finalizado"));
    fireEvent.press(screen.getByLabelText("Mover para Fila"));
    fireEvent.press(screen.getByLabelText("Favoritar"));
    fireEvent.press(screen.getByLabelText("Arquivar"));
    expect(f.aoMudarStatus.mock.calls).toEqual([["finalizado"], ["comecar"]]);
    expect(f.aoFavoritar).toHaveBeenCalledTimes(1);
    expect(f.aoArquivar).toHaveBeenCalledTimes(1);
  });

  it("os status são só texto, e um divisor separa os status do resto", () => {
    montar(1);
    for (const nome of ORDEM_DOS_STATUS) {
      const rotulo = tokensDeStatus[nome].rotulo;
      const botao = screen.getByLabelText(`Mover para ${rotulo}`);
      expect(StyleSheet.flatten(botao.props.style).minHeight).toBeGreaterThanOrEqual(
        ALVO_MINIMO.ios
      );
      expect(screen.queryByTestId(`ponto-${rotulo}`)).toBeNull();
    }
    expect(screen.getByTestId("divisor-da-selecao")).toBeTruthy();
  });

  it("uma marcada fala no singular", () => {
    montar(1);
    expect(screen.getByText(/obra marcada/)).toBeTruthy();
  });

  // O ✕ da web foi lido como exclusão em lote: aqui ele diz o que faz.
  it("cancelar diz que sai da seleção, e está sempre ligado", () => {
    const f = montar(0);
    fireEvent.press(screen.getByLabelText("Sair da seleção"));
    expect(f.aoCancelar).toHaveBeenCalledTimes(1);
  });
});

describe("o que se diz depois do lote", () => {
  const volta = { status: "lendo", finalizacoes: [], chapter: 3 };

  it("as frases da web", () => {
    expect(avisoDoLote({ feitas: 1, barradas: 0, voltas: [] })).toEqual({
      texto: "1 obra atualizada.",
    });
    expect(avisoDoLote({ feitas: 3, barradas: 2, voltas: [] })?.texto).toBe(
      "3 obras atualizadas — 2 já no fim ficaram de fora."
    );
    expect(avisoDoLote({ feitas: 0, barradas: 1, voltas: [] })?.texto).toBe(
      "A obra chegou ao fim — use Reler para começar de novo."
    );
    expect(avisoDoLote({ feitas: 0, barradas: 4, voltas: [] })?.texto).toBe(
      "As 4 obras chegaram ao fim — use Reler para começar de novo."
    );
    expect(avisoDoLote({ feitas: 0, barradas: 0, voltas: [] })).toBeNull();
  });

  it("o desfazer vem junto quando alguma saltou até o total", () => {
    expect(avisoDoLote({ feitas: 2, barradas: 0, voltas: [{ id: "a", volta }] })).toEqual({
      texto: "2 obras atualizadas.",
      voltas: [{ id: "a", volta }],
    });
  });

  it("o arquivo conta só o que arquivou, e diz por que alguma ficou de fora", () => {
    expect(avisoDoArquivo({ arquivadas: 1, semEspaco: 0 })).toBe("1 obra arquivada.");
    expect(avisoDoArquivo({ arquivadas: 3, semEspaco: 0 })).toBe("3 obras arquivadas.");
    expect(avisoDoArquivo({ arquivadas: 0, semEspaco: 0 })).toBe(
      "Essas obras já estavam arquivadas."
    );
    expect(avisoDoArquivo({ arquivadas: 2, semEspaco: 1 })).toBe(
      "2 obras arquivadas — 1 já tem 30 tags, e a do arquivo não cabe."
    );
    expect(avisoDoArquivo({ arquivadas: 0, semEspaco: 2 })).toBe(
      "Nenhuma obra arquivada: 2 já têm 30 tags, e a do arquivo não cabe."
    );
  });
});
