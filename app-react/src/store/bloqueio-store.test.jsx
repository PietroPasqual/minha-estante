import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const bloquear = vi.hoisted(() => vi.fn(async () => {}));
const desbloquear = vi.hoisted(() => vi.fn(async () => {}));
const carregarSocial = vi.hoisted(() => vi.fn(async () => {}));
const carregarFeed = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../services/bloqueioService", () => ({
  bloquear: (...a) => bloquear(...a),
  desbloquear: (...a) => desbloquear(...a),
  meusBloqueios: vi.fn(async () => []),
}));
vi.mock("../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "./useStore";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    bloqueados: new Set(),
    toast: null,
    carregarSocial,
    carregarFeed,
    ...p,
  });

const lista = () => [...(useStore.getState().bloqueados || [])];

beforeEach(() => {
  bloquear.mockClear();
  bloquear.mockResolvedValue(undefined);
  desbloquear.mockClear();
  desbloquear.mockResolvedValue(undefined);
  carregarSocial.mockClear();
  carregarFeed.mockClear();
  montar();
});

describe("bloquearPessoa", () => {
  it("guarda quem foi bloqueado e diz que deu certo", async () => {
    let r;
    await act(async () => {
      r = await useStore.getState().bloquearPessoa("u2");
    });
    expect(r).toBe(true);
    expect(bloquear).toHaveBeenCalledWith("u2");
    expect(lista()).toEqual(["u2"]);
  });

  // ---------- o oposto do alternarSeguir, e de propósito ----------
  // Seguir errado se desfaz num toque, então ele atualiza a tela antes
  // de o banco responder. Bloquear errado deixa a pessoa achando que
  // sumiu quando não sumiu — a tela só muda depois da confirmação.
  it("NÃO marca como bloqueado quando o banco recusa", async () => {
    bloquear.mockRejectedValue(new Error("Essa pessoa não existe mais."));
    let r;
    await act(async () => {
      r = await useStore.getState().bloquearPessoa("u2");
    });
    expect(r).toBe(false);
    expect(lista()).toEqual([]);
    expect(useStore.getState().toast?.msg).toContain("não existe mais");
  });

  // O bloqueio DESFEZ a amizade e o seguir do lado do banco. Metade da
  // tela (amigos, conversas, trilha, ranking) está desenhada com dados
  // que acabaram de deixar de valer.
  it("recarrega o social e o feed, porque os laços foram desfeitos", async () => {
    await act(async () => {
      await useStore.getState().bloquearPessoa("u2");
    });
    expect(carregarSocial).toHaveBeenCalledWith(true);
    expect(carregarFeed).toHaveBeenCalledWith(false);
  });

  it("não deixa bloquear a si mesmo, sem nem ir ao banco", async () => {
    let r;
    await act(async () => {
      r = await useStore.getState().bloquearPessoa("eu");
    });
    expect(r).toBe(false);
    expect(bloquear).not.toHaveBeenCalled();
  });

  it.each(["sucesso", "erro"])(
    "%s tardio de outra conta não altera bloqueios nem avisos",
    async (resultado) => {
      let resolver, recusar;
      bloquear.mockImplementationOnce(
        () =>
          new Promise((ok, erro) => {
            resolver = ok;
            recusar = erro;
          })
      );
      const bloqueando = useStore.getState().bloquearPessoa("alvo-de-A");
      useStore.getState().setUser({ id: "B" });
      useStore.setState({ bloqueados: new Set(["alvo-de-B"]) });
      if (resultado === "sucesso") resolver();
      else recusar(new Error("Erro privado de A"));
      expect(await bloqueando).toBe(false);
      expect(lista()).toEqual(["alvo-de-B"]);
      expect(useStore.getState().toast).toBeNull();
      expect(carregarSocial).not.toHaveBeenCalled();
      expect(carregarFeed).not.toHaveBeenCalled();
    }
  );

  it("a troca durante a recarga do social não atualiza o feed da conta nova", async () => {
    let resolver;
    carregarSocial.mockImplementationOnce(() => new Promise((ok) => (resolver = ok)));
    const bloqueando = useStore.getState().bloquearPessoa("alvo-de-A");
    await Promise.resolve();
    expect(carregarSocial).toHaveBeenCalledWith(true);
    useStore.getState().setUser({ id: "B" });
    resolver();
    expect(await bloqueando).toBe(false);
    expect(carregarFeed).not.toHaveBeenCalled();
    expect(useStore.getState().bloqueados).toBeNull();
  });
});

describe("desbloquearPessoa", () => {
  beforeEach(() => montar({ bloqueados: new Set(["u2", "u3"]) }));

  it("tira da lista e deixa o resto", async () => {
    await act(async () => {
      await useStore.getState().desbloquearPessoa("u2");
    });
    expect(desbloquear).toHaveBeenCalledWith("u2");
    expect(lista()).toEqual(["u3"]);
  });

  // A decisão registrada no supabase/bloqueio.sql: desbloquear devolve
  // a visibilidade, não a amizade nem o seguir. Não há laço novo para
  // buscar, então recarregar o social seria trabalho por nada.
  it("não recarrega o social: desbloquear não devolve amizade", async () => {
    await act(async () => {
      await useStore.getState().desbloquearPessoa("u2");
    });
    expect(carregarSocial).not.toHaveBeenCalled();
  });

  it("falha do banco mantém a pessoa na lista", async () => {
    desbloquear.mockRejectedValue(new Error("Não consegui completar. Tente de novo."));
    let r;
    await act(async () => {
      r = await useStore.getState().desbloquearPessoa("u2");
    });
    expect(r).toBe(false);
    expect(lista()).toEqual(["u2", "u3"]);
  });
});
