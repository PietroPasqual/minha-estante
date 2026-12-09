import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { Dimensions, Image, StyleSheet, Text, type TextStyle, type ViewStyle } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Capa } from "@/componentes/Capa";
import { CartaoDaObra } from "@/componentes/CartaoDaObra";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { IconeTV } from "@/componentes/Icones";
import { Lombada } from "@/componentes/Lombada";
import { CaixaVazia, LinhaEmoldurada } from "@/componentes/Moldura";
import { Cartao } from "@/componentes/Cartao";
import { ProvedorDeTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { cores, familias } from "@/design/tokens";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o desenho do site, no app (Passo 16b, ADR 0057) ----------
// O dono comparou o segundo APK com o site e achou o app "sem graça". As
// peças abaixo passaram a seguir o site; os testes fixam o que muda o que
// a pessoa vê — e o que, errado, voltaria a parecer quebrado. Com o
// desenho do Steely (ADR 0062), a sombra deslocada, a faixa e a caixa alta
// saíram; o que esses testes guardavam de comportamento ficou. No cartão
// da obra, a faixa, o Anton e a caixa alta voltaram (ADR 0073).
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

  it("é chapada: o tamanho pedido, a borda do site e o canto curto (ADR 0065, ADR 0066)", () => {
    const { toJSON } = comTema(<Capa url={null} nome="X" largura={58} altura={84} />);
    const raiz = toJSON() as unknown as { props: { style: ViewStyle } };
    expect(StyleSheet.flatten(raiz.props.style)).toMatchObject({
      width: 58,
      height: 84,
      borderWidth: 2,
      borderColor: cores.claro.ink,
      borderRadius: 4,
      backgroundColor: cores.claro.coverBg,
    });
  });
});

describe("o cartão da obra", () => {
  // O status é a pílula cheia na cor dele, o `.status-static` do site, e
  // a faixa na borda esquerda (ADR 0073). A letra é a `sobreStatus`, que
  // passa AA sobre as cinco cores.
  const pilula = (rotulo: string) => {
    const texto = screen.getByText(rotulo);
    return {
      fundo: StyleSheet.flatten(texto.parent?.parent?.props.style as ViewStyle).backgroundColor,
      letra: StyleSheet.flatten(texto.props.style as TextStyle).color,
    };
  };

  it("o status é a pílula cheia na cor dele", () => {
    cartao(obra({ status: "finalizado", chapter: 375 }));
    expect(pilula("Finalizado")).toEqual({
      fundo: cores.claro.green,
      letra: cores.claro.sobreStatus,
    });
    screen.unmount();
    cartao(obra({ status: "em_pausa" }));
    expect(pilula("Em pausa")).toEqual({
      fundo: cores.claro.purple,
      letra: cores.claro.sobreStatus,
    });
  });

  // A caixa alta é desenho: o texto continua "Em pausa", e é ele que o
  // leitor de tela lê.
  it("o selo do status é o do site: borda na tinta, peso 800, caixa alta", () => {
    cartao(obra({ status: "em_pausa" }));
    const texto = screen.getByText("Em pausa");
    expect(StyleSheet.flatten(texto.props.style as TextStyle)).toMatchObject({
      fontFamily: familias.corpoExtrabold,
      textTransform: "uppercase",
    });
    expect(StyleSheet.flatten(texto.parent?.parent?.props.style as ViewStyle)).toMatchObject({
      borderWidth: 2,
      borderColor: cores.claro.ink,
    });
  });

  it("a faixa da borda esquerda tem a cor do status, e o leitor de tela não a vê", () => {
    const faixa = () => screen.getByTestId("faixa-do-status", { includeHiddenElements: true });
    cartao(obra({ status: "comecar" }));
    expect(StyleSheet.flatten(faixa().props.style as ViewStyle)).toMatchObject({
      width: 8,
      backgroundColor: cores.claro.blue,
      borderRightWidth: 2,
      borderRightColor: cores.claro.ink,
    });
    expect(screen.queryByTestId("faixa-do-status")).toBeNull();
    screen.unmount();
    cartao(obra({ status: "finalizado", chapter: 375 }));
    expect(StyleSheet.flatten(faixa().props.style as ViewStyle).backgroundColor).toBe(
      cores.claro.green
    );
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

  // O vermelho e o verde como TEXTO sobre o próprio tom reprovam no claro
  // (o contraste.test mede): o selo é a tinta, e a cor vai num ponto.
  it("o 'Faltam' e o 'Em dia' são a tinta com um ponto da cor", () => {
    const selo = (texto: string) => {
      const rotulo = screen.getByText(texto);
      const ponto = rotulo.parent?.parent?.findAll(
        (no) =>
          typeof no.type === "string" &&
          StyleSheet.flatten(no.props.style as ViewStyle)?.width === 6
      )[0];
      return {
        letra: StyleSheet.flatten(rotulo.props.style as TextStyle).color,
        ponto: StyleSheet.flatten(ponto?.props.style as ViewStyle)?.backgroundColor,
      };
    };
    cartao(obra());
    expect(selo("Faltam 5")).toEqual({ letra: cores.claro.ink, ponto: cores.claro.red });
    screen.unmount();
    cartao(obra({ chapter: 375 }));
    expect(selo("Em dia ✓")).toEqual({ letra: cores.claro.ink, ponto: cores.claro.green });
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
    // o selo leva o ícone do tipo, como o `.badge` do site (Passo 16d)
    expect(screen.UNSAFE_getAllByType(IconeTV)).toHaveLength(1);
    expect(screen.getByText("T2 · ep.")).toBeTruthy();
    screen.unmount();
    cartao(obra());
    expect(screen.queryByText(/Mangá/)).toBeNull();
    expect(screen.getByText("cap.")).toBeTruthy();
  });

  it("o capítulo vem em número grande, com o total ao lado", () => {
    cartao(obra());
    expect(screen.getByText("370")).toBeTruthy();
    expect(screen.getByText("/ 375")).toBeTruthy();
  });

  // O `.cap-num display` do site: o Anton, sublinhado de 3 no vermelho.
  // Finalizada não avança, e o sublinhado (o "aqui muda") sai.
  it("o número do capítulo é o do site: Anton, com o sublinhado de 3", () => {
    const numero = (texto: string) =>
      StyleSheet.flatten(screen.getByText(texto).props.style as TextStyle);
    cartao(obra());
    expect(numero("370")).toMatchObject({
      fontFamily: familias.marca,
      borderBottomWidth: 3,
      borderBottomColor: cores.claro.red,
    });
    screen.unmount();
    cartao(obra({ status: "finalizado", chapter: 375 }));
    expect(numero("375")).toMatchObject({ fontFamily: familias.marca, borderBottomWidth: 0 });
  });

  // O título do Steely voltou a ser o do site (ADR 0073): o `.card-title
  // display`, Anton em caixa alta, em duas linhas. A caixa alta é desenho:
  // o texto é o nome como a pessoa o escreveu.
  it("o nome é o título do site: Anton em caixa alta, duas linhas", () => {
    cartao(obra());
    const nome = screen.getByText("Berserk");
    const estilo = StyleSheet.flatten(nome.props.style as TextStyle);
    expect(estilo.fontFamily).toBe(familias.marca);
    expect(estilo.textTransform).toBe("uppercase");
    expect(nome.props.numberOfLines).toBe(2);
  });

  it("a capa abre a obra no toque, e o leitor de tela só ouve um 'Abrir'", () => {
    const aoAbrir = jest.fn();
    comTema(
      <CartaoDaObra
        obra={obra()}
        aoAbrir={aoAbrir}
        aoAvancar={jest.fn()}
        aoReler={jest.fn()}
        aoFavoritar={jest.fn()}
      />
    );
    expect(screen.queryByTestId("capa-do-cartao")).toBeNull();
    fireEvent.press(screen.getByTestId("capa-do-cartao", { includeHiddenElements: true }));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("button", { name: /^Abrir Berserk/ })).toHaveLength(1);
  });

  it("a capa é 80x118, e 60x88 abaixo de 360 de largura", () => {
    const tamanho = () => {
      const { largura, altura } = screen.UNSAFE_getByType(Capa).props;
      return [largura, altura];
    };
    const janela = Dimensions.get("window");
    cartao(obra());
    expect(tamanho()).toEqual([80, 118]);
    screen.unmount();
    act(() => Dimensions.set({ window: { ...janela, width: 320 } }));
    try {
      cartao(obra());
      expect(tamanho()).toEqual([60, 88]);
    } finally {
      act(() => Dimensions.set({ window: janela }));
    }
  });

  it("com o status na fileira, vão até dois selos; sem ele, até três", () => {
    const serie = obra({ tipo: "serie", temporada: 2, lastChapter: 8, chapter: 3 });
    const montar = (ocultarStatus: boolean) =>
      comTema(
        <CartaoDaObra
          obra={serie}
          novos={2}
          aoAbrir={jest.fn()}
          aoAvancar={jest.fn()}
          aoReler={jest.fn()}
          aoFavoritar={jest.fn()}
          ocultarStatus={ocultarStatus}
        />
      );
    montar(false);
    expect(screen.getByText("Vendo")).toBeTruthy();
    expect(screen.getByText("Faltam 5")).toBeTruthy();
    expect(screen.queryByText("Série/TV · T2")).toBeNull();
    screen.unmount();
    montar(true);
    expect(screen.queryByText("Vendo")).toBeNull();
    expect(screen.getByText("Série/TV · T2")).toBeTruthy();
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

// ---------- o vermelho quer dizer alguma coisa (Passo 16c, ADR 0058) ----------
// O dono achou o vermelho fixo do Ler "bem feio" se não dissesse nada. O
// mesmo valia para o +1 de cada cartão e o "＋ Fila" de cada sugestão: os
// dois são neutros — o +1, o botão secundário do Steely (ADR 0062).
const fundos = (raiz: ReactTestInstance) =>
  raiz
    .findAll((no) => typeof no.type === "string")
    .map((no) => StyleSheet.flatten(no.props.style as ViewStyle)?.backgroundColor)
    .filter(Boolean);

describe("o vermelho com sentido", () => {
  it("o +1 do cartão é o botão secundário com o carimbo do site, e não vermelho", () => {
    cartao(obra());
    const botao = screen.getByRole("button", { name: "Avançar um capítulo de Berserk" });
    expect(fundos(botao)).not.toContain(cores.claro.red);
    // o tom de cima da superfície, sobre a sombra dura na tinta (Passo 16j)
    expect(fundos(botao)).toEqual([cores.claro.ink, cores.claro.surface2]);
    expect(within(botao).getByTestId("sombra-do-carimbo")).toBeTruthy();
    const texto = within(botao).getByText("+1");
    expect(StyleSheet.flatten(texto.props.style as TextStyle).color).toBe(cores.claro.ink);
  });

  it("'＋ Fila' é papel; 'Na estante' é verde", () => {
    comTema(
      <BotaoQueroComecar
        titulo="Frieren"
        naEstante={false}
        aoAdicionar={jest.fn()}
        aoAbrir={jest.fn()}
      />
    );
    const fila = screen.getByRole("button", { name: "Adicionar Frieren na Fila" });
    expect(StyleSheet.flatten(fila.props.style as ViewStyle).backgroundColor).toBe(
      cores.claro.surface
    );
    screen.unmount();
    comTema(
      <BotaoQueroComecar titulo="Frieren" naEstante aoAdicionar={jest.fn()} aoAbrir={jest.fn()} />
    );
    const naEstante = screen.getByRole("button", { name: "Abrir Frieren na minha estante" });
    expect(StyleSheet.flatten(naEstante.props.style as ViewStyle).backgroundColor).toBe(
      cores.claro.green
    );
    expect(
      StyleSheet.flatten(within(naEstante).getByText("✓ Na estante").props.style as TextStyle).color
    ).toBe(cores.claro.sobreStatus);
  });
});

describe("as molduras da Descobrir", () => {
  it("a linha é o cartão: superfície, borda do site e canto médio (ADR 0065, ADR 0066)", () => {
    comTema(
      <LinhaEmoldurada>
        <Text>Reacher</Text>
      </LinhaEmoldurada>
    );
    const caixa = screen.getByText("Reacher").parent?.parent;
    expect(StyleSheet.flatten(caixa?.props.style as ViewStyle)).toMatchObject({
      backgroundColor: cores.claro.surface,
      borderWidth: 2,
      borderColor: cores.claro.ink,
      borderRadius: 6,
    });
  });

  it("a lista vazia é uma caixa tracejada; o rostinho não existe para o leitor de tela", () => {
    comTema(<CaixaVazia titulo="Ainda sem nada" texto="Quando houver, aparece aqui." />);
    expect(screen.getByRole("header", { name: "Ainda sem nada" })).toBeTruthy();
    expect(screen.getByText("Quando houver, aparece aqui.")).toBeTruthy();
    expect(screen.queryByText("( ・_・)")).toBeNull();
    const caixa = screen.getByText("Ainda sem nada").parent?.parent;
    expect(StyleSheet.flatten(caixa?.props.style as ViewStyle).borderStyle).toBe("dashed");
  });

  // O `.empty` do site (ADR 0074): a borda na tinta a 40%. O título é de
  // seção, no Space Grotesk e sem caixa alta (ADR 0083).
  it("a caixa vazia é a do site: título de seção, borda na tinta a 40%", () => {
    comTema(<CaixaVazia titulo="Ainda sem nada" texto="Quando houver, aparece aqui." />);
    const titulo = screen.getByRole("header", { name: "Ainda sem nada" });
    const estilo = StyleSheet.flatten(titulo.props.style as TextStyle);
    expect(estilo.fontFamily).toBe(familias.display);
    expect(estilo.textTransform).toBeUndefined();
    expect(
      StyleSheet.flatten(screen.getByTestId("caixa-vazia").props.style as ViewStyle).borderColor
    ).toBe(tom(cores.claro.ink, 0.4));
  });

  it("o rostinho muda com o caso", () => {
    comTema(<CaixaVazia titulo="Nada encontrado" texto="Tente outra busca." rosto="(・_・?)" />);
    expect(screen.getByText("(・_・?)", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("( ・_・)", { includeHiddenElements: true })).toBeNull();
  });

  it("o botão da caixa leva à próxima ação (ADR 0084)", () => {
    const aoTocar = jest.fn();
    comTema(
      <CaixaVazia
        titulo="Estante vazia"
        texto="Adicione."
        acao={{ rotulo: "Adicionar obra", aoTocar }}
      />
    );
    fireEvent.press(screen.getByRole("button", { name: "Adicionar obra" }));
    expect(aoTocar).toHaveBeenCalledTimes(1);
  });

  it("a caixa compacta não tem o rostinho e ocupa menos altura", () => {
    comTema(<CaixaVazia compacta titulo="Ainda sem nada" texto="Aparece aqui." />);
    expect(screen.queryByText("( ・_・)", { includeHiddenElements: true })).toBeNull();
    const caixa = StyleSheet.flatten(screen.getByTestId("caixa-vazia").props.style as ViewStyle);
    expect(caixa.paddingVertical).toBeLessThan(24);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("o cartão chapado (ADR 0062)", () => {
  // A sombra deslocada saiu: o cartão é uma caixa só, e numa fileira
  // esticada à mesma altura (as Populares, os quadros das Estatísticas) ela
  // estica inteira, sem uma sombra de outro tamanho por baixo.
  const caixa = () =>
    StyleSheet.flatten(screen.getByText("Dentro").parent?.parent?.props.style as ViewStyle);

  it("é a superfície com a borda do site (2, na tinta), e o canto corta o que está dentro", () => {
    comTema(
      <Cartao>
        <Text>Dentro</Text>
      </Cartao>
    );
    expect(caixa()).toMatchObject({
      backgroundColor: cores.claro.surface,
      borderWidth: 2,
      borderColor: cores.claro.ink,
      borderRadius: 6,
      overflow: "hidden",
    });
  });

  it("o destaque vai na borda, e o toque acende a superfície", () => {
    comTema(
      <Cartao cor={cores.claro.red} pressionado>
        <Text>Dentro</Text>
      </Cartao>
    );
    expect(caixa()).toMatchObject({
      backgroundColor: cores.claro.surface2,
      borderColor: cores.claro.red,
    });
  });

  it("o discreto, para o que só informa, tem a borda de 1 no contorno (ADR 0078)", () => {
    comTema(
      <Cartao discreto>
        <Text>Dentro</Text>
      </Cartao>
    );
    expect(caixa()).toMatchObject({
      backgroundColor: cores.claro.surface,
      borderWidth: 1,
      borderColor: cores.claro.contorno,
    });
  });
});

// ---------- a escolha é a tinta, como no site (ADR 0075) ----------
// O chip escolhido era vermelho em quase todo lugar — os filtros, a
// Privacidade, o tipo de mídia —, e a folha de filtros chegava a ter
// quatro blocos vermelhos competindo com o "Ver N obras". No site, o
// `.chip.on` é a tinta com a letra no papel; o vermelho fica para o que
// quer dizer algo.
describe("o chip escolhido", () => {
  const caixa = (rotulo: string) =>
    StyleSheet.flatten(screen.getByRole("button", { name: rotulo }).props.style as ViewStyle);
  const letra = (rotulo: string) =>
    StyleSheet.flatten(screen.getByText(rotulo).props.style as TextStyle);
  const nada = () => {};

  it("apagado: a superfície, com a borda e a letra na tinta", () => {
    comTema(<Chip rotulo="Anime" ativo={false} aoTocar={nada} />);
    expect(caixa("Anime")).toMatchObject({
      backgroundColor: cores.claro.surface,
      borderColor: cores.claro.ink,
    });
    expect(letra("Anime").color).toBe(cores.claro.ink);
  });

  it("escolhido: a tinta, com a letra no papel e a borda na tinta", () => {
    comTema(<Chip rotulo="Anime" ativo aoTocar={nada} />);
    expect(caixa("Anime")).toMatchObject({
      backgroundColor: cores.claro.ink,
      borderColor: cores.claro.ink,
    });
    expect(letra("Anime").color).toBe(cores.claro.paper);
  });

  it("a letra não vai para a caixa alta: as tags são texto da pessoa", () => {
    comTema(<Chip rotulo="#seinen" ativo aoTocar={nada} />);
    expect(letra("#seinen").textTransform).toBeUndefined();
  });

  it("com cor, acende na cor; o dourado leva a letra escura", () => {
    comTema(
      <>
        <Chip
          rotulo="Mapa"
          ativo
          corAtiva={cores.claro.red}
          tintaAtiva={cores.claro.sobreRed}
          aoTocar={nada}
        />
        <Chip
          rotulo="★ Favorita"
          ativo
          corAtiva={cores.claro.gold}
          tintaAtiva={cores.claro.sobreGold}
          aoTocar={nada}
        />
      </>
    );
    expect(caixa("Mapa")).toMatchObject({
      backgroundColor: cores.claro.red,
      borderColor: cores.claro.ink,
    });
    expect(letra("Mapa").color).toBe(cores.claro.sobreRed);
    expect(caixa("★ Favorita").backgroundColor).toBe(cores.claro.gold);
    expect(letra("★ Favorita").color).toBe(cores.claro.sobreGold);
  });

  it("em grade, divide a linha em duas e centraliza", () => {
    comTema(<Chip rotulo="Anime" ativo={false} grade aoTocar={nada} />);
    expect(caixa("Anime")).toMatchObject({
      flexBasis: "47%",
      flexGrow: 1,
      justifyContent: "center",
    });
  });
});

describe("uma fonte para cada papel (ADR 0083)", () => {
  it("os números grandes são o Archivo, como o resto do texto", () => {
    expect(familias.contador).toBe(familias.corpoExtrabold);
  });

  it("o rótulo do capítulo no cartão é texto de apoio: 13, sem caixa alta", () => {
    cartao(obra());
    const estilo = StyleSheet.flatten(screen.getByText("cap.").props.style as TextStyle);
    expect(estilo.fontSize).toBeGreaterThanOrEqual(13);
    expect(estilo.textTransform).toBeUndefined();
  });

  it("a inicial da capa e o nome da lombada são Archivo", () => {
    comTema(<Capa url={null} nome="Gigantes de Aço" largura={58} altura={84} />);
    const inicial = screen.getByText("G", { includeHiddenElements: true });
    expect(StyleSheet.flatten(inicial.props.style as TextStyle).fontFamily).toBe(
      familias.corpoExtrabold
    );
    screen.unmount();
    comTema(<Lombada obra={obra({ name: "Eleceed" })} aoAbrir={jest.fn()} />);
    expect(
      StyleSheet.flatten(screen.getByText("Eleceed").props.style as TextStyle).fontFamily
    ).toBe(familias.corpoBold);
  });
});
