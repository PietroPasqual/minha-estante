import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { IconeChama } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { borda } from "@/design/tokens";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- a Pilha leva às Estatísticas (Passo 12a, ADR 0037) ----------
// Só o caminho novo: os cartões da Pilha têm testes próprios
// (`CartoesDaPilha`), e o resto da tela é a montagem deles.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
}));
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));

let mockObras: Obra[] = [];
let mockHistoria: { delta: number; created_at: string }[] = [];
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({
    todas: async () => mockObras,
    listar: async () => [],
    leituras: { desde: async () => mockHistoria, recentes: async () => [] },
  }),
}));
jest.mock("@/recursos/estante/avisos", () => ({
  ouvirEstante: () => () => {},
  versaoDaEstante: () => 0,
}));
jest.mock("@/recursos/leituras/contexto", () => ({ recarregarHistoria: async () => null }));
jest.mock("@/recursos/sessao/contexto", () => ({
  obterRepositorioDaSessao: async () => ({ ler: async () => ({ sessao: null }) }),
}));
// A grade do primeiro uso pede as populares: aqui, nenhuma.
jest.mock("@/recursos/descobrir/contexto", () => ({
  fonteDaDescoberta: () => ({ rpc: async () => ({ data: [], error: null }) }),
}));
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({ diagnostico: async () => ({ pendentes: 0, quarentena: 0 }) }),
}));

const Pilha = (
  jest.requireActual("../../app/(abas)/index") as { default: () => React.ReactElement }
).default;

const obra: Obra = {
  id: "o1",
  name: "Berserk",
  chapter: 10,
  lastChapter: null,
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
};

const montar = () =>
  render(
    <ProvedorDeTema>
      <Pilha />
    </ProvedorDeTema>
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockHistoria = [];
});

it("com estante, o caminho para as estatísticas aparece e leva até elas", async () => {
  mockObras = [obra];
  montar();
  // antes de a estante ser lida, nada: ainda não se sabe se há o que contar
  expect(screen.queryByRole("button", { name: "Ver estatísticas" })).toBeNull();
  // o atalho é a linha do Steely: o quadro do ícone, o nome e a seta (ADR 0062)
  const atalho = await screen.findByRole("button", { name: "Ver estatísticas" });
  expect(within(atalho).getByText("Estatísticas")).toBeTruthy();
  fireEvent.press(atalho);
  expect(mockPush).toHaveBeenCalledWith("/estatisticas");
});

it("a meta só informa: o cartão dela é o discreto, e o da mesa, não (ADR 0078)", async () => {
  mockObras = [obra];
  montar();
  const atalho = await screen.findByRole("button", { name: "Ver estatísticas" });
  const cartoes = screen.UNSAFE_getAllByType(Cartao);
  const daMeta = cartoes.filter((c) =>
    within(c).queryByRole("button", { name: "Ver estatísticas" })
  );
  expect(daMeta).toHaveLength(1);
  const [meta] = daMeta as [ReactTestInstance];
  expect(meta.props.discreto).toBe(true);
  expect(within(meta).getByRole("button", { name: "Ver estatísticas" })).toBe(atalho);
  const outros = cartoes.filter((c) => c !== meta);
  expect(outros.length).toBeGreaterThan(0);
  for (const c of outros) expect(c.props.discreto).toBeFalsy();
});

it("dentro da meta, nada mais grosso que a borda do cartão", async () => {
  mockObras = [obra];
  mockHistoria = [{ delta: 1, created_at: new Date().toISOString() }];
  montar();
  await screen.findByLabelText(/^Sequência de /);
  const [meta] = screen
    .UNSAFE_getAllByType(Cartao)
    .filter((c) => within(c).queryByRole("button", { name: "Ver estatísticas" })) as [
    ReactTestInstance,
  ];
  const estilo = (no: ReactTestInstance) => StyleSheet.flatten(no.props.style as ViewStyle) ?? {};
  const barra = within(meta).getByLabelText(/capítulos nesta semana$/);
  expect(estilo(barra).borderWidth).toBeUndefined();
  expect(estilo(barra).height).toBe(10);
  const selo = within(meta).getByLabelText(/^Sequência de /);
  expect(estilo(selo).borderWidth).toBe(borda.fina);
  const vistas = meta.findAll((n) => n.type === View).slice(1);
  for (const v of vistas) expect(estilo(v).borderWidth ?? 0).toBeLessThanOrEqual(borda.fina);
  const divisorias = vistas.filter((v) => {
    const { height } = estilo(v);
    return typeof height === "number" && height <= borda.padrao && !v.props.children;
  });
  expect(divisorias.length).toBeGreaterThan(0);
  for (const d of divisorias) expect(estilo(d).height).toBe(borda.fina);
});

it("no primeiro uso, não: não há o que contar", async () => {
  mockObras = [];
  montar();
  await waitFor(() => expect(screen.getByText(/Trazer minha lista do AniList/)).toBeTruthy());
  expect(screen.queryByRole("button", { name: "Ver estatísticas" })).toBeNull();
});

// ---------- a chama do site no lugar do 🔥 (Passo 16d, ADR 0059) ----------
// Acesa quando hoje já foi lido; só o contorno quando a sequência está
// viva mas hoje ainda não.
describe("a sequência", () => {
  const diasAtras = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const chama = async () =>
    (await screen.findByLabelText(/^Sequência de /)) &&
    screen.UNSAFE_getByType(IconeChama).props.acesa;

  it("lido hoje: a chama acesa", async () => {
    mockObras = [obra];
    mockHistoria = [
      { delta: 1, created_at: diasAtras(1) },
      { delta: 1, created_at: new Date().toISOString() },
    ];
    montar();
    expect(await chama()).toBe(true);
  });

  it("ainda não hoje: a chama apagada", async () => {
    mockObras = [obra];
    mockHistoria = [{ delta: 1, created_at: diasAtras(1) }];
    montar();
    expect(await chama()).toBe(false);
  });
});
