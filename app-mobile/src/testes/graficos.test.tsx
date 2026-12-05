import { render, screen } from "@testing-library/react-native";

import { GraficoDeBarras, MapaDeCalor } from "@/componentes/Graficos";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";

// ---------- os gráficos das Estatísticas (ADR 0037) ----------
const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const altura = (chave: string) =>
  (screen.getByTestId(`barra-${chave}`).props.style as { height: string }).height;

describe("as barras", () => {
  it("a maior ocupa o alto; a pequena tem piso, e não some", () => {
    comTema(
      <GraficoDeBarras
        titulo="Teste"
        barras={[
          { chave: "a", rotulo: "a", valor: 1 },
          { chave: "b", rotulo: "b", valor: 900 },
        ]}
      />
    );
    expect(altura("b")).toBe("85%");
    expect(altura("a")).toBe("6%");
  });

  it("o piso é de quem chama (os meses usam 2%)", () => {
    comTema(
      <GraficoDeBarras
        titulo="Teste"
        piso={2}
        barras={[
          { chave: "a", rotulo: "a", valor: 1 },
          { chave: "b", rotulo: "b", valor: 900 },
        ]}
      />
    );
    expect(altura("a")).toBe("2%");
  });

  it("zero não desenha barra nem número, e o rótulo diz tudo por extenso", () => {
    comTema(
      <GraficoDeBarras
        titulo="Semanas"
        formatar={(v) => `${v} cap.`}
        barras={[
          { chave: "a", rotulo: "seg", valor: 0 },
          { chave: "b", rotulo: "ter", valor: 3 },
        ]}
      />
    );
    expect(screen.queryByTestId("barra-a")).toBeNull();
    expect(screen.getByLabelText("Semanas. seg: 0 cap.; ter: 3 cap..")).toBeTruthy();
  });
});

// O `.bar` do site: a barra comum é a superfície com a borda na tinta, e
// a do destaque é o vermelho. Com a `linha` e a `surface2`, a comum quase
// sumia nos dois temas ("Como você dá nota" parecia sem barras).
describe("a cor das barras", () => {
  const estilo = (chave: string) =>
    screen.getByTestId(`barra-${chave}`).props.style as {
      borderColor: string;
      backgroundColor: string;
    };

  it.each(["claro", "escuro"] as const)("no %s, a comum tem a borda na tinta", (tema) => {
    render(
      <ProvedorDeTema escolhaInicial={tema}>
        <GraficoDeBarras
          titulo="Teste"
          barras={[
            { chave: "comum", rotulo: "a", valor: 2 },
            { chave: "agora", rotulo: "b", valor: 5, destaque: true },
          ]}
        />
      </ProvedorDeTema>
    );
    expect(estilo("comum")).toMatchObject({
      borderColor: cores[tema].ink,
      backgroundColor: cores[tema].surface,
    });
    expect(estilo("agora")).toMatchObject({
      borderColor: cores[tema].red,
      backgroundColor: cores[tema].red,
    });
  });
});

describe("o mapa", () => {
  const dia = (n: number, total: number, nivel: number) => ({
    dia: `2026-09-${String(n).padStart(2, "0")}`,
    total,
    nivel,
  });

  it("diz quantos dias tiveram leitura e qual foi o maior", () => {
    comTema(<MapaDeCalor dias={[dia(1, 0, 0), dia(2, 3, 1), dia(3, 9, 4), dia(4, 1, 1)]} />);
    expect(
      screen.getByLabelText("Mapa dos últimos 4 dias: 3 dias com leitura, e o maior teve 9.")
    ).toBeTruthy();
  });

  it("um dia só, no singular; nenhum, dito", () => {
    const { unmount } = comTema(<MapaDeCalor dias={[dia(1, 2, 4), dia(2, 0, 0)]} />);
    expect(
      screen.getByLabelText("Mapa dos últimos 2 dias: 1 dia com leitura, e o maior teve 2.")
    ).toBeTruthy();
    unmount();
    comTema(<MapaDeCalor dias={[dia(1, 0, 0)]} />);
    expect(screen.getByLabelText("Mapa dos últimos 1 dias: nenhum dia com leitura.")).toBeTruthy();
  });
});
