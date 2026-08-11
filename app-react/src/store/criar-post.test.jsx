import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const publicarAtividades = vi.hoisted(() => vi.fn(async () => {}));
const paginaDoFeed = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../services/feedService", () => ({
  publicarAtividades: (...a) => publicarAtividades(...a),
  paginaDoFeed: (...a) => paginaDoFeed(...a),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => ({ ...o, id: "real-1" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));

import { useStore } from "./useStore";

const publicados = () => publicarAtividades.mock.calls.flatMap((c) => c[0]);

beforeEach(() => {
  publicarAtividades.mockClear();
  publicarAtividades.mockImplementation(async () => {});
  paginaDoFeed.mockClear();
  paginaDoFeed.mockResolvedValue([]);
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    // preferência que bloqueia TUDO — prova que postou passa mesmo assim
    perfil: { user_id: "u1", feed_tipos: [] },
    amizades: [],
    seguindo: new Set(),
    feed: [],
    feedFim: true,
    feedCursor: null,
    feedBuscando: false,
    toast: null,
  });
});

describe("criarPost", () => {
  it("texto sozinho publica um evento postou, sem obra", async () => {
    await act(async () => useStore.getState().criarPost("Comecei a reorganizar a estante hoje!"));
    expect(publicados()).toEqual([
      {
        tipo: "postou",
        obra_id: null,
        dados: { legenda: "Comecei a reorganizar a estante hoje!" },
      },
    ]);
  });

  it("foto sozinha, sem texto, também publica", async () => {
    await act(async () => useStore.getState().criarPost("", "https://x/posts/u1/foto.jpg"));
    expect(publicados()).toEqual([
      { tipo: "postou", obra_id: null, dados: { imagem_url: "https://x/posts/u1/foto.jpg" } },
    ]);
  });

  it("texto e foto juntos vão os dois", async () => {
    await act(async () => useStore.getState().criarPost("  Olha só  ", "https://x/foto.jpg"));
    expect(publicados()).toEqual([
      {
        tipo: "postou",
        obra_id: null,
        dados: { legenda: "Olha só", imagem_url: "https://x/foto.jpg" },
      },
    ]);
  });

  it("sem texto e sem foto, não publica nada", async () => {
    await act(async () => useStore.getState().criarPost("   ", null));
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  // A preferência "o que seus amigos veem" é para os tipos AUTOMÁTICOS —
  // um post livre nasce do próprio botão Publicar, então passa mesmo
  // com a lista vazia (ver o `perfil` do beforeEach).
  it("publica mesmo com a preferência de feed toda desligada", async () => {
    await act(async () => useStore.getState().criarPost("Isso vale mesmo com tudo desligado"));
    expect(publicarAtividades).toHaveBeenCalledTimes(1);
  });

  // O bug que motivou a troca: publicar em silêncio some se o insert
  // falhar (CHECK ainda sem 'postou', RLS, etc.) e a pessoa não tem como
  // saber que não funcionou — só via aqui que "não apareceu nada".
  it("publicar não desenha nada no feed e NÃO avisa em silêncio: dá toast", async () => {
    publicarAtividades.mockRejectedValueOnce(new Error("violates check constraint"));
    await act(async () => useStore.getState().criarPost("Isso vai falhar"));
    expect(useStore.getState().toast.msg).toMatch(/Não foi possível publicar/);
    expect(paginaDoFeed).not.toHaveBeenCalled();
  });

  // O detalhe do erro vai no toast — "não deu certo" sozinho não diz o
  // que corrigir, e a versão sem detalhe foi o que escondeu por dias um
  // problema real de configuração do banco.
  it("o toast inclui o motivo real do erro, não só 'não deu certo'", async () => {
    publicarAtividades.mockRejectedValueOnce(
      Object.assign(new Error('new row violates check constraint "atividades_tipo_check"'), {
        code: "23514",
      })
    );
    await act(async () => useStore.getState().criarPost("Isso vai falhar"));
    expect(useStore.getState().toast.msg).toContain("atividades_tipo_check");
  });

  // O post precisa aparecer sem a pessoa ter de recarregar a página —
  // era exatamente essa a expectativa que faltava.
  it("depois de publicar com sucesso, o feed recarrega do início", async () => {
    await act(async () => useStore.getState().criarPost("Devia aparecer na hora"));
    expect(paginaDoFeed).toHaveBeenCalledTimes(1);
  });
});
