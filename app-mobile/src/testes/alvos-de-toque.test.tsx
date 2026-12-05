import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, type Insets, type ViewStyle } from "react-native";

import { AbasDoPerfil, CartaoDoPerfil } from "@/componentes/CartoesDoPerfil";
import { Estrelas } from "@/componentes/Estrelas";
import { ProvedorDeTema } from "@/design/tema";

// ---------- os alvos que a varredura da prévia achou (Passo 16t, ADR 0070) ----------
// A prévia mede o tamanho desenhado de cada controle; aqui se mede o que o
// dedo alcança: o desenho mais o `hitSlop`. 48 é o alvo do Android (o do
// iOS é 44), e 24 é o mínimo da WCAG 2.5.8 para o que fica lado a lado.
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

function alcance(no: { props: { style?: unknown; hitSlop?: number | Insets } }) {
  const s = StyleSheet.flatten(no.props.style as ViewStyle) ?? {};
  const folga = no.props.hitSlop;
  const lado = (k: keyof Insets) => (typeof folga === "number" ? folga : (folga?.[k] ?? 0));
  const altura = Number(s.height ?? s.minHeight ?? 0);
  const largura = Number(s.width ?? s.minWidth ?? 0);
  return {
    altura: altura + lado("top") + lado("bottom"),
    largura: largura + lado("left") + lado("right"),
  };
}

describe("as estrelas da nota", () => {
  it("cada metade tem 24 de largura e 48 de altura (eram 15)", () => {
    comTema(<Estrelas nota={null} aoMudar={() => {}} />);
    const metades = screen.getAllByRole("button");
    expect(metades).toHaveLength(10);
    for (const m of metades) {
      expect(alcance(m)).toEqual({ altura: 48, largura: 24 });
    }
  });

  it("a meia estrela é desenhada só na nota ímpar", () => {
    const { rerender } = comTema(<Estrelas nota={7} aoMudar={() => {}} />);
    expect(screen.getAllByTestId("meia-estrela")).toHaveLength(1);
    rerender(
      <ProvedorDeTema>
        <Estrelas nota={8} aoMudar={() => {}} />
      </ProvedorDeTema>
    );
    expect(screen.queryByTestId("meia-estrela")).toBeNull();
  });

  it("tocar dá a nota, e tocar de novo na mesma limpa", () => {
    const aoMudar = jest.fn();
    comTema(<Estrelas nota={5} aoMudar={aoMudar} />);
    fireEvent.press(screen.getByLabelText("Dar nota 3"));
    fireEvent.press(screen.getByLabelText("Dar nota 5"));
    expect(aoMudar.mock.calls).toEqual([[3], [null]]);
  });
});

describe("o Perfil", () => {
  it("o recolher do cartão alcança 48", () => {
    comTema(
      <CartaoDoPerfil alca="Diário">
        <></>
      </CartaoDoPerfil>
    );
    const r = alcance(screen.getByRole("button", { name: "Recolher Diário" }));
    expect(r.altura).toBeGreaterThanOrEqual(48);
    expect(r.largura).toBeGreaterThanOrEqual(48);
  });

  it("as abas Perfil e Configurações alcançam 48 de altura", () => {
    comTema(<AbasDoPerfil ativa="perfil" />);
    for (const nome of ["Perfil", "Configurações"]) {
      expect(alcance(screen.getByRole("tab", { name: nome })).altura).toBeGreaterThanOrEqual(48);
    }
  });
});
