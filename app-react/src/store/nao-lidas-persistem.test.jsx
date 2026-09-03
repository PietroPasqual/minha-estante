import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const naoLidasDoServidor = vi.hoisted(() => vi.fn(async () => []));
const marcarLidaNoServidor = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../services/chatService", () => ({
  naoLidasDoServidor: (...a) => naoLidasDoServidor(...a),
  marcarLidaNoServidor: (...a) => marcarLidaNoServidor(...a),
  listarConversas: vi.fn(async () => []),
  listarMensagens: vi.fn(async () => []),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => ({})),
  enviarMensagemGrupo: vi.fn(async () => ({})),
  assinarChat: vi.fn(() => () => {}),
}));
vi.mock("../services/socialService", async (real) => ({
  ...(await real()),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  obrasDeVarios: vi.fn(async () => []),
  totalVisitas: vi.fn(async () => 0),
  quemEuSigo: vi.fn(async () => new Set()),
  listarIdsPublicos: vi.fn(async () => []),
}));

import { useStore } from "./useStore";

// ---------- o aviso de não lida só existia na memória ----------
// Era uma lista no store, preenchida por um evento do Realtime que chega
// AO VIVO. Os cinco casos que a auditoria nomeia falhavam, cada um do
// seu jeito — e o pior deles é o mais comum: app fechado.

const AMIGO = "amigo-1";
const GRUPO = "grupo-1";

const doServidor = (linhas) => naoLidasDoServidor.mockResolvedValue(linhas);

beforeEach(() => {
  vi.clearAllMocks();
  naoLidasDoServidor.mockResolvedValue([]);
  marcarLidaNoServidor.mockResolvedValue(true);
  useStore.setState({ user: { id: "u1" }, naoLidas: [], naoLidasQuantas: {}, chatAberto: null });
});

afterEach(() => vi.restoreAllMocks());

describe("app fechado: o aviso existe quando ele volta", () => {
  it("o que chegou com o app fechado aparece, sem Realtime nenhum", async () => {
    doServidor([
      { tipo: "amigo", alvo_id: AMIGO, quantas: 3, ultima: "2026-08-28T10:00:00Z" },
      { tipo: "grupo", alvo_id: GRUPO, quantas: 2, ultima: "2026-08-28T11:00:00Z" },
    ]);
    await useStore.getState().carregarNaoLidas();

    expect(useStore.getState().naoLidasQuantas).toEqual({
      [`amigo:${AMIGO}`]: 3,
      [`grupo:${GRUPO}`]: 2,
    });
  });

  // O pontinho da aba vive da lista antiga; ela precisa continuar sendo
  // alimentada, senão a correção conserta um lugar e quebra outro.
  it("o amigo entra também na lista que a aba usa", async () => {
    doServidor([{ tipo: "amigo", alvo_id: AMIGO, quantas: 1, ultima: null }]);
    await useStore.getState().carregarNaoLidas();
    expect(useStore.getState().naoLidas).toContain(AMIGO);
  });

  // ---------- grupo nunca teve aviso ----------
  // `useMensagens` assina só a tabela `mensagens`. Chat de grupo não
  // tinha pontinho, nunca — nem com o app aberto.
  it("grupo passa a ter aviso, o que nunca teve", async () => {
    doServidor([{ tipo: "grupo", alvo_id: GRUPO, quantas: 5, ultima: null }]);
    await useStore.getState().carregarNaoLidas();
    expect(useStore.getState().naoLidasQuantas[`grupo:${GRUPO}`]).toBe(5);
  });
});

describe("outro aparelho", () => {
  it("abrir a conversa marca lida no servidor, não só na tela", async () => {
    useStore.setState({ naoLidasQuantas: { [`amigo:${AMIGO}`]: 4 } });
    useStore.getState().abrirChat("amigo", AMIGO, "Fulano");
    expect(marcarLidaNoServidor).toHaveBeenCalledWith("amigo", AMIGO);
  });

  it("e o pontinho some na hora, sem esperar o servidor", () => {
    useStore.setState({ naoLidasQuantas: { [`amigo:${AMIGO}`]: 4 } });
    useStore.getState().abrirChat("amigo", AMIGO, "Fulano");
    expect(useStore.getState().naoLidasQuantas[`amigo:${AMIGO}`]).toBeUndefined();
  });

  it("vale para grupo igual", () => {
    useStore.setState({ naoLidasQuantas: { [`grupo:${GRUPO}`]: 2 } });
    useStore.getState().abrirChat("grupo", GRUPO, "Leitura");
    expect(marcarLidaNoServidor).toHaveBeenCalledWith("grupo", GRUPO);
  });

  // ---------- este teste provava a metade errada ----------
  // Ele nasceu como `expect(...).not.toThrow()`, e passava por um motivo
  // que não era o testado: `abrirChat` é SÍNCRONO e nunca lançaria. O que
  // ele deixava passar era a promessa rejeitada que ninguém segurava —
  // `unhandled rejection` na aba de quem só queria ler uma conversa.
  //
  // A suíte inteira seguia dizendo "3757 passed" e o processo saía com 1.
  //
  // Agora o teste espera a promessa: se `marcarLidaNoServidor` deixar a
  // falha escapar de novo, o `await` a recebe e o teste quebra pelo
  // motivo certo.
  it("servidor fora do ar não trava a abertura do chat, nem vaza rejeição", async () => {
    marcarLidaNoServidor.mockRejectedValue(new Error("500"));
    useStore.setState({ naoLidasQuantas: { [`amigo:${AMIGO}`]: 1 } });

    expect(() => useStore.getState().abrirChat("amigo", AMIGO, "Fulano")).not.toThrow();
    expect(useStore.getState().chatAberto.id).toBe(AMIGO);

    // A promessa que o `abrirChat` disparou tem de resolver, e não
    // rejeitar: é ela que virava `unhandled rejection`.
    await expect(
      useStore.getState().marcarLidaNoServidor("amigo", AMIGO)
    ).resolves.toBeUndefined();

    // E o contador local continua limpo: a verdade mora no servidor, e o
    // próximo `carregarNaoLidas` recalcula. Restaurar aqui faria o
    // pontinho piscar de volta na cara de quem acabou de abrir.
    expect(useStore.getState().naoLidasQuantas[`amigo:${AMIGO}`]).toBeUndefined();
  });
});

describe("o que chegou pelo Realtime não pode sumir", () => {
  // Entre a consulta sair e a resposta voltar, uma mensagem pode chegar
  // ao vivo. Substituir a lista apagaria esse aviso.
  it("a carga do servidor SOMA ao que o Realtime já tinha posto", async () => {
    useStore.setState({ naoLidas: ["amigo-ao-vivo"] });
    doServidor([{ tipo: "amigo", alvo_id: AMIGO, quantas: 1, ultima: null }]);
    await useStore.getState().carregarNaoLidas();
    expect(useStore.getState().naoLidas).toEqual(
      expect.arrayContaining(["amigo-ao-vivo", AMIGO])
    );
  });

  // `null` é "este banco ainda não rodou o SQL" — diferente de "não há
  // nada não lido". Apagar a tela nesse caso perderia o que se sabe.
  it("banco sem a função não apaga o que está na tela", async () => {
    useStore.setState({ naoLidas: ["amigo-ao-vivo"], naoLidasQuantas: { "amigo:x": 1 } });
    naoLidasDoServidor.mockResolvedValue(null);
    await useStore.getState().carregarNaoLidas();
    expect(useStore.getState().naoLidas).toEqual(["amigo-ao-vivo"]);
    expect(useStore.getState().naoLidasQuantas).toEqual({ "amigo:x": 1 });
  });

  it("erro na consulta também não apaga nada", async () => {
    useStore.setState({ naoLidas: ["amigo-ao-vivo"] });
    naoLidasDoServidor.mockRejectedValue(new Error("rede"));
    await useStore.getState().carregarNaoLidas();
    expect(useStore.getState().naoLidas).toEqual(["amigo-ao-vivo"]);
  });
});

describe("troca de conta", () => {
  it("a resposta atrasada de uma conta não cai na sessão de outra", async () => {
    let responder;
    naoLidasDoServidor.mockImplementation(() => new Promise((r) => (responder = r)));
    const carga = useStore.getState().carregarNaoLidas();

    useStore.getState().setUser({ id: "u2" });
    responder([{ tipo: "amigo", alvo_id: AMIGO, quantas: 9, ultima: null }]);
    await carga;

    expect(
      useStore.getState().naoLidasQuantas,
      "as não lidas de uma conta apareceram na sessão de outra"
    ).toEqual({});
  });

  it("e sair limpa as duas listas", () => {
    useStore.setState({ naoLidas: [AMIGO], naoLidasQuantas: { [`amigo:${AMIGO}`]: 3 } });
    useStore.getState().setUser({ id: "outra" });
    expect(useStore.getState().naoLidas).toEqual([]);
    expect(useStore.getState().naoLidasQuantas).toEqual({});
  });
});
