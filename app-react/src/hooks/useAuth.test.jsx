import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, act, waitFor } from "@testing-library/react";

let dispararAuth = null;
const canais = [];

vi.mock("../lib/supabase", () => ({
  sb: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1", email: "p@x.com" } } } }),
      onAuthStateChange: (cb) => {
        dispararAuth = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    channel: (nome) => {
      canais.push(nome);
      const c = { on: () => c, subscribe: () => c };
      return c;
    },
    removeChannel: () => {
      canais.pop();
    },
  },
}));

const listarObras = vi.fn(async () => []);
vi.mock("../services/estanteService", () => ({
  listarObras: (...a) => listarObras(...a),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
const buscarPerfil = vi.fn(async () => null);
// `reivindicarNick` entra aqui porque o `useAuth` passou a chamá-lo no
// mesmo caminho — e a primeira versão do dublê, sem ele, derrubou este
// teste com "expected undefined": a chamada a uma função inexistente
// caía no `catch` do hook e o perfil nunca chegava ao store.
//
// O dublê devolve `null`, que é o que a função de verdade devolve em
// toda abertura de quem já tem perfil.
vi.mock("../services/perfilService", () => ({
  buscarPerfil: (...a) => buscarPerfil(...a),
  reivindicarNick: vi.fn(async () => null),
}));
vi.mock("../services/socialService", () => ({
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useAuth } from "./useAuth";
import { useRealtimeObras } from "./useRealtimeObras";
import { useStore } from "../store/useStore";

function App() {
  useAuth();
  useRealtimeObras();
  return <p>ok</p>;
}

// O Supabase renova o token de hora em hora e entrega um objeto `user`
// novo a cada evento. Se o app reagir à troca de objeto (em vez do id),
// recarrega tudo e recria os canais sem necessidade.
describe("renovação de sessão não recarrega o app", () => {
  beforeEach(() => {
    localStorage.clear();
    canais.length = 0;
    listarObras.mockClear();
    useStore.setState({ user: null, obras: [], carregando: false, novidades: {} });
  });
  afterEach(cleanup);

  it("carrega a estante uma vez ao entrar", async () => {
    render(<App />);
    await waitFor(() => expect(listarObras).toHaveBeenCalledTimes(1));
  });

  it("renovar o token não recarrega a estante", async () => {
    render(<App />);
    await waitFor(() => expect(listarObras).toHaveBeenCalledTimes(1));

    // mesmo usuário, objeto novo — é o que o Supabase entrega
    await act(async () => {
      dispararAuth("TOKEN_REFRESHED", { user: { id: "u1", email: "p@x.com" } });
    });
    await new Promise((r) => setTimeout(r, 50));

    expect(listarObras).toHaveBeenCalledTimes(1); // continua uma vez só
  });

  it("renovar o token não recria os canais de tempo real", async () => {
    render(<App />);
    await waitFor(() => expect(canais.length).toBe(1));
    const antes = canais[0];

    await act(async () => {
      dispararAuth("TOKEN_REFRESHED", { user: { id: "u1", email: "p@x.com" } });
    });
    await new Promise((r) => setTimeout(r, 50));

    expect(canais).toHaveLength(1);
    expect(canais[0]).toBe(antes);
  });

  it("trocar de conta recarrega, como deve", async () => {
    render(<App />);
    await waitFor(() => expect(listarObras).toHaveBeenCalledTimes(1));

    await act(async () => {
      dispararAuth("SIGNED_IN", { user: { id: "OUTRO", email: "b@x.com" } });
    });
    await waitFor(() => expect(listarObras).toHaveBeenCalledTimes(2));
  });
});

// ---------- login marca o aparelho como "já sabe o que é o Estanty" ----------
// É esse flag que a PortaDeEntrada lê para pular a apresentação da
// próxima vez. Sem ele, quem já tem conta veria a apresentação de novo a
// cada login em um aparelho novo — e nunca deixaria de ver, porque nada
// jamais grava o "1".
describe("sessão válida marca o aparelho", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({ user: null, obras: [], carregando: false, novidades: {} });
  });
  afterEach(cleanup);

  it("grava o flag assim que a sessão inicial carrega", async () => {
    render(<App />);
    await waitFor(() => expect(localStorage.getItem("estante:ja-entrou")).toBe("1"));
  });
});

// ---------- a busca do perfil não pode vencer a troca de conta ----------
// A conta A loga com a rede lenta; antes da resposta chegar, a pessoa já
// trocou para a conta B. Sem uma guarda, a resposta atrasada de A
// sobrescreve o perfil de B que já estava certo na tela.
describe("trocar de conta rápido não deixa a busca de perfil antiga vencer", () => {
  beforeEach(() => {
    localStorage.clear();
    listarObras.mockClear();
    buscarPerfil.mockReset();
    useStore.setState({ user: null, obras: [], perfil: null, carregando: false, novidades: {} });
  });
  afterEach(cleanup);

  it("a resposta de A que chega depois de B já ter entrado não sobrescreve o perfil de B", async () => {
    let resolverA;
    buscarPerfil.mockImplementation((userId) => {
      if (userId === "u1") return new Promise((r) => (resolverA = r));
      return Promise.resolve({ user_id: userId, display_name: "Pessoa B" });
    });

    render(<App />);
    await waitFor(() => expect(listarObras).toHaveBeenCalledTimes(1));

    await act(async () => {
      dispararAuth("SIGNED_IN", { user: { id: "u2", email: "b@x.com" } });
    });
    await waitFor(() => expect(useStore.getState().perfil?.display_name).toBe("Pessoa B"));

    // a resposta atrasada de A só chega agora, depois de B já estar na tela
    await act(async () => {
      resolverA({ user_id: "u1", display_name: "Pessoa A (velho)" });
    });
    await new Promise((r) => setTimeout(r, 50));

    expect(useStore.getState().perfil?.display_name).toBe("Pessoa B");
  });
});
