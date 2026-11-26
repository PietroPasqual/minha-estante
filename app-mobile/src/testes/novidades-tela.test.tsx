import { render, screen } from "@testing-library/react-native";

import { CartaoDaObra } from "@/componentes/CartaoDaObra";
import { ProvedorDeTema } from "@/design/tema";
import type { Obra } from "@/recursos/estante/repositorio";

// O card importa o `BotaoReler`, que importa Tela.tsx e com ela o
// expo-router — ESM que o Jest não carrega.
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

// ---------- o selo de capítulo novo (ADR 0032) ----------
const obra = (campos: Partial<Obra> = {}): Obra =>
  ({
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
    releituras: [],
    finalizacoes: [],
    volumes: [],
    temporada: null,
    ...campos,
  }) as Obra;

const montar = (o: Obra, novos?: number) =>
  render(
    <ProvedorDeTema>
      <CartaoDaObra
        obra={o}
        aoAbrir={() => {}}
        aoAvancar={() => {}}
        aoReler={() => {}}
        aoFavoritar={() => {}}
        novos={novos}
      />
    </ProvedorDeTema>
  );

describe("o selo de capítulo novo no card", () => {
  it("o texto da web, e o rótulo do botão por extenso", () => {
    montar(obra(), 3);
    expect(screen.getByText("🆕 3 novos")).toBeTruthy();
    expect(
      screen.getByLabelText("Abrir Berserk, Lendo, 10 de 375 cap., 3 capítulos novos")
    ).toBeTruthy();
  });

  it("um só, no singular; anime fala de episódio", () => {
    montar(obra({ tipo: "anime", lastChapter: 24 }), 1);
    expect(screen.getByText("🆕 1 novo")).toBeTruthy();
    expect(
      screen.getByLabelText("Abrir Berserk, Lendo, 10 de 24 ep., 1 episódio novo")
    ).toBeTruthy();
  });

  it("sem novidade, sem selo", () => {
    montar(obra(), 0);
    expect(screen.queryByText(/🆕/)).toBeNull();
    expect(screen.getByLabelText("Abrir Berserk, Lendo, 10 de 375 cap.")).toBeTruthy();
  });
});
