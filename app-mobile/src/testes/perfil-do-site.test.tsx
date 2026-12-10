import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text, type TextStyle, type ViewStyle } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import {
  CartaoDasFavoritas,
  CartaoDaSequencia,
  CartaoDeNumeros,
  CartaoDoDiario,
  CartaoLendoAgora,
} from "@/componentes/BlocosDoPerfil";
import { CaixaDeAtividade, CaixaDeNumero, CartaoDoPerfil } from "@/componentes/CartoesDoPerfil";
import { IconeChama } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { familias, temaPara } from "@/design/tokens";
import { dataDoPerfil, dataEHoraDoPerfil } from "@/nucleo/datasDoPerfil";
import { TAG_ARQUIVO } from "@/nucleo/filtros";
import { TIPOS_ANIME, TIPOS_MANGA, agruparStats } from "@/nucleo/statsPerfil";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- as peças do Perfil do site (Passo 16e, ADR 0060) ----------
// O cartão (no desenho do Steely desde a ADR 0062), o recolher, e os
// blocos de mesmo nome da web. A
// conta de cada bloco já é conferida contra a web (`vitrine.test.ts`); aqui
// é o desenho e o que cada toque faz.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));

beforeEach(() => jest.clearAllMocks());

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);
const estilo = (no: { props: { style?: unknown } } | null | undefined) =>
  StyleSheet.flatten(no?.props.style as ViewStyle) ?? {};
const cor = temaPara("claro");

const obra = (i: number, campos: Partial<Obra> = {}): Obra => ({
  id: `o${i}`,
  name: `Obra ${i}`,
  chapter: 0,
  lastChapter: null,
  status: "comecar",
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

describe("o cartão do Perfil", () => {
  // O cartão do Steely (ADR 0062): no lugar da alça torta, o nome do bloco
  // em rótulo em cima do título, com 13 e sem caixa alta (ADR 0083). Com título, o rótulo é enfeite e sai
  // do leitor de tela — o título já diz o que o bloco é.
  it("com título, o nome do bloco é rótulo, e só o título é lido", () => {
    comTema(
      <CartaoDoPerfil alca="Diário" titulo="O que você andou lendo">
        <Text>corpo</Text>
      </CartaoDoPerfil>
    );
    expect(screen.queryByText("Diário")).toBeNull();
    const rotulo = screen.getByText("Diário", { includeHiddenElements: true });
    expect(estilo(rotulo)).toMatchObject({ fontSize: 13, color: cor.muted });
    expect((estilo(rotulo) as TextStyle).textTransform).toBeUndefined();
    const titulo = screen.getByRole("header", { name: "O que você andou lendo" });
    expect(estilo(titulo)).toMatchObject({ color: cor.ink });
    expect(estilo(titulo)).not.toHaveProperty("textShadowColor");
  });

  it("sem título, o nome do bloco é o cabeçalho", () => {
    comTema(
      <CartaoDoPerfil alca="Favoritos">
        <Text>corpo</Text>
      </CartaoDoPerfil>
    );
    expect(screen.getByRole("header", { name: "Favoritos" })).toBeTruthy();
  });

  it("recolher tira o corpo, e o nome do botão diz QUAL cartão", () => {
    comTema(
      <CartaoDoPerfil alca="Diário" titulo="Diário">
        <Text>corpo</Text>
      </CartaoDoPerfil>
    );
    const recolher = screen.getByRole("button", { name: "Recolher Diário" });
    expect(recolher.props.accessibilityState).toMatchObject({ expanded: true });
    fireEvent.press(recolher);
    expect(screen.queryByText("corpo")).toBeNull();
    const mostrar = screen.getByRole("button", { name: "Mostrar Diário" });
    expect(mostrar.props.accessibilityState).toMatchObject({ expanded: false });
    fireEvent.press(mostrar);
    expect(screen.getByText("corpo")).toBeTruthy();
  });

  // A hierarquia que era a régua vermelha: os cartões de "quem a pessoa
  // é" levam a borda no tom do destaque e o rótulo vermelho.
  const caixaDoCartao = (rotulo: string) => {
    // o primeiro de cima que tem borda: o rótulo e a linha dele não têm
    let no: ReactTestInstance | null = screen.getByText(rotulo);
    while (no && estilo(no).borderWidth === undefined) no = no.parent;
    return estilo(no);
  };

  it("os cartões de identidade têm a borda no tom do destaque, e não recolhem", () => {
    comTema(
      <CartaoDoPerfil alca="Leitor" identidade recolhivel={false}>
        <Text>corpo</Text>
      </CartaoDoPerfil>
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(estilo(screen.getByText("Leitor"))).toMatchObject({ color: cor.red });
    expect(caixaDoCartao("Leitor")).toMatchObject({
      borderWidth: 2,
      borderColor: tom(cor.red, 0.35),
    });
  });

  it("sem identidade, a borda é a do cartão que só informa: 1, no contorno (ADR 0078)", () => {
    comTema(
      <CartaoDoPerfil alca="Agora">
        <Text>corpo</Text>
      </CartaoDoPerfil>
    );
    expect(estilo(screen.getByText("Agora"))).toMatchObject({ color: cor.muted });
    expect(caixaDoCartao("Agora")).toMatchObject({ borderWidth: 1, borderColor: cor.contorno });
  });

  it("a caixinha do topo diz o rótulo e o valor de uma vez", () => {
    comTema(<CaixaDeAtividade rotulo="Amigos" valor="4" />);
    expect(screen.getByLabelText("Amigos: 4")).toBeTruthy();
  });
});

describe("as datas das caixinhas", () => {
  it("o dia, o mês curto e o ano; sem data, o travessão", () => {
    expect(dataDoPerfil("2025-03-03T15:00:00Z")).toBe("3 mar 2025");
    expect(dataDoPerfil(null)).toBe("—");
    expect(dataDoPerfil("não é data")).toBe("—");
  });

  it("a hora local; o ano só quando é outro", () => {
    const agora = new Date("2026-10-07T12:00:00Z");
    expect(dataEHoraDoPerfil("2026-10-07T16:05:00Z", agora)).toBe("7 out · 13:05");
    expect(dataEHoraDoPerfil("2025-10-07T16:05:00Z", agora)).toBe("7 out 2025 · 13:05");
    // 1h em UTC ainda é o dia anterior em São Paulo.
    expect(dataEHoraDoPerfil("2026-02-01T01:00:00Z", agora)).toBe("31 jan · 22:00");
    expect(dataEHoraDoPerfil(undefined, agora)).toBe("—");
  });
});

describe("a sequência", () => {
  const dia = (n: number) => ({
    delta: 1,
    created_at: new Date(Date.now() - n * 864e5).toISOString(),
  });

  it("quem nunca leu não vê o cartão", () => {
    comTema(<CartaoDaSequencia leituras={[]} />);
    expect(screen.queryByText(/seguid/)).toBeNull();
  });

  it("os dias seguidos com a chama acesa, o recorde quando é maior, e o mapa", () => {
    comTema(<CartaoDaSequencia leituras={[dia(0), dia(1), dia(30), dia(31), dia(32), dia(33)]} />);
    expect(screen.getByLabelText("2 dias seguidos, hoje já conta. Recorde: 4")).toBeTruthy();
    expect(screen.UNSAFE_getByType(IconeChama).props.acesa).toBe(true);
    expect(screen.getByText("recorde: 4", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText(/^Mapa dos últimos 182 dias: 6 dias com leitura/)).toBeTruthy();
  });

  it("um dia, sem recorde maior, e a chama apagada quando hoje ainda não foi", () => {
    comTema(<CartaoDaSequencia leituras={[dia(1)]} />);
    expect(screen.getByLabelText("1 dia seguido")).toBeTruthy();
    expect(screen.UNSAFE_getByType(IconeChama).props.acesa).toBe(false);
    expect(screen.queryByText(/recorde/, { includeHiddenElements: true })).toBeNull();
  });
});

describe("Lendo agora", () => {
  it("sem obra, nada", () => {
    comTema(<CartaoLendoAgora obra={null} />);
    expect(screen.queryByRole("header")).toBeNull();
  });

  it("o verbo do tipo, a posição e a barra do quanto já foi", () => {
    comTema(
      <CartaoLendoAgora
        obra={obra(1, {
          name: "Frieren",
          tipo: "anime",
          status: "lendo",
          chapter: 7,
          lastChapter: 28,
          temporada: 2,
        })}
      />
    );
    expect(screen.getByRole("header", { name: "Vendo agora" })).toBeTruthy();
    const barra = screen.getByRole("progressbar", { name: "Progresso" });
    expect(barra.props.accessibilityValue).toMatchObject({
      now: 25,
      text: "T2 · Episódio 7 de 28",
    });
    expect(estilo(screen.getByTestId("progresso-lendo-agora"))).toMatchObject({
      width: "25%",
      backgroundColor: cor.red,
    });
    fireEvent.press(
      screen.getByRole("button", { name: "Abrir Frieren, Anime, T2 · Episódio 7 de 28" })
    );
    expect(mockPush).toHaveBeenCalledWith("/obra/o1");
  });

  it("sem total, sem barra; no fim, a barra verde", () => {
    const { rerender } = comTema(
      <CartaoLendoAgora obra={obra(1, { status: "lendo", chapter: 40 })} />
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("header", { name: "Lendo agora" })).toBeTruthy();
    rerender(
      <ProvedorDeTema>
        <CartaoLendoAgora obra={obra(1, { status: "lendo", chapter: 40, lastChapter: 40 })} />
      </ProvedorDeTema>
    );
    expect(estilo(screen.getByTestId("progresso-lendo-agora"))).toMatchObject({
      width: "100%",
      backgroundColor: cor.green,
    });
  });
});

describe("os números de um grupo", () => {
  const ESTANTE = [
    obra(1, { tipo: "anime", status: "lendo", rating: 8 }),
    obra(2, { tipo: "serie", status: "finalizado", rating: 9, favorite: true }),
    obra(3, { tipo: "filme", status: "finalizado", releituras: ["2026-01-01T00:00:00Z"] }),
    obra(4, { tipo: "anime", status: "dropado", tags: [TAG_ARQUIVO] }),
    obra(5, { tipo: "manga", status: "lendo" }),
  ];

  it("as três caixas, a barra com a parte de cada status e a legenda com o verbo do tipo", () => {
    comTema(
      <CartaoDeNumeros
        titulo="Anime, séries & filmes"
        tipoRef="anime"
        dados={agruparStats(ESTANTE, TIPOS_ANIME)}
      />
    );
    expect(screen.getByLabelText("Total: 4")).toBeTruthy();
    expect(screen.getByLabelText("Nota média: 8.50")).toBeTruthy();
    expect(screen.getByLabelText("Favoritos: 1")).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Distribuição de status de Anime, séries & filmes: Vendo 1, Finalizado 2, Fila 0, Em pausa 0, Dropado 0, Arquivadas 1"
      )
    ).toBeTruthy();
    expect(estilo(screen.getByTestId("segmento-finalizado"))).toMatchObject({
      width: "50%",
      backgroundColor: cor.blue,
    });
    expect(estilo(screen.getByTestId("segmento-arquivadas"))).toMatchObject({
      width: "25%",
      backgroundColor: cor.red,
    });
    // Status com zero não desenha pedaço da barra.
    expect(screen.queryByTestId("segmento-comecar")).toBeNull();
    // A releitura fica fora da barra, com o verbo do tipo e o selo da obra.
    expect(screen.getByText("↺ Reviu 1 obra · 1 vez")).toBeTruthy();
    expect(screen.getByText("2ª vez")).toBeTruthy();
  });

  it("sem nota, o travessão; sem releitura, nenhuma linha dela", () => {
    comTema(
      <CartaoDeNumeros
        titulo="Mangá & livros"
        tipoRef="manga"
        dados={agruparStats(ESTANTE, TIPOS_MANGA)}
      />
    );
    expect(screen.getByLabelText("Nota média: —")).toBeTruthy();
    expect(
      screen.getByLabelText(/^Distribuição de status de Mangá & livros: Lendo 1,/)
    ).toBeTruthy();
    expect(screen.queryByText(/^↺/)).toBeNull();
  });

  it("o grupo vazio diz a frase da web, e o botão continua levando às Estatísticas", () => {
    comTema(
      <CartaoDeNumeros
        titulo="Mangá & livros"
        tipoRef="manga"
        dados={agruparStats([], TIPOS_MANGA)}
      />
    );
    expect(screen.getByText("Nada por aqui ainda.")).toBeTruthy();
    expect(screen.queryByLabelText(/^Total/)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Ver estatísticas detalhadas" }));
    expect(mockPush).toHaveBeenCalledWith("/estatisticas");
  });
});

describe("o diário", () => {
  // Um término por mês, de junho a outubro: cinco meses.
  const MESES = [6, 7, 8, 9, 10].map((m) =>
    obra(m, {
      name: `Fim ${m}`,
      status: "finalizado",
      criadaEm: `2026-0${m - 1}-01T12:00:00Z`.replace("-010-", "-10-"),
      finalizacoes: [`2026-${String(m).padStart(2, "0")}-15T12:00:00Z`],
    })
  );

  it("vazio, a frase da web", () => {
    comTema(<CartaoDoDiario obras={[]} />);
    expect(screen.getByText(/^O diário se escreve sozinho/)).toBeTruthy();
  });

  // Resumido no Passo 16n (ADR 0068): dois meses, e não três.
  it("dois meses, e o botão abre o resto — e some", () => {
    comTema(<CartaoDoDiario obras={MESES} />);
    expect(screen.getByRole("header", { name: "outubro de 2026" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "setembro de 2026" })).toBeTruthy();
    expect(screen.queryByRole("header", { name: "agosto de 2026" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Ver os outros 4 meses" }));
    expect(screen.getByRole("header", { name: "maio de 2026" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Ver os outros/ })).toBeNull();
  });

  it("um mês cheio mostra cinco linhas, e o resto abre no próprio mês", () => {
    const cheio = Array.from({ length: 8 }, (_, i) =>
      obra(i + 1, {
        name: `Lida ${i + 1}`,
        status: "lendo",
        chapter: 2,
        criadaEm: `2026-10-${String(i + 2).padStart(2, "0")}T12:00:00Z`,
      })
    );
    comTema(<CartaoDoDiario obras={cheio} />);
    expect(screen.getAllByRole("button", { name: /começou a ler Lida/ })).toHaveLength(5);
    fireEvent.press(screen.getByRole("button", { name: "Mais 3 em outubro de 2026" }));
    expect(screen.getAllByRole("button", { name: /começou a ler Lida/ })).toHaveLength(8);
    expect(screen.queryByRole("button", { name: /^Mais \d/ })).toBeNull();
  });

  it("o título descreve o diário inteiro, e cada linha abre a obra", () => {
    comTema(
      <CartaoDoDiario
        obras={[
          obra(1, {
            name: "Berserk",
            status: "lendo",
            chapter: 3,
            criadaEm: "2026-09-02T12:00:00Z",
          }),
        ]}
      />
    );
    expect(screen.getByRole("header", { name: "O que você andou lendo" })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "02/09: começou a ler Berserk" }));
    expect(mockPush).toHaveBeenCalledWith("/obra/o1");
  });

  it("a data que é um teto ganha o ~, e o fim tem o risco vermelho", () => {
    // Sem data de registro, o começo é o próprio término, e não é exato.
    comTema(
      <CartaoDoDiario
        obras={[
          obra(1, {
            name: "Monster",
            status: "finalizado",
            finalizacoes: ["2026-09-20T12:00:00Z"],
          }),
        ]}
      />
    );
    expect(
      screen.getByRole("button", { name: "~20/09, data aproximada: começou a ler Monster" })
    ).toBeTruthy();
    expect(estilo(screen.getByTestId("evento-terminou"))).toMatchObject({
      borderLeftColor: cor.red,
    });
    expect(estilo(screen.getByTestId("evento-comecou"))).toMatchObject({
      borderLeftColor: cor.linha,
    });
  });

  it("a releitura tem o risco dourado", () => {
    comTema(
      <CartaoDoDiario
        obras={[
          obra(1, {
            name: "Berserk",
            status: "lendo",
            chapter: 3,
            criadaEm: "2026-01-02T12:00:00Z",
            finalizacoes: ["2026-03-02T12:00:00Z"],
            releituras: ["2026-04-02T12:00:00Z"],
          }),
        ]}
      />
    );
    expect(estilo(screen.getByTestId("evento-recomecou"))).toMatchObject({
      borderLeftColor: cor.gold,
    });
  });
});

describe("as favoritas", () => {
  it("só as favoritas, e cada uma abre a obra", () => {
    comTema(
      <CartaoDasFavoritas
        obras={[obra(1, { name: "Vagabond", favorite: true }), obra(2, { name: "Monster" })]}
      />
    );
    expect(screen.getByRole("header", { name: "Obras favoritas" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abrir Monster" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Abrir Vagabond" }));
    expect(mockPush).toHaveBeenCalledWith("/obra/o1");
  });

  // ---------- resumidas (Passo 16n, ADR 0068) ----------
  it("seis de início, e o resto abre e fecha ali mesmo", () => {
    const muitas = Array.from({ length: 9 }, (_, i) => obra(i + 1, { favorite: true }));
    comTema(<CartaoDasFavoritas obras={muitas} />);
    expect(screen.getAllByRole("button", { name: /^Abrir Obra/ })).toHaveLength(6);
    fireEvent.press(screen.getByRole("button", { name: "Ver todas (9)" }));
    expect(screen.getAllByRole("button", { name: /^Abrir Obra/ })).toHaveLength(9);
    fireEvent.press(screen.getByRole("button", { name: "Mostrar menos" }));
    expect(screen.getAllByRole("button", { name: /^Abrir Obra/ })).toHaveLength(6);
  });

  it("com seis ou menos, nenhum botão", () => {
    comTema(<CartaoDasFavoritas obras={[obra(1, { favorite: true })]} />);
    expect(screen.queryByRole("button", { name: /^Ver todas/ })).toBeNull();
  });

  it("sem nenhuma, a frase da web", () => {
    comTema(<CartaoDasFavoritas obras={[obra(1)]} />);
    expect(
      screen.getByText("Toque na ★ de qualquer obra da sua estante para ela aparecer aqui.")
    ).toBeTruthy();
  });
});

describe("dentro dos cartões do Perfil, nada mais grosso que a borda deles (ADR 0078)", () => {
  it("a barra do Lendo agora não tem contorno, e a trilha se vê no cartão", () => {
    comTema(<CartaoLendoAgora obra={obra(1, { status: "lendo", chapter: 7, lastChapter: 28 })} />);
    const barra = estilo(screen.getByRole("progressbar", { name: "Progresso" }));
    expect(barra.borderWidth).toBeUndefined();
    expect(barra.backgroundColor).toBe(cor.surface2);
  });

  it("a barra dos status não tem contorno, e a linha da releitura é fina", () => {
    comTema(
      <CartaoDeNumeros
        titulo="Anime"
        tipoRef="anime"
        dados={agruparStats(
          [obra(1, { tipo: "anime", status: "finalizado", releituras: ["2026-01-01T00:00:00Z"] })],
          TIPOS_ANIME
        )}
      />
    );
    expect(
      estilo(screen.getByLabelText(/^Distribuição de status de Anime/)).borderWidth
    ).toBeUndefined();
    let linha: ReactTestInstance | null = screen.getByText(/^↺ Reviu/);
    while (linha && estilo(linha).borderTopWidth === undefined) linha = linha.parent;
    expect(estilo(linha)).toMatchObject({
      borderTopWidth: 1,
      borderStyle: "dashed",
      borderColor: cor.contorno,
    });
  });

  it("a caixa do bloco vazio é tracejada e fina", () => {
    comTema(
      <CartaoDeNumeros
        titulo="Mangá & livros"
        tipoRef="manga"
        dados={agruparStats([], TIPOS_MANGA)}
      />
    );
    let caixa: ReactTestInstance | null = screen.getByText("Nada por aqui ainda.");
    while (caixa && estilo(caixa).borderWidth === undefined) caixa = caixa.parent;
    expect(estilo(caixa)).toMatchObject({
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: cor.contorno,
    });
  });
});

describe("uma fonte para cada papel no Perfil (ADR 0083)", () => {
  it("o número da caixa é Archivo, e o rótulo tem 13, sem caixa alta", () => {
    comTema(<CaixaDeNumero rotulo="Lidas" valor="42" />);
    expect(estilo(screen.getByText("42"))).toMatchObject({ fontFamily: familias.corpoExtrabold });
    const rotulo = estilo(screen.getByText("Lidas"));
    expect(rotulo).toMatchObject({ fontSize: 13 });
    expect((rotulo as TextStyle).textTransform).toBeUndefined();
  });
});
