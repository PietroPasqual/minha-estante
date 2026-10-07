import { readFileSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Image, StyleSheet, type ViewStyle } from "react-native";

import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Capa } from "@/componentes/Capa";
import { CartaoDaObra } from "@/componentes/CartaoDaObra";
import { Lombada } from "@/componentes/Lombada";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o desenho do site, no app (Passo 16b, ADR 0057) ----------
// O dono comparou o segundo APK com o site e achou o app "sem graça". As
// peças abaixo passaram a seguir o site; os testes fixam o que muda o que
// a pessoa vê — e o que, errado, voltaria a parecer quebrado.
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

const cartao = (o: Obra) =>
  comTema(
    <CartaoDaObra
      obra={o}
      aoAbrir={jest.fn()}
      aoAvancar={jest.fn()}
      aoReler={jest.fn()}
      aoFavoritar={jest.fn()}
    />
  );

beforeAll(() => {
  // O primeiro render frio passa dos 5 s com a cobertura ligada.
  cartao(obra());
  screen.unmount();
}, 30_000);

describe("a capa", () => {
  it("com URL, a inicial fica POR BAIXO da imagem: capa que não chega não vira um buraco", () => {
    comTema(
      <Capa url="https://capas.exemplo/1.jpg" nome="Gigantes de Aço" largura={58} altura={84} />
    );
    expect(screen.UNSAFE_getAllByType(Image)).toHaveLength(1);
    expect(screen.getByText("G", { includeHiddenElements: true })).toBeTruthy();
  });

  it("a inicial não existe para o leitor de tela: o cartão já diz o nome", () => {
    comTema(<Capa url={null} nome="Gigantes de Aço" largura={58} altura={84} />);
    expect(screen.queryByText("G")).toBeNull();
    expect(screen.getByText("G", { includeHiddenElements: true })).toBeTruthy();
  });

  it("a imagem que falha sai, e fica a inicial", () => {
    comTema(<Capa url="https://capas.exemplo/1.jpg" nome="Reacher" largura={58} altura={84} />);
    fireEvent(screen.UNSAFE_getByType(Image), "error");
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    expect(screen.getByText("R", { includeHiddenElements: true })).toBeTruthy();
  });

  it("com sombra, ocupa o deslocamento a mais (a sombra não invade o vizinho)", () => {
    const { toJSON } = comTema(<Capa url={null} nome="X" largura={58} altura={84} comSombra />);
    const raiz = toJSON() as unknown as { props: { style: ViewStyle } };
    expect(StyleSheet.flatten(raiz.props.style)).toMatchObject({ width: 61, height: 87 });
  });
});

describe("o cartão da obra", () => {
  const faixa = () =>
    StyleSheet.flatten(screen.getByTestId("faixa-do-status").props.style as ViewStyle);

  it("a faixa da borda tem a cor do status", () => {
    cartao(obra({ status: "finalizado", chapter: 375 }));
    expect(faixa().backgroundColor).toBe(cores.claro.green);
    screen.unmount();
    cartao(obra({ status: "em_pausa" }));
    expect(faixa().backgroundColor).toBe(cores.claro.purple);
  });

  it("com total, diz quanto falta; no fim, 'Em dia'", () => {
    cartao(obra());
    expect(screen.getByText("Faltam 5")).toBeTruthy();
    expect(screen.queryByText("Em dia ✓")).toBeNull();
    screen.unmount();
    cartao(obra({ chapter: 375 }));
    expect(screen.getByText("Em dia ✓")).toBeTruthy();
    expect(screen.queryByText(/^Faltam/)).toBeNull();
  });

  it("sem total, nem 'Faltam' nem barra", () => {
    cartao(obra({ lastChapter: null }));
    expect(screen.queryByText(/^Faltam/)).toBeNull();
    expect(screen.queryByTestId("progresso-da-obra", { includeHiddenElements: true })).toBeNull();
  });

  it("a barra mostra a parte lida", () => {
    cartao(obra({ chapter: 150, lastChapter: 375 }));
    const barra = screen.getByTestId("progresso-da-obra", { includeHiddenElements: true });
    expect(StyleSheet.flatten(barra.props.style as ViewStyle).width).toBe("40%");
  });

  it("o tipo aparece fora do mangá, com a temporada", () => {
    cartao(obra({ tipo: "serie", temporada: 2, lastChapter: 8, chapter: 3 }));
    expect(screen.getByText("Série/TV · T2")).toBeTruthy();
    expect(screen.getByText("T2 · EP.")).toBeTruthy();
    screen.unmount();
    cartao(obra());
    expect(screen.queryByText(/Mangá/)).toBeNull();
    expect(screen.getByText("CAP.")).toBeTruthy();
  });

  it("o capítulo vem em número grande, com o total ao lado", () => {
    cartao(obra());
    expect(screen.getByText("370")).toBeTruthy();
    expect(screen.getByText("/ 375")).toBeTruthy();
  });

  it("o nome é a letra de cartaz, em caixa alta", () => {
    cartao(obra());
    const nome = screen.getByText("Berserk");
    expect(StyleSheet.flatten(nome.props.style as ViewStyle)).toMatchObject({
      textTransform: "uppercase",
    });
  });
});

describe("a lombada", () => {
  it("o nome deitado nasce com o comprimento da lombada, e não com a largura", () => {
    comTema(<Lombada obra={obra({ name: "Eleceed" })} aoAbrir={jest.fn()} />);
    const nome = screen.getByText("Eleceed");
    const caixa = nome.parent?.parent;
    const estilo = StyleSheet.flatten(caixa?.props.style as ViewStyle);
    expect(estilo.width).toBeGreaterThan(80);
    expect(estilo.transform).toEqual([{ rotate: "-90deg" }]);
    expect(nome.props.numberOfLines).toBe(1);
  });
});

describe("o botão das Populares", () => {
  it("'✓ Na estante' numa linha só, sem quebrar no cartão estreito", () => {
    comTema(
      <BotaoQueroComecar titulo="Frieren" naEstante aoAdicionar={jest.fn()} aoAbrir={jest.fn()} />
    );
    const texto = within(screen.getByLabelText("Abrir Frieren na minha estante")).getByText(
      "✓ Na estante"
    );
    expect(texto.props.numberOfLines).toBe(1);
    expect(texto.props.adjustsFontSizeToFit).toBe(true);
  });
});

describe("a letra de máquina", () => {
  it("é a do sistema em cada plataforma (Menlo no iOS, monospace no Android)", () => {
    const fonte = readFileSync(join(__dirname, "..", "design", "tokens.ts"), "utf8");
    expect(fonte).toMatch(/mono: Platform\.select\(\{ ios: "Menlo", default: "monospace" \}\)/);
  });
});
