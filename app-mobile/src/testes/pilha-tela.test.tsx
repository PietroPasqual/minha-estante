import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import {
  CarrosselDeLombadas,
  CartaoDaSessao,
  PrimeiroUso,
  UltimosProgressos,
} from "@/componentes/CartoesDaPilha";
import { ProvedorDeTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { cores } from "@/design/tokens";
import { criarSessaoLeitura, criarTimer, pausarTimer } from "@/nucleo/sessaoLeitura";
import type { Obra } from "@/recursos/estante/repositorio";
import { relogioAnda, resumoDaSessao } from "@/recursos/sessao/resumo";

// Os cartões não navegam (recebem a ação por propriedade), mas o
// `TituloDeSecao` mora em Tela.tsx, que importa o expo-router — e o Jest
// não carrega o ESM dele. O router de mentira só existe para o import
// (o babel-jest eleva o `jest.mock` para antes dos imports).
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const obra = (id: string, name: string, status: Obra["status"] = "lendo"): Obra => ({
  id,
  name,
  chapter: 10,
  lastChapter: null,
  status,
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
});

// ---------- o aceite do Passo 8 ----------
// "Abrir o app e voltar a ler leva no máximo dois toques." A Pilha é a
// primeira tela (rota `index`); com uma sessão em andamento, o card é o
// toque, e diz o tempo que falta antes de ser tocado.
describe("o card da sessão", () => {
  const sessao = {
    ...criarSessaoLeitura("o1", 0, "u1"),
    limiteLeitura: criarTimer(25, 0)!,
  };

  it("diz a obra e o tempo que falta, e um toque volta a ler", () => {
    const aoAbrir = jest.fn();
    comTema(
      <CartaoDaSessao obra="Berserk" resumo={resumoDaSessao(sessao, 60_000)} aoAbrir={aoAbrir} />
    );
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.getByText("24:00")).toBeTruthy();
    const card = screen.getByLabelText(
      "Sessão de leitura. Berserk. Lendo. Leitura: 24:00. Toque para voltar a ler"
    );
    fireEvent.press(card);
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });

  it("sem obra, diz que é só o cronômetro", () => {
    comTema(<CartaoDaSessao obra={null} resumo={resumoDaSessao(sessao, 0)} aoAbrir={() => {}} />);
    expect(screen.getByText("Sessão só com o cronômetro")).toBeTruthy();
  });

  // ---------- sem alarme, o relógio da sessão ----------
  // A sessão sem cronômetro não parece parada: o card mostra há quanto
  // tempo se lê, o mesmo número do topo da aba Ler (ADR 0085).
  it("sem cronômetro ligado, mostra o relógio da sessão", () => {
    const aberta = criarSessaoLeitura("o1", 0, "u1");
    comTema(
      <CartaoDaSessao
        obra="Berserk"
        resumo={resumoDaSessao(aberta, (18 * 60 + 42) * 1000)}
        aoAbrir={() => {}}
      />
    );
    expect(screen.getByText("18:42")).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Sessão de leitura. Berserk. Lendo. Tempo de sessão: 18:42. Toque para voltar a ler"
      )
    ).toBeTruthy();
  });

  it("a sessão pausada mostra o relógio parado, apagado", () => {
    const pausada = {
      ...criarSessaoLeitura("o1", 0, "u1"),
      estado: "pausado" as const,
      pausadaSessaoEm: 60_000,
    };
    comTema(
      <CartaoDaSessao obra="Berserk" resumo={resumoDaSessao(pausada, 600_000)} aoAbrir={() => {}} />
    );
    const relogio = screen.getByText("01:00");
    expect(StyleSheet.flatten(relogio.props.style).color).toBe(cores.claro.muted);
  });
});

describe("o quadro do relógio diz se a sessão corre", () => {
  const fundoDoQuadro = () => {
    const quadro = screen.getByTestId("quadro-da-sessao");
    const fundo = quadro.findAll(
      (n) =>
        typeof n.type === "string" && Boolean(StyleSheet.flatten(n.props.style)?.backgroundColor)
    )[0];
    return StyleSheet.flatten(fundo?.props.style).backgroundColor as string;
  };

  it("lendo com o cronômetro correndo, o quadro é vermelho", () => {
    const sessao = { ...criarSessaoLeitura("o1", 0, "u1"), limiteLeitura: criarTimer(25, 0)! };
    comTema(
      <CartaoDaSessao obra="Berserk" resumo={resumoDaSessao(sessao, 60_000)} aoAbrir={() => {}} />
    );
    expect(fundoDoQuadro()).toBe(tom(cores.claro.red, 0.16));
  });

  it("com o regressivo pausado, o quadro fica neutro", () => {
    const sessao = {
      ...criarSessaoLeitura("o1", 0, "u1"),
      limiteLeitura: pausarTimer(criarTimer(25, 0)!, 60_000),
    };
    const resumo = resumoDaSessao(sessao, 120_000);
    expect(resumo.pausado).toBe(true);
    comTema(<CartaoDaSessao obra="Berserk" resumo={resumo} aoAbrir={() => {}} />);
    expect(fundoDoQuadro()).toBe(cores.claro.surface2);
  });

  it("com o relógio da sessão parado, o quadro fica neutro", () => {
    const pausada = {
      ...criarSessaoLeitura("o1", 0, "u1"),
      estado: "pausado" as const,
      pausadaSessaoEm: 60_000,
    };
    comTema(
      <CartaoDaSessao obra="Berserk" resumo={resumoDaSessao(pausada, 600_000)} aoAbrir={() => {}} />
    );
    expect(fundoDoQuadro()).toBe(cores.claro.surface2);
  });

  it("o toque apaga a peça de dentro, e o botão guarda o nome", () => {
    const sessao = criarSessaoLeitura("o1", 0, "u1");
    comTema(
      <CartaoDaSessao obra="Berserk" resumo={resumoDaSessao(sessao, 60_000)} aoAbrir={() => {}} />
    );
    const card = screen.getByRole("button");
    expect(StyleSheet.flatten(card.props.style)?.opacity).toBeUndefined();
    const conteudo = screen.getByTestId("conteudo-da-sessao");
    expect(StyleSheet.flatten(conteudo.props.style).opacity).toBe(1);
    expect(StyleSheet.flatten(conteudo.props.style).paddingHorizontal).toBe(16);
  });
});

// ---------- o tique de 1 s só quando algum número anda ----------
// Parada e sem cronômetro correndo, a sessão mostra os mesmos números a
// cada segundo: redesenhar por nada é bateria gasta no Android fraco.
describe("o tique do card da sessão", () => {
  afterEach(() => jest.useRealTimers());

  it("anda lendo ou com um cronômetro em andamento, e só", () => {
    const aberta = criarSessaoLeitura("o1", 0, "u1");
    const pausada = { ...aberta, estado: "pausado" as const, pausadaSessaoEm: 0 };
    expect(relogioAnda(null)).toBe(false);
    expect(relogioAnda(undefined)).toBe(false);
    expect(relogioAnda(aberta)).toBe(true);
    expect(relogioAnda(pausada)).toBe(false);
    expect(relogioAnda({ ...pausada, limiteLeitura: criarTimer(25, 0)! })).toBe(true);
    expect(
      relogioAnda({ ...pausada, estado: "intervalo", cronometroPausa: criarTimer(5, 0)! })
    ).toBe(true);
  });

  it("lendo, o relógio anda a cada segundo", () => {
    jest.useFakeTimers({ now: 10_000 });
    comTema(
      <CartaoDaSessao
        obra="Berserk"
        sessao={criarSessaoLeitura("o1", 0, "u1")}
        aoAbrir={() => {}}
      />
    );
    expect(screen.getByText("00:10")).toBeTruthy();
    act(() => jest.advanceTimersByTime(3_000));
    expect(screen.getByText("00:13")).toBeTruthy();
  });

  it("pausada, não liga o tique e congela no instante da pausa", () => {
    // O `agora` do card é de antes da pausa (pausada na aba Ler, com a
    // Pilha fora de foco): o relógio mostra o instante em que parou.
    jest.useFakeTimers({ now: 10_000 });
    const pausada = {
      ...criarSessaoLeitura("o1", 0, "u1"),
      estado: "pausado" as const,
      pausadaSessaoEm: 60_000,
    };
    comTema(<CartaoDaSessao obra="Berserk" sessao={pausada} aoAbrir={() => {}} />);
    expect(screen.getByText("01:00")).toBeTruthy();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("fora de foco, não tiquetaqueia", () => {
    jest.useFakeTimers({ now: 10_000 });
    comTema(
      <CartaoDaSessao
        obra="Berserk"
        sessao={criarSessaoLeitura("o1", 0, "u1")}
        ativa={false}
        aoAbrir={() => {}}
      />
    );
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("o primeiro uso", () => {
  it("leva a adicionar a primeira obra", () => {
    const aoAdicionar = jest.fn();
    comTema(<PrimeiroUso aoAdicionar={aoAdicionar} />);
    fireEvent.press(screen.getByLabelText("Adicionar a primeira obra"));
    expect(aoAdicionar).toHaveBeenCalledTimes(1);
  });
});

describe("os últimos progressos", () => {
  it("cada linha diz obra, quanto e quando, e abre a obra", () => {
    const aoAbrir = jest.fn();
    comTema(
      <UltimosProgressos
        itens={[{ chave: "a", nome: "Berserk", quanto: "+3 cap.", quando: "hoje", aoAbrir }]}
      />
    );
    fireEvent.press(screen.getByLabelText("Berserk, +3 cap., hoje"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });

  it("sem progresso, a seção não aparece", () => {
    comTema(<UltimosProgressos itens={[]} />);
    expect(screen.queryByText("Últimos progressos")).toBeNull();
  });
});

describe("as lombadas em carrossel", () => {
  it("cada lombada é um botão com nome e status, e abre a obra", () => {
    const aoAbrir = jest.fn();
    comTema(
      <CarrosselDeLombadas
        obras={[obra("o1", "Berserk"), obra("o2", "Vagabond", "dropado")]}
        aoAbrir={aoAbrir}
        aoVerTudo={() => {}}
      />
    );
    expect(screen.getByLabelText("Vagabond, Dropado")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Berserk, Lendo"));
    expect(aoAbrir).toHaveBeenCalledWith(expect.objectContaining({ id: "o1" }));
  });

  it("'Ver tudo' leva à estante", () => {
    const aoVerTudo = jest.fn();
    comTema(
      <CarrosselDeLombadas obras={[obra("o1", "X")]} aoAbrir={() => {}} aoVerTudo={aoVerTudo} />
    );
    fireEvent.press(screen.getByLabelText("Ver a estante inteira"));
    expect(aoVerTudo).toHaveBeenCalledTimes(1);
  });

  it("estante vazia, nada de carrossel", () => {
    comTema(<CarrosselDeLombadas obras={[]} aoAbrir={() => {}} aoVerTudo={() => {}} />);
    expect(screen.queryByText("Na estante")).toBeNull();
  });
});
