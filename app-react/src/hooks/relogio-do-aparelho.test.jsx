import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// ---------- o relógio do aparelho, avisado uma vez ----------
// Em 24/09 o Firefox de um amigo do dono mandava um token vencido havia
// 22h36, e o supabase-js não renovava porque o relógio do aparelho dizia
// que ainda valia. O `useAuth` compara a hora de emissão do token NOVO
// (evento TOKEN_REFRESHED) com a do aparelho, e avisa uma vez.
import { render, cleanup, act } from "@testing-library/react";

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
import { useStore } from "../store/useStore";

const b64url = (o) =>
  btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const tokenEmitidoEm = (iatS) =>
  `${b64url({ alg: "ES256" })}.${b64url({ sub: "u1", role: "authenticated", iat: iatS })}.x`;
const sessao = (token) => ({ access_token: token, user: { id: "u1", email: "p@x.com" } });

function App() {
  useAuth();
  return <p>ok</p>;
}

const mostrarToast = vi.fn();
// Só os avisos do relógio: o resto do login (social, perfil) tem os
// avisos dele, e não é o assunto aqui.
const avisosDoRelogio = () =>
  mostrarToast.mock.calls.map(([m]) => String(m)).filter((m) => /relógio/.test(m));
beforeEach(() => {
  localStorage.clear();
  mostrarToast.mockClear();
  useStore.setState({ user: null, obras: [], carregando: false, novidades: {}, mostrarToast });
});
afterEach(cleanup);

// A ordem importa: o aviso é UMA vez por abertura do app, e o módulo é
// o mesmo nos três testes.
describe("o aviso do relógio errado", () => {
  it("login restaurado com token antigo NÃO é relógio errado", async () => {
    render(<App />);
    await act(async () => {});
    const deOntem = Math.floor(Date.now() / 1000) - 86400;
    act(() => dispararAuth("SIGNED_IN", sessao(tokenEmitidoEm(deOntem))));
    act(() => dispararAuth("INITIAL_SESSION", sessao(tokenEmitidoEm(deOntem))));
    expect(avisosDoRelogio()).toEqual([]);
  });

  it("renovação com o relógio certo não avisa nada", async () => {
    render(<App />);
    await act(async () => {});
    const agora = Math.floor(Date.now() / 1000);
    act(() => dispararAuth("TOKEN_REFRESHED", sessao(tokenEmitidoEm(agora))));
    expect(avisosDoRelogio()).toEqual([]);
  });

  it("renovação com o aparelho um dia atrasado avisa, e uma vez só", async () => {
    render(<App />);
    await act(async () => {});
    // o servidor emitiu o token "amanhã", pelo relógio deste aparelho
    const amanha = Math.floor(Date.now() / 1000) + 86400;
    act(() => dispararAuth("TOKEN_REFRESHED", sessao(tokenEmitidoEm(amanha))));
    expect(avisosDoRelogio()).toHaveLength(1);
    expect(avisosDoRelogio()[0]).toMatch(/24 h atrasado/);
    expect(avisosDoRelogio()[0]).toMatch(/Acerte a data e a hora/);

    act(() => dispararAuth("TOKEN_REFRESHED", sessao(tokenEmitidoEm(amanha))));
    expect(avisosDoRelogio()).toHaveLength(1);
  });
});
