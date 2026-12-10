import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, type TextStyle } from "react-native";

import { BotaoFavorito } from "@/componentes/BotaoFavorito";
import { CartaoDaObra, CartaoDeGrade } from "@/componentes/CartaoDaObra";
import { PastaDeGrade } from "@/componentes/CartaoDePasta";
import { FiltrosDaEstante } from "@/componentes/FiltrosDaEstante";
import { ProvedorDeTema } from "@/design/tema";
import type { Criterios } from "@/nucleo/filtros";
import type { Obra } from "@/recursos/estante/repositorio";
import { mensagemDeVazio } from "@/recursos/estante/vazio";

// O card importa o `BotaoReler`, que importa Tela.tsx e com ela o
// expo-router — ESM que o Jest não carrega. O router de mentira só existe
// para o import.
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

// A folha usa as margens do aparelho; o pacote traz o próprio dublê.
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);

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

describe("a estrela do favorito", () => {
  it("diz a ação e a obra, e o estado vai em selected", () => {
    const aoAlternar = jest.fn();
    const { rerender } = comTema(
      <BotaoFavorito nome="Berserk" favorita={false} aoAlternar={aoAlternar} />
    );
    const botao = screen.getByLabelText("Favoritar Berserk");
    expect(botao.props.accessibilityState).toEqual({ selected: false });
    fireEvent.press(botao);
    expect(aoAlternar).toHaveBeenCalledTimes(1);

    rerender(
      <ProvedorDeTema>
        <BotaoFavorito nome="Berserk" favorita aoAlternar={aoAlternar} />
      </ProvedorDeTema>
    );
    expect(screen.getByLabelText("Remover Berserk dos favoritos").props.accessibilityState).toEqual(
      { selected: true }
    );
  });
});

describe("o card da lista", () => {
  // Abrir, favoritar e avançar são irmãos: cada um alcançável e com nome.
  it("três alvos separados, cada um com a própria ação", () => {
    const aoAbrir = jest.fn();
    const aoAvancar = jest.fn();
    const aoFavoritar = jest.fn();
    comTema(
      <CartaoDaObra
        obra={obra()}
        aoAbrir={aoAbrir}
        aoAvancar={aoAvancar}
        aoReler={() => {}}
        aoFavoritar={aoFavoritar}
      />
    );
    fireEvent.press(screen.getByLabelText("Abrir Berserk, Lendo, 10 de 375 cap."));
    fireEvent.press(screen.getByLabelText("Favoritar Berserk"));
    fireEvent.press(screen.getByLabelText("Avançar um capítulo de Berserk"));
    expect([aoAbrir, aoFavoritar, aoAvancar].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it("o botão de abrir não contém os outros dois", () => {
    comTema(
      <CartaoDaObra
        obra={obra()}
        aoAbrir={() => {}}
        aoAvancar={() => {}}
        aoReler={() => {}}
        aoFavoritar={() => {}}
      />
    );
    const abrir = screen.getByLabelText("Abrir Berserk, Lendo, 10 de 375 cap.");
    expect(
      abrir.findAll((n) => n.props.accessibilityRole === "button" && n !== abrir)
    ).toHaveLength(0);
  });
});

describe("o card da grade", () => {
  it("abre a obra e favorita pela estrela do canto", () => {
    const aoAbrir = jest.fn();
    const aoFavoritar = jest.fn();
    comTema(
      <CartaoDeGrade
        obra={obra({ favorite: true })}
        largura={100}
        aoAbrir={aoAbrir}
        aoFavoritar={aoFavoritar}
      />
    );
    fireEvent.press(screen.getByLabelText("Abrir Berserk, Lendo, 10 de 375 cap."));
    fireEvent.press(screen.getByLabelText("Remover Berserk dos favoritos"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
    expect(aoFavoritar).toHaveBeenCalledTimes(1);
  });

  it("o nome ocupa duas linhas inteiras, sem mostrar o topo da terceira", () => {
    const nome = "JoJo's Bizarre Adventure: Steel Ball Run";
    comTema(
      <>
        <CartaoDeGrade
          obra={obra({ name: nome })}
          largura={100}
          aoAbrir={() => {}}
          aoFavoritar={() => {}}
        />
        <PastaDeGrade serie="Fate" membros={[obra()]} largura={100} aoAbrir={() => {}} />
      </>
    );
    for (const texto of [screen.getByText(nome), screen.getByText("Fate")]) {
      const estilo = StyleSheet.flatten(texto.props.style as TextStyle);
      expect(texto.props.numberOfLines).toBe(2);
      expect(estilo.minHeight).toBe(2 * (estilo.lineHeight ?? 0));
    }
  });
});

describe("a folha de filtros", () => {
  const montar = (criterios: Criterios = {}, tags = ["dark", "seinen"], total = 3) => {
    const aoMudar = jest.fn();
    const aoLimpar = jest.fn();
    const aoFechar = jest.fn();
    comTema(
      <FiltrosDaEstante
        visivel
        criterios={criterios}
        tags={tags}
        total={total}
        aoMudar={aoMudar}
        aoLimpar={aoLimpar}
        aoFechar={aoFechar}
      />
    );
    return { aoMudar, aoLimpar, aoFechar };
  };

  it("ordenar devolve a ordem escolhida, e a atual vem marcada", () => {
    const { aoMudar } = montar({ ordem: "az" });
    expect(screen.getByLabelText("A–Z").props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(screen.getByLabelText("Atrasados"));
    expect(aoMudar).toHaveBeenCalledWith({ ordem: "behind" });
  });

  it("tocar no tipo escolhido desfaz o filtro", () => {
    const { aoMudar } = montar({ tipo: "anime" });
    fireEvent.press(screen.getByLabelText("Anime"));
    expect(aoMudar).toHaveBeenCalledWith({ tipo: "" });
  });

  it("tags entram e saem, e 'todas/qualquer' só aparece com duas ou mais", () => {
    const { aoMudar } = montar({ tags: ["dark"] });
    expect(screen.queryByLabelText("Qualquer tag")).toBeNull();
    fireEvent.press(screen.getByLabelText("#seinen"));
    expect(aoMudar).toHaveBeenCalledWith({ tags: ["dark", "seinen"] });
    fireEvent.press(screen.getByLabelText("#dark"));
    expect(aoMudar).toHaveBeenCalledWith({ tags: [] });
  });

  it("com duas tags, escolhe como combinar", () => {
    const { aoMudar } = montar({ tags: ["dark", "seinen"] });
    fireEvent.press(screen.getByLabelText("Qualquer tag"));
    expect(aoMudar).toHaveBeenCalledWith({ modoTag: "ou" });
  });

  it("sem tags na estante, a seção some", () => {
    montar({}, []);
    expect(screen.queryByText("Tags")).toBeNull();
  });

  it("nota mínima e arquivadas", () => {
    const { aoMudar } = montar();
    fireEvent.press(screen.getByLabelText("Nota 8 ou mais"));
    expect(aoMudar).toHaveBeenCalledWith({ notaMin: 8 });
    fireEvent.press(screen.getByLabelText("Ver só as arquivadas"));
    expect(aoMudar).toHaveBeenCalledWith({ mostrarArquivadas: true });
  });

  it("o rodapé diz quantas obras ficam, e limpar é separado de fechar", () => {
    const { aoLimpar, aoFechar } = montar({}, [], 1);
    fireEvent.press(screen.getByText("Ver 1 obra"));
    expect(aoFechar).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText("Limpar"));
    expect(aoLimpar).toHaveBeenCalledTimes(1);
  });

  // O véu fica FORA da árvore de acessibilidade, de propósito: a folha é
  // `accessibilityViewIsModal`, e o leitor de tela fecha pelo "Ver N obras"
  // ou pelo voltar. Para o dedo, tocar fora fecha.
  it("tocar fora da folha fecha, e o véu não compete com a folha no leitor de tela", () => {
    const { aoFechar } = montar();
    expect(screen.queryByLabelText("Fechar os filtros")).toBeNull();
    fireEvent.press(screen.getByLabelText("Fechar os filtros", { includeHiddenElements: true }));
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});

describe("o que a Estante diz quando não há o que mostrar", () => {
  const uma = [obra()];
  const caso = (criterios: Criterios, todas = uma) =>
    mensagemDeVazio({ carregando: false, visiveis: [], todas, criterios });

  it("estante vazia de verdade leva a adicionar a primeira obra (ADR 0084)", () => {
    expect(caso({}, [])).toEqual({
      titulo: "Estante vazia",
      texto: "Adicione a primeira obra ou escolha entre as mais populares.",
      acao: { tipo: "adicionar", rotulo: "Adicionar obra" },
      outraAcao: { tipo: "descobrir", rotulo: "Explorar populares" },
    });
  });
  it("filtro que não acha nada diz que é o filtro, com o rostinho de quem procurou", () => {
    expect(caso({ tipo: "anime" })).toEqual({
      titulo: "Nada encontrado",
      texto: "Nenhuma obra com essa busca ou esses filtros.",
      rosto: "(・_・?)",
      acao: { tipo: "limpar", rotulo: "Limpar busca e filtros" },
    });
  });
  it("o arquivo vazio fala do arquivo, e deixa sair dele", () => {
    expect(caso({ mostrarArquivadas: true })?.texto).toMatch(/arquivada/);
    expect(caso({ mostrarArquivadas: true })?.acao?.tipo).toBe("sairDoArquivo");
  });
  it("a aba Favoritos ensina a marcar", () => {
    expect(caso({ aba: "favoritos" })).toMatchObject({ titulo: "Nenhum favorito" });
    expect(caso({ aba: "favoritos" })?.texto).toMatch(/estrela/);
    expect(caso({ aba: "favoritos" })?.acao?.tipo).toBe("todas");
  });
  it("a aba sem nada diz que a aba está vazia", () => {
    expect(caso({ aba: "em_pausa" })).toEqual({
      titulo: "Nada por aqui",
      texto: "Nenhuma obra nesta aba.",
      acao: { tipo: "todas", rotulo: "Ver todas" },
    });
  });
  it("carregando, ou com obra na tela, não diz nada", () => {
    expect(
      mensagemDeVazio({ carregando: true, visiveis: [], todas: [], criterios: {} })
    ).toBeNull();
    expect(
      mensagemDeVazio({ carregando: false, visiveis: uma, todas: uma, criterios: {} })
    ).toBeNull();
  });
});
