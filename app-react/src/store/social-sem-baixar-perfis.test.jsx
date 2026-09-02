import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// A busca que este teste guarda contra a volta chamava-se
// `listarIdsPublicos`. Ela continua declarada aqui de propósito: o mock
// não precisa que o módulo real a exporte, e assim o espião pega tanto a
// volta da função quanto a volta da CHAMADA.
const listarIdsPublicos = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../services/socialService", async (real) => ({
  ...(await real()),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  ultimaObraDeCada: vi.fn(async () => []),
  obrasDeVarios: vi.fn(async () => []),
  totalVisitas: vi.fn(async () => 0),
  quemEuSigo: vi.fn(async () => new Set()),
  listarIdsPublicos: (...a) => listarIdsPublicos(...a),
}));
vi.mock("../services/chatService", () => ({
  listarConversas: vi.fn(async () => []),
  naoLidasDe: vi.fn(async () => []),
}));

import { useStore } from "./useStore";

// ---------- abrir o Social baixava a lista de TODO perfil público -----
// `select user_id from perfis where visibilidade = 'publico'`, sem
// limite, a cada abertura da tela. E o padrão de visibilidade virou
// `publico` (supabase/visibilidade-publica-padrao.sql), então na prática
// era a lista de contas do app inteiro descendo para o navegador.
//
// O destino dela era o feed — que não tem porta nenhuma no app hoje — e
// nem lá servia: o feed-desligado.sql derrubou a política "atividade
// publica e publica", então esses ids voltam zero linha.
beforeEach(() => {
  localStorage.clear();
  listarIdsPublicos.mockClear();
  useStore.setState({
    user: { id: "eu" },
    amizades: [],
    nomes: {},
    grupos: [],
  });
});

describe("abrir o Social não baixa a tabela de perfis", () => {
  it("a carga não pede a lista de perfis públicos", async () => {
    await useStore.getState().carregarSocial(true);
    expect(listarIdsPublicos).not.toHaveBeenCalled();
  });

  it("e o serviço não expõe mais essa busca", async () => {
    const servico = await import("../services/socialService");
    const real = await vi.importActual("../services/socialService");
    expect(real.listarIdsPublicos, "a busca sem limite voltou").toBeUndefined();
    // o mock desta suíte é que tem a chave, e é só para o espião existir
    expect(typeof servico.listarIdsPublicos).toBe("function");
  });

  // A regra por trás das duas de cima, escrita como regra: nenhuma busca
  // do serviço pode varrer `perfis` por visibilidade. O nome da função
  // pode mudar; o que não pode voltar é a consulta.
  it("nenhuma busca do serviço varre `perfis` por visibilidade", () => {
    const fonte = readFileSync(
      resolve(process.cwd(), "src/services/socialService.js"),
      "utf8"
    ).replace(/\/\/[^\n]*/g, "");
    expect(fonte).not.toMatch(/from\("perfis"\)[\s\S]{0,160}visibilidade/);
  });
});
