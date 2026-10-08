import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act } from "@testing-library/react";

const curtidasDaPagina = vi.hoisted(() => vi.fn(async () => ({})));
const alternarCurtidaAtividade = vi.hoisted(() => vi.fn(async () => {}));
const comentariosContagemDaPagina = vi.hoisted(() => vi.fn(async () => ({})));
const comentariosDe = vi.hoisted(() => vi.fn(async () => []));
const comentar = vi.hoisted(() =>
  vi.fn(async (id, texto) => ({ id: "c1", atividade_id: id, user_id: "u1", texto }))
);
const repostsDaPagina = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../services/feedService", () => ({
  // O caminho novo (uma consulta só) responde `null` aqui: estes
  // testes exercitam a QUEDA para as três de sempre, que é o que vale
  // enquanto o supabase/contagens-do-feed.sql não tiver sido rodado.
  contagensDaPagina: vi.fn(async () => null),
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  curtidasDaPagina: (...a) => curtidasDaPagina(...a),
  alternarCurtidaAtividade: (...a) => alternarCurtidaAtividade(...a),
  comentariosContagemDaPagina: (...a) => comentariosContagemDaPagina(...a),
  comentariosDe: (...a) => comentariosDe(...a),
  comentar: (...a) => comentar(...a),
  repostsDaPagina: (...a) => repostsDaPagina(...a),
  repostar: vi.fn(async () => {}),
  desfazerRepost: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1" },
    toast: null,
    feedCurtidas: {},
    feedComentariosContagem: {},
    feedComentarios: {},
    comentandoEm: null,
    ...p,
  });

beforeEach(() => {
  curtidasDaPagina.mockClear();
  alternarCurtidaAtividade.mockClear();
  comentariosContagemDaPagina.mockClear();
  comentariosDe.mockClear();
  comentar.mockClear();
  repostsDaPagina.mockClear();
  montar();
});
afterEach(() => vi.clearAllMocks());

describe("carregarCurtidasDoFeed", () => {
  it("lista vazia não pede nada ao banco", async () => {
    await act(async () => useStore.getState().carregarCurtidasDoFeed([]));
    expect(curtidasDaPagina).not.toHaveBeenCalled();
  });

  it("busca curtidas e contagem de comentários numa leva só, e guarda os dois", async () => {
    curtidasDaPagina.mockResolvedValueOnce({ a1: { n: 3, eu: true } });
    comentariosContagemDaPagina.mockResolvedValueOnce({ a1: 2 });
    await act(async () => useStore.getState().carregarCurtidasDoFeed(["a1"]));
    expect(useStore.getState().feedCurtidas).toEqual({ a1: { n: 3, eu: true } });
    expect(useStore.getState().feedComentariosContagem).toEqual({ a1: 2 });
  });

  it("erro (tabela ainda não existe) não derruba nada", async () => {
    curtidasDaPagina.mockRejectedValueOnce(new Error("relation does not exist"));
    await act(async () => useStore.getState().carregarCurtidasDoFeed(["a1"]));
    expect(useStore.getState().feedCurtidas).toEqual({});
  });
});

describe("curtirPost", () => {
  it("otimista: marca curtido na hora, antes do banco responder", async () => {
    montar({ feedCurtidas: { a1: { n: 2, eu: false } } });
    let resolver;
    alternarCurtidaAtividade.mockReturnValueOnce(new Promise((r) => (resolver = r)));
    const p = act(async () => {
      useStore.getState().curtirPost("a1");
    });
    expect(useStore.getState().feedCurtidas.a1).toEqual({ n: 3, eu: true });
    resolver();
    await p;
  });

  it("descurtir tira um do total", async () => {
    montar({ feedCurtidas: { a1: { n: 3, eu: true } } });
    await act(async () => useStore.getState().curtirPost("a1"));
    expect(useStore.getState().feedCurtidas.a1).toEqual({ n: 2, eu: false });
    expect(alternarCurtidaAtividade).toHaveBeenCalledWith("a1", true, "u1");
  });

  it("banco recusa: volta ao estado de antes e avisa", async () => {
    montar({ feedCurtidas: { a1: { n: 2, eu: false } } });
    alternarCurtidaAtividade.mockRejectedValueOnce(new Error("falhou"));
    await act(async () => useStore.getState().curtirPost("a1"));
    expect(useStore.getState().feedCurtidas.a1).toEqual({ n: 2, eu: false });
    expect(useStore.getState().toast.msg).toMatch(/curtir/i);
  });
});

describe("abrirComentarios / fecharComentarios", () => {
  it("abre com a fotografia do post e busca os comentários", async () => {
    comentariosDe.mockResolvedValueOnce([{ id: "c1", texto: "oi" }]);
    const info = { atividadeId: "a1", nome: "Ana", quando: "2026-08-06T12:00:00.000Z" };
    await act(async () => useStore.getState().abrirComentarios(info));
    expect(useStore.getState().comentandoEm).toEqual(info);
    await act(async () => {}); // deixa a promise de comentariosDe resolver
    expect(useStore.getState().feedComentarios.a1).toEqual([{ id: "c1", texto: "oi" }]);
  });

  it("abrir de novo não busca de novo — reaproveita o que já veio", async () => {
    montar({ feedComentarios: { a1: [{ id: "c1", texto: "oi" }] } });
    await act(async () => useStore.getState().abrirComentarios({ atividadeId: "a1" }));
    expect(comentariosDe).not.toHaveBeenCalled();
  });

  it("fechar limpa comentandoEm, mas não apaga os comentários já buscados", async () => {
    montar({
      comentandoEm: { atividadeId: "a1" },
      feedComentarios: { a1: [{ id: "c1" }] },
    });
    useStore.getState().fecharComentarios();
    expect(useStore.getState().comentandoEm).toBe(null);
    expect(useStore.getState().feedComentarios.a1).toEqual([{ id: "c1" }]);
  });
});

describe("enviarComentario", () => {
  it("texto vazio (ou só espaço) não manda nada ao banco", async () => {
    await act(async () => useStore.getState().enviarComentario("a1", "   "));
    expect(comentar).not.toHaveBeenCalled();
  });

  it("envia, acrescenta ao fim da lista e soma na contagem", async () => {
    montar({
      feedComentarios: { a1: [{ id: "c0", texto: "primeiro" }] },
      feedComentariosContagem: { a1: 1 },
    });
    comentar.mockResolvedValueOnce({
      id: "c1",
      atividade_id: "a1",
      user_id: "u1",
      texto: "segundo",
    });
    await act(async () => useStore.getState().enviarComentario("a1", "segundo"));
    expect(useStore.getState().feedComentarios.a1.map((c) => c.texto)).toEqual([
      "primeiro",
      "segundo",
    ]);
    expect(useStore.getState().feedComentariosContagem.a1).toBe(2);
  });

  it("banco recusa: avisa e não acrescenta nada", async () => {
    comentar.mockRejectedValueOnce(new Error("falhou"));
    await act(async () => useStore.getState().enviarComentario("a1", "oi"));
    expect(useStore.getState().feedComentarios.a1).toBeUndefined();
    expect(useStore.getState().toast.msg).toMatch(/comentar/i);
  });
});

describe.each([
  ["leitura", comentariosDe, () => useStore.getState().abrirComentarios({ atividadeId: "a1" })],
  ["envio", comentar, () => useStore.getState().enviarComentario("a1", "Privado de A")],
])("resposta tardia de comentários: %s", (_tipo, servico, iniciar) => {
  it.each(["sucesso", "erro"])(
    "%s de A não repõe texto nem avisa na conta B",
    async (resultado) => {
      let resolver, recusar;
      servico.mockImplementationOnce(
        () =>
          new Promise((ok, erro) => {
            resolver = ok;
            recusar = erro;
          })
      );
      iniciar();
      useStore.getState().setUser({ id: "B" });
      const comentariosB = { b1: [{ id: "cb", texto: "Da conta B" }] };
      useStore.setState({
        comentandoEm: { atividadeId: "b1" },
        feedComentarios: comentariosB,
        feedComentariosContagem: { b1: 1 },
      });
      await act(async () => {
        if (resultado === "sucesso") resolver([{ id: "ca", texto: "Privado de A" }]);
        else recusar(new Error("Erro de A"));
      });
      expect(useStore.getState().feedComentarios).toEqual(comentariosB);
      expect(useStore.getState().feedComentariosContagem).toEqual({ b1: 1 });
      expect(useStore.getState().comentandoEm).toEqual({ atividadeId: "b1" });
      expect(useStore.getState().toast).toBeNull();
    }
  );

  it("a resposta da sessão encerrada não volta no login da mesma pessoa", async () => {
    let resolver;
    servico.mockImplementationOnce(() => new Promise((ok) => (resolver = ok)));
    iniciar();
    useStore.getState().setUser(null);
    useStore.getState().setUser({ id: "u1" });
    await act(async () => resolver([{ id: "ca", texto: "Da sessão encerrada" }]));
    expect(useStore.getState().feedComentarios).toEqual({});
    expect(useStore.getState().feedComentariosContagem).toEqual({});
  });

  it("a renovação de token conserva a resposta da conta", async () => {
    let resolver;
    servico.mockImplementationOnce(() => new Promise((ok) => (resolver = ok)));
    iniciar();
    useStore.getState().setUser({ id: "u1", email: "renovada@exemplo.com" });
    const comentario = { id: "ca", texto: "Da mesma conta" };
    await act(async () => resolver(servico === comentariosDe ? [comentario] : comentario));
    expect(useStore.getState().feedComentarios.a1).toEqual([comentario]);
  });
});
