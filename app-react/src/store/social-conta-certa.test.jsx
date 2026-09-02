import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listarAmizades = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../services/socialService", async (real) => ({
  ...(await real()),
  listarAmizades: (...a) => listarAmizades(...a),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  ultimaObraDeCada: vi.fn(async () => []),
  obrasDeVarios: vi.fn(async () => []),
  totalVisitas: vi.fn(async () => 0),
  quemEuSigo: vi.fn(async () => new Set()),
  listarIdsPublicos: vi.fn(async () => []),
}));
vi.mock("../services/chatService", () => ({
  listarConversas: vi.fn(async () => []),
  naoLidasDe: vi.fn(async () => []),
}));

import { useStore } from "./useStore";

// ---------- o social de quem saiu, na sessão de quem entrou ----------
// `carregarSocial` lê `get().user`, vai à rede e escreve com `set()` —
// seis vezes, contando os complementos que não travam a tela. Entre o
// "vai" e o "escreve" a pessoa pode ter trocado de conta, e o `setUser`
// acabara de zerar amizades, grupos e nomes justamente para isso não
// acontecer.

const amizadeDeA = { id: "am1", de: "A", para: "X", status: "aceita" };

beforeEach(() => {
  localStorage.clear();
  listarAmizades.mockReset();
  listarAmizades.mockResolvedValue([]);
  useStore.setState({ user: null, amizades: [], nomes: {}, grupos: [] });
});

afterEach(() => vi.restoreAllMocks());

describe("carregarSocial respeita a conta ativa", () => {
  it("a resposta atrasada de A não é escrita na sessão de B", async () => {
    let responder;
    listarAmizades.mockImplementation(() => new Promise((r) => (responder = r)));

    useStore.setState({ user: { id: "A" } });
    const carga = useStore.getState().carregarSocial(true);

    useStore.getState().setUser({ id: "B" });

    responder([amizadeDeA]);
    await carga;

    expect(useStore.getState().amizades, "o social de A caiu na sessão de B").toEqual([]);
  });

  it("a resposta da própria conta é escrita normalmente", async () => {
    listarAmizades.mockResolvedValue([amizadeDeA]);
    useStore.setState({ user: { id: "A" } });
    await useStore.getState().carregarSocial(true);
    expect(useStore.getState().amizades).toHaveLength(1);
  });
});

// ---------- o relógio de 30s era global ----------
// Ele existe para a aba Social não repetir a busca logo depois do login.
// Sendo um número só, trocar de conta em menos de 30 segundos fazia a
// carga ser PULADA para a conta nova — e o `setUser` acabara de zerar
// tudo. A pessoa entrava e ficava sem social nenhum até o relógio vencer.
// O relógio é estado de MÓDULO e sobrevive entre os testes deste arquivo
// — como sobrevive no app entre duas telas. Cada teste usa a sua conta
// para não herdar o relógio do anterior; foi o próprio arquivo que
// tropeçou nisso primeiro.
describe("o relógio da busca é por conta", () => {
  it("não pula a carga de outra conta que acabou de entrar", async () => {
    useStore.setState({ user: { id: "C" } });
    await useStore.getState().carregarSocial();
    expect(listarAmizades).toHaveBeenCalledTimes(1);

    useStore.getState().setUser({ id: "D" });
    await useStore.getState().carregarSocial();
    expect(
      listarAmizades,
      "a conta D ficou sem social por causa do relógio de C"
    ).toHaveBeenCalledTimes(2);
  });

  // O que o relógio existe para fazer continua valendo dentro da conta.
  it("mas ainda evita repetir na mesma conta", async () => {
    useStore.setState({ user: { id: "E" } });
    await useStore.getState().carregarSocial();
    await useStore.getState().carregarSocial();
    expect(listarAmizades).toHaveBeenCalledTimes(1);
  });

  it("e forçar continua passando por cima dele", async () => {
    useStore.setState({ user: { id: "F" } });
    await useStore.getState().carregarSocial();
    await useStore.getState().carregarSocial(true);
    expect(listarAmizades).toHaveBeenCalledTimes(2);
  });
});
