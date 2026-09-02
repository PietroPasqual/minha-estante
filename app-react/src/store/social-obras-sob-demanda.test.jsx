import { beforeEach, describe, expect, it, vi } from "vitest";

const rede = vi.hoisted(() => ({
  listarAmizades: vi.fn(),
  listarGrupos: vi.fn(),
  nomesDe: vi.fn(),
  ultimaObraDeCada: vi.fn(),
  obrasDeVarios: vi.fn(),
  totalVisitas: vi.fn(),
  quemEuSigo: vi.fn(),
  marcarLidaNoServidor: vi.fn(),
}));

vi.mock("../services/socialService", () => ({
  outroLado: (amizade, meuId) => (amizade.de === meuId ? amizade.para : amizade.de),
  listarAmizades: (...args) => rede.listarAmizades(...args),
  listarGrupos: (...args) => rede.listarGrupos(...args),
  nomesDe: (...args) => rede.nomesDe(...args),
  ultimaObraDeCada: (...args) => rede.ultimaObraDeCada(...args),
  obrasDeVarios: (...args) => rede.obrasDeVarios(...args),
  totalVisitas: (...args) => rede.totalVisitas(...args),
  quemEuSigo: (...args) => rede.quemEuSigo(...args),
}));

vi.mock("../services/chatService", () => ({
  naoLidasDoServidor: vi.fn(async () => []),
  marcarLidaNoServidor: (...args) => rede.marcarLidaNoServidor(...args),
}));

vi.mock("../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  curtidasDaPagina: vi.fn(async () => ({})),
  alternarCurtidaAtividade: vi.fn(async () => {}),
  comentariosContagemDaPagina: vi.fn(async () => ({})),
  comentariosDe: vi.fn(async () => []),
  comentar: vi.fn(async () => ({})),
  repostsDaPagina: vi.fn(async () => ({})),
  repostar: vi.fn(async () => {}),
  desfazerRepost: vi.fn(async () => {}),
  contagensDaPagina: vi.fn(async () => null),
}));

vi.mock("../lib/feed", () => ({
  cursorDe: vi.fn(() => null),
  temMais: vi.fn(() => false),
}));

vi.mock("../lib/helpers", () => ({
  normalizar: (texto) => String(texto || "").toLowerCase(),
}));

import { create } from "zustand";
import { criarSocialSlice } from "./socialSlice";

const amizade = (eu, amigo) => ({
  id: `${eu}-${amigo}`,
  de: eu,
  para: amigo,
  status: "aceita",
});

const obra = (amigo, nome = "Berserk") => ({
  id: `${amigo}-${nome}`,
  user_id: amigo,
  name: nome,
  chapter: 42,
  status: "lendo",
  tipo: "manga",
  updated_at: "2026-09-01T12:00:00Z",
});

function adiar() {
  let resolver;
  const promessa = new Promise((resolve) => {
    resolver = resolve;
  });
  return { promessa, resolver };
}

let useStore;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  rede.listarAmizades.mockResolvedValue([]);
  rede.listarGrupos.mockResolvedValue({ grupos: [], membros: {} });
  rede.nomesDe.mockResolvedValue({});
  rede.ultimaObraDeCada.mockResolvedValue([]);
  rede.obrasDeVarios.mockResolvedValue([]);
  rede.totalVisitas.mockResolvedValue(0);
  rede.quemEuSigo.mockResolvedValue(new Set());
  rede.marcarLidaNoServidor.mockResolvedValue(undefined);
  useStore = create((set, get) => ({
    mostrarToast: vi.fn(),
    ...criarSocialSlice(set, get),
    setUser: (user) =>
      set({
        user,
        amizades: [],
        nomes: {},
        grupos: [],
        membrosGrupo: {},
        atividade: {},
        obrasAmigos: null,
      }),
  }));
  useStore.setState({
    user: null,
    amizades: [],
    nomes: {},
    grupos: [],
    membrosGrupo: {},
    atividade: {},
    obrasAmigos: null,
    visitas: 0,
    seguindo: null,
    naoLidas: [],
    naoLidasQuantas: {},
  });
});

describe("estantes dos amigos sob demanda", () => {
  it("o login busca uma linha por amigo e não baixa as estantes completas", async () => {
    const eu = "login-enxuto";
    const amigo = "amigo-login";
    const ultima = obra(amigo);
    rede.listarAmizades.mockResolvedValue([amizade(eu, amigo)]);
    rede.ultimaObraDeCada.mockResolvedValue([ultima]);
    useStore.setState({ user: { id: eu } });

    await useStore.getState().carregarSocial(true);

    await vi.waitFor(() => expect(rede.ultimaObraDeCada).toHaveBeenCalledWith([amigo]));
    await vi.waitFor(() => expect(useStore.getState().atividade[amigo]).toEqual(ultima));
    expect(rede.obrasDeVarios).not.toHaveBeenCalled();
    expect(useStore.getState().obrasAmigos).toBeNull();
  });

  it("a Trilha compartilha a requisição em voo e reutiliza o resultado recente", async () => {
    const eu = "trilha-cache";
    const amigo = "amigo-cache";
    const resposta = adiar();
    const completa = obra(amigo);
    rede.obrasDeVarios.mockReturnValue(resposta.promessa);
    useStore.setState({
      user: { id: eu },
      amizades: [amizade(eu, amigo)],
      obrasAmigos: null,
    });

    const primeira = useStore.getState().carregarObrasAmigos();
    const segunda = useStore.getState().carregarObrasAmigos();
    await vi.waitFor(() => expect(rede.obrasDeVarios).toHaveBeenCalledTimes(1));
    resposta.resolver([completa]);
    await Promise.all([primeira, segunda]);

    expect(useStore.getState().obrasAmigos).toEqual([completa]);
    await useStore.getState().carregarObrasAmigos();
    expect(rede.obrasDeVarios).toHaveBeenCalledTimes(1);
  });

  it("uma resposta atrasada não atravessa a troca de conta", async () => {
    const resposta = adiar();
    rede.obrasDeVarios.mockReturnValue(resposta.promessa);
    useStore.setState({
      user: { id: "conta-A" },
      amizades: [amizade("conta-A", "amigo-A")],
      obrasAmigos: null,
    });

    const carga = useStore.getState().carregarObrasAmigos();
    await vi.waitFor(() => expect(rede.obrasDeVarios).toHaveBeenCalledTimes(1));
    useStore.getState().setUser({ id: "conta-B" });
    resposta.resolver([obra("amigo-A")]);
    await carga;

    expect(useStore.getState().obrasAmigos).toBeNull();
  });

  it("mantém o fallback para banco que ainda não tem o RPC", async () => {
    const eu = "banco-legado";
    const amigo = "amigo-legado";
    const completa = obra(amigo);
    rede.listarAmizades.mockResolvedValue([amizade(eu, amigo)]);
    rede.ultimaObraDeCada.mockResolvedValue(null);
    rede.obrasDeVarios.mockResolvedValue([completa]);
    useStore.setState({ user: { id: eu }, obrasAmigos: null });

    await useStore.getState().carregarSocial(true);

    await vi.waitFor(() => expect(rede.obrasDeVarios).toHaveBeenCalledWith([amigo]));
    await vi.waitFor(() => expect(useStore.getState().atividade[amigo]).toEqual(completa));
    expect(useStore.getState().obrasAmigos).toEqual([completa]);
  });

  it("duas cargas simultâneas do social usam a mesma consulta", async () => {
    const resposta = adiar();
    rede.listarAmizades.mockReturnValue(resposta.promessa);
    useStore.setState({ user: { id: "social-em-voo" } });

    const primeira = useStore.getState().carregarSocial();
    const segunda = useStore.getState().carregarSocial();
    expect(rede.listarAmizades).toHaveBeenCalledTimes(1);
    resposta.resolver([]);
    await Promise.all([primeira, segunda]);

    expect(rede.listarAmizades).toHaveBeenCalledTimes(1);
  });

  it("falha ao marcar leitura não vaza uma rejeição assíncrona", async () => {
    rede.marcarLidaNoServidor.mockRejectedValue(new Error("500"));
    useStore.setState({ naoLidasQuantas: { "amigo:fora": 1 } });

    await expect(
      useStore.getState().marcarLidaNoServidor("amigo", "fora")
    ).resolves.toBeUndefined();
    expect(useStore.getState().naoLidasQuantas["amigo:fora"]).toBeUndefined();
  });
});
