import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const listarColecoes = vi.hoisted(() => vi.fn(async () => []));
const publicarColecao = vi.hoisted(() => vi.fn());
const despublicarColecao = vi.hoisted(() => vi.fn());
const removerColecao = vi.hoisted(() => vi.fn(async () => {}));
const apagarEventosDaLista = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../services/colecaoService", () => ({
  listarColecoes: (...a) => listarColecoes(...a),
  publicarColecao: (...a) => publicarColecao(...a),
  despublicarColecao: (...a) => despublicarColecao(...a),
  removerColecao: (...a) => removerColecao(...a),
  apagarEventosDaLista: (...a) => apagarEventosDaLista(...a),
  listaPublica: vi.fn(async () => []),
}));

import { useStore } from "./useStore";

const PUBLICADA = { nome: "Berserk", visibilidade: "link", share_id: "tok-1" };
const PRIVADA = { nome: "Berserk", visibilidade: "privada", share_id: "tok-1" };

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    colecoes: [],
    colecaoOcupada: new Set(),
    toast: null,
    ...p,
  });

const linhas = () => useStore.getState().colecoes;

beforeEach(() => {
  vi.clearAllMocks();
  listarColecoes.mockImplementation(async () => []);
  publicarColecao.mockImplementation(async () => PUBLICADA);
  despublicarColecao.mockImplementation(async () => PRIVADA);
  removerColecao.mockImplementation(async () => {});
  apagarEventosDaLista.mockImplementation(async () => {});
  montar();
});

describe("carregar as coleções", () => {
  it("guarda o que veio do banco", async () => {
    montar({ colecoes: null });
    listarColecoes.mockImplementation(async () => [PUBLICADA]);
    await act(async () => useStore.getState().carregarColecoes(true));

    expect(listarColecoes).toHaveBeenCalledWith("eu");
    expect(linhas()).toEqual([PUBLICADA]);
  });

  // Quem não rodou o listas-publicas.sql cai aqui. Abrir uma pasta não
  // pode virar um aviso de erro: é a tentativa de publicar que avisa.
  it("sem a tabela, vira lista vazia e nenhum toast", async () => {
    montar({ colecoes: null });
    listarColecoes.mockImplementation(async () => {
      throw new Error("relation does not exist");
    });
    await act(async () => useStore.getState().carregarColecoes(true));

    expect(linhas()).toEqual([]);
    expect(useStore.getState().toast).toBe(null);
  });

  it("sem usuário não busca nada", async () => {
    montar({ user: null, colecoes: null });
    await act(async () => useStore.getState().carregarColecoes(true));
    expect(listarColecoes).not.toHaveBeenCalled();
  });

  // Abrir e fechar a pasta várias vezes não pode virar várias consultas.
  it("não repete a busca dentro da janela", async () => {
    await act(async () => useStore.getState().carregarColecoes(true));
    await act(async () => useStore.getState().carregarColecoes());
    await act(async () => useStore.getState().carregarColecoes());
    expect(listarColecoes).toHaveBeenCalledTimes(1);
  });

  it("`forcar` fura a janela", async () => {
    await act(async () => useStore.getState().carregarColecoes(true));
    await act(async () => useStore.getState().carregarColecoes(true));
    expect(listarColecoes).toHaveBeenCalledTimes(2);
  });
});

describe("publicar e despublicar", () => {
  it("publica e guarda a linha que o banco devolveu, com o token", async () => {
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(publicarColecao).toHaveBeenCalledWith("eu", "Berserk");
    expect(linhas()).toEqual([PUBLICADA]);
    expect(linhas()[0].share_id).toBe("tok-1");
  });

  it("despublica a que já estava publicada", async () => {
    montar({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(despublicarColecao).toHaveBeenCalledWith("eu", "Berserk");
    expect(publicarColecao).not.toHaveBeenCalled();
    expect(linhas()).toEqual([PRIVADA]);
  });

  it("republica a que estava privada", async () => {
    montar({ colecoes: [PRIVADA] });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(publicarColecao).toHaveBeenCalledWith("eu", "Berserk");
    expect(linhas()).toEqual([PUBLICADA]);
  });

  it("não duplica a linha ao alternar duas vezes", async () => {
    await act(async () => useStore.getState().alternarColecao("Berserk"));
    await act(async () => useStore.getState().alternarColecao("Berserk"));
    expect(linhas()).toHaveLength(1);
  });

  it("mexe só na coleção alternada", async () => {
    const outra = { nome: "Miura", visibilidade: "link", share_id: "tok-2" };
    montar({ colecoes: [outra] });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(linhas()).toHaveLength(2);
    expect(linhas().find((c) => c.nome === "Miura")).toEqual(outra);
  });

  // Despublicar coleção que nunca teve linha: o `update` não acha nada e
  // devolve null. Não há o que guardar, e não é erro.
  it("despublicar sem linha no banco não inventa linha", async () => {
    montar({ colecoes: [PUBLICADA] });
    despublicarColecao.mockImplementation(async () => null);
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(linhas()).toEqual([]);
    expect(useStore.getState().toast).toBe(null);
  });

  it("falhou ao publicar: nada entra e avisa", async () => {
    publicarColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(linhas()).toEqual([]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível publicar/i);
  });

  it("falhou ao despublicar: continua publicada e avisa", async () => {
    montar({ colecoes: [PUBLICADA] });
    despublicarColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(linhas()).toEqual([PUBLICADA]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível despublicar/i);
  });

  // O estado só sai de "ocupado" no `finally`: sem isso, uma falha
  // deixaria o botão desabilitado para sempre.
  it("solta o ocupado mesmo quando falha", async () => {
    publicarColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarColecao("Berserk"));
    expect(useStore.getState().colecaoOcupada).toEqual(new Set());
  });

  it("com outra gravação DA MESMA coleção em curso, não dispara a segunda", async () => {
    montar({ colecaoOcupada: new Set(["Berserk"]) });
    await act(async () => useStore.getState().alternarColecao("Berserk"));
    expect(publicarColecao).not.toHaveBeenCalled();
  });

  // O guard travava QUALQUER coleção enquanto outra estivesse em voo —
  // publicar "Miura" desabilitava o clique em "Berserk" também, embora
  // o botão de "Berserk" continuasse desenhado como livre.
  it("com OUTRA coleção em gravação, esta dispara normalmente", async () => {
    montar({ colecaoOcupada: new Set(["Miura"]) });
    await act(async () => useStore.getState().alternarColecao("Berserk"));
    expect(publicarColecao).toHaveBeenCalledWith("eu", "Berserk");
  });

  it("sem usuário não tenta nada", async () => {
    montar({ user: null });
    await act(async () => useStore.getState().alternarColecao("Berserk"));
    expect(publicarColecao).not.toHaveBeenCalled();
  });
});

describe("remover a linha da coleção órfã", () => {
  it("apaga e tira da lista", async () => {
    montar({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().removerColecao("Berserk"));

    expect(removerColecao).toHaveBeenCalledWith("eu", "Berserk");
    expect(linhas()).toEqual([]);
  });

  it("falhou: a linha continua lá e avisa", async () => {
    montar({ colecoes: [PUBLICADA] });
    removerColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().removerColecao("Berserk"));

    expect(linhas()).toEqual([PUBLICADA]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível remover/i);
  });

  it("solta o ocupado ao fim", async () => {
    montar({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().removerColecao("Berserk"));
    expect(useStore.getState().colecaoOcupada).toEqual(new Set());
  });

  // Mesmo bug do alternarColecao: remover a lista "Miura" não pode
  // travar o botão de remover a lista "Berserk".
  it("com OUTRA coleção em gravação, remove esta normalmente", async () => {
    montar({ colecoes: [PUBLICADA], colecaoOcupada: new Set(["Miura"]) });
    await act(async () => useStore.getState().removerColecao("Berserk"));
    expect(removerColecao).toHaveBeenCalledWith("eu", "Berserk");
  });
});

describe("o anúncio no feed", () => {
  const publicarNoFeed = vi.fn();

  const comFeed = (p = {}) => {
    montar({ publicarNoFeed, ...p });
    publicarNoFeed.mockClear();
    apagarEventosDaLista.mockClear();
  };

  it("publicar anuncia a lista", async () => {
    comFeed();
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(publicarNoFeed).toHaveBeenCalledWith([
      { tipo: "listou", obra_id: null, colecao: "Berserk", dados: {} },
    ]);
    expect(apagarEventosDaLista).not.toHaveBeenCalled();
  });

  // Despublicar é retirar. Deixar "publicou a lista X" no feed de todo
  // mundo depois de retirá-la é o que o bloco 4 do atividades.sql quer
  // evitar — e o feed não pode consultar `colecoes`, que é só do dono.
  it("despublicar retira o anúncio", async () => {
    comFeed({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(apagarEventosDaLista).toHaveBeenCalledWith("eu", "Berserk");
    expect(publicarNoFeed).not.toHaveBeenCalled();
  });

  // O feed vem depois da gravação e nunca a atrapalha.
  it("falhar ao retirar o anúncio não desfaz a despublicação", async () => {
    comFeed({ colecoes: [PUBLICADA] });
    apagarEventosDaLista.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(linhas()).toEqual([PRIVADA]);
    expect(useStore.getState().toast).toBe(null);
  });

  it("publicação que falhou não anuncia nada", async () => {
    comFeed();
    publicarColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarColecao("Berserk"));

    expect(publicarNoFeed).not.toHaveBeenCalled();
  });
});
