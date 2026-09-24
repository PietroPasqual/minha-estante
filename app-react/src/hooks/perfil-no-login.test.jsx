import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

// ---------- as molduras cedidas chegam no login, à parte do perfil ----------
// `supabase/molduras-cedidas.sql`: o painel cede, a conta lê as suas. O
// `useAuth` busca junto com o perfil e guarda num campo PRÓPRIO do store
// — fora do `perfil`, que várias telas trocam inteiro ao salvar.

let dispararAuth = null;

vi.mock("../lib/supabase", () => ({
  sb: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1", email: "p@x.com" } } } }),
      onAuthStateChange: (cb) => {
        dispararAuth = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
    channel: () => {
      const c = { on: () => c, subscribe: () => c };
      return c;
    },
    removeChannel: () => {},
  },
}));

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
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
vi.mock("../services/socialService", () => ({
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

const buscarPerfil = vi.fn(async (id) => ({ user_id: id, moldura: "sombra" }));
const moldurasCedidas = vi.fn(async () => []);
const salvarPerfil = vi.fn(async (id, c) => ({ user_id: id, moldura: "sombra", ...c }));
vi.mock("../services/perfilService", () => ({
  buscarPerfil: (...a) => buscarPerfil(...a),
  reivindicarNick: vi.fn(async () => null),
  moldurasCedidas: (...a) => moldurasCedidas(...a),
  salvarPerfil: (...a) => salvarPerfil(...a),
}));
const retomarAvatarPendente = vi.fn(async () => null);
vi.mock("../services/avatarService", () => ({
  retomarAvatarPendente: (...a) => retomarAvatarPendente(...a),
}));

import { useAuth } from "./useAuth";
import { useStore } from "../store/useStore";

function App() {
  useAuth();
  return <p>ok</p>;
}

describe("as molduras cedidas no login", () => {
  beforeEach(() => {
    localStorage.clear();
    buscarPerfil.mockClear();
    moldurasCedidas.mockReset();
    useStore.setState({ user: null, perfil: null, moldurasCedidas: [], obras: [] });
  });
  afterEach(() => cleanup());

  it("guarda no store as cedidas da conta que entrou", async () => {
    moldurasCedidas.mockImplementation(async (id) => (id === "u1" ? ["sombra", "chama"] : []));
    render(<App />);
    await waitFor(() => expect(useStore.getState().moldurasCedidas).toEqual(["sombra", "chama"]));
    expect(moldurasCedidas).toHaveBeenCalledWith("u1");
    // e o perfil chega do mesmo jeito, sem a cortesia misturada nele
    await waitFor(() => expect(useStore.getState().perfil?.user_id).toBe("u1"));
    expect(useStore.getState().perfil).not.toHaveProperty("moldurasCedidas");
  });

  it("falhar a busca deixa a lista vazia e o perfil intacto", async () => {
    moldurasCedidas.mockImplementation(async () => {
      throw new Error("rede caiu");
    });
    render(<App />);
    await waitFor(() => expect(useStore.getState().perfil?.user_id).toBe("u1"));
    expect(useStore.getState().moldurasCedidas).toEqual([]);
  });

  it("trocar de conta não deixa a cortesia de quem saiu", async () => {
    moldurasCedidas.mockImplementation(async (id) => (id === "u1" ? ["sombra"] : []));
    render(<App />);
    await waitFor(() => expect(useStore.getState().moldurasCedidas).toEqual(["sombra"]));

    dispararAuth("SIGNED_IN", { user: { id: "u2", email: "b@x.com" } });
    await waitFor(() => expect(useStore.getState().user?.id).toBe("u2"));
    await waitFor(() => expect(moldurasCedidas).toHaveBeenCalledWith("u2"));
    expect(useStore.getState().moldurasCedidas).toEqual([]);
  });
});

// ---------- a troca de foto que a aba anterior não terminou ----------
// lib/avatarPendente.js: o Android derrubava a aba logo depois do envio.
// Na abertura seguinte, com o perfil já na mão, o login conclui a troca.
describe("a foto pendente é concluída no login", () => {
  beforeEach(() => {
    localStorage.clear();
    buscarPerfil.mockClear();
    retomarAvatarPendente.mockReset();
    useStore.setState({ user: null, perfil: null, moldurasCedidas: [], obras: [] });
  });
  afterEach(() => cleanup());

  it("pergunta com o perfil que chegou, e põe no store o perfil com a foto", async () => {
    retomarAvatarPendente.mockImplementation(async (id) => ({
      user_id: id,
      moldura: "sombra",
      avatar_url: "https://x/u1/nova.jpg",
    }));
    render(<App />);
    await waitFor(() =>
      expect(useStore.getState().perfil?.avatar_url).toBe("https://x/u1/nova.jpg")
    );
    const [id, perfil, salvar] = retomarAvatarPendente.mock.calls[0];
    expect(id).toBe("u1");
    expect(perfil).toMatchObject({ user_id: "u1", moldura: "sombra" });
    expect(typeof salvar).toBe("function");
  });

  it("nada pendente: o perfil fica o que chegou", async () => {
    retomarAvatarPendente.mockResolvedValue(null);
    render(<App />);
    await waitFor(() => expect(retomarAvatarPendente).toHaveBeenCalled());
    expect(useStore.getState().perfil).toMatchObject({ user_id: "u1", moldura: "sombra" });
    expect(useStore.getState().perfil?.avatar_url).toBeUndefined();
  });

  // Apontado na revisão do PR #314: a conta que ainda não tem linha em
  // `perfis` também troca de foto, e a retomada não pode pular ela.
  it("conta sem perfil ainda: a retomada roda do mesmo jeito", async () => {
    buscarPerfil.mockResolvedValueOnce(null);
    retomarAvatarPendente.mockImplementation(async (id) => ({
      user_id: id,
      avatar_url: "https://x/u1/nova.jpg",
    }));
    render(<App />);
    await waitFor(() =>
      expect(useStore.getState().perfil?.avatar_url).toBe("https://x/u1/nova.jpg")
    );
    const [id, perfil] = retomarAvatarPendente.mock.calls[0];
    expect(id).toBe("u1");
    expect(perfil).toBeNull();
  });

  it("a retomada falha: o perfil que chegou continua na tela", async () => {
    retomarAvatarPendente.mockRejectedValue(new Error("rede"));
    render(<App />);
    await waitFor(() => expect(retomarAvatarPendente).toHaveBeenCalled());
    expect(useStore.getState().perfil).toMatchObject({ user_id: "u1", moldura: "sombra" });
  });
});
