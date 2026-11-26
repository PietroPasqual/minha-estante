import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- a tela Sobre (Passo 12k, ADR 0047) ----------
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { version: "1.4.2" } },
}));
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Sobre = (jest.requireActual("../../app/sobre") as { default: () => React.ReactElement })
  .default;

let abrir: jest.SpyInstance;

function montar() {
  render(
    <ProvedorDeTema>
      <Sobre />
    </ProvedorDeTema>
  );
}

beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <Sobre />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText("Documentos")).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  abrir = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
});

afterEach(() => abrir.mockRestore());

it("mostra a versão da loja", () => {
  montar();
  expect(screen.getByText("Versão 1.4.2")).toBeTruthy();
});

it.each([
  ["Termos de uso", "https://estanty.com.br/termos.html"],
  ["Política de privacidade", "https://estanty.com.br/privacidade.html"],
  ["Suporte", "https://estanty.com.br/suporte.html"],
])("%s abre %s no navegador", async (titulo, url) => {
  montar();
  await act(async () => {
    fireEvent.press(screen.getByRole("link", { name: titulo }));
  });
  expect(abrir).toHaveBeenCalledWith(url);
  expect(screen.queryByRole("alert")).toBeNull();
});

it("sem navegador, diz o endereço para copiar, e vai ao registro", async () => {
  abrir.mockRejectedValueOnce(new Error("sem navegador"));
  montar();
  await act(async () => {
    fireEvent.press(screen.getByRole("link", { name: "Política de privacidade" }));
  });
  await waitFor(() =>
    expect(screen.getByRole("alert").props.children).toBe(
      "Não deu para abrir o navegador. O endereço é https://estanty.com.br/privacidade.html"
    )
  );
  expect(mockAviso).toHaveBeenCalledWith(
    "não deu para abrir um documento do site",
    expect.any(Error)
  );
  // e a próxima tentativa que dá certo apaga o aviso
  await act(async () => {
    fireEvent.press(screen.getByRole("link", { name: "Suporte" }));
  });
  expect(screen.queryByRole("alert")).toBeNull();
});

it("diz de onde vêm os dados, com o aviso do TMDB", () => {
  montar();
  expect(
    screen.getByText(
      "Capas, títulos, sinopses e capítulos do catálogo vêm de: AniList, MangaDex, MangaUpdates, TMDB, Open Library."
    )
  ).toBeTruthy();
  expect(
    screen.getByText(
      "Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB."
    )
  ).toBeTruthy();
});
