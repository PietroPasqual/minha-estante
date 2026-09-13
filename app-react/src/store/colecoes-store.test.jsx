import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const listarColecoes = vi.hoisted(() => vi.fn(async () => []));
const definirVisibilidadeColecao = vi.hoisted(() => vi.fn());
const removerColecao = vi.hoisted(() => vi.fn(async () => {}));
const apagarEventosDaLista = vi.hoisted(() => vi.fn(async () => {}));

vi.mock("../services/colecaoService", () => ({
  listarColecoes: (...a) => listarColecoes(...a),
  definirVisibilidadeColecao: (...a) => definirVisibilidadeColecao(...a),
  listasDoPerfil: vi.fn(async () => []),
  listaDoPerfil: vi.fn(async () => []),
  removerColecao: (...a) => removerColecao(...a),
  apagarEventosDaLista: (...a) => apagarEventosDaLista(...a),
  listaPublica: vi.fn(async () => []),
}));

import { useStore } from "./useStore";

const PUBLICADA = { nome: "Berserk", visibilidade: "link", share_id: "tok-1" };
const PRIVADA = { nome: "Berserk", visibilidade: "privada", share_id: "tok-1" };
const NO_PERFIL = { nome: "Berserk", visibilidade: "perfil", share_id: "tok-1" };

// O serviço devolve a linha que o BANCO gravou, e é ela que o store
// guarda — montar a linha na mão significaria inventar um `share_id`.
const respondeCom = (porEstado) =>
  definirVisibilidadeColecao.mockImplementation(async (_u, _n, v) => porEstado[v]);

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    colecoes: [],
    colecaoOcupada: new Set(),
    toast: null,
    ...p,
  });

const linhas = () => useStore.getState().colecoes;

describe("respostas concorrentes das coleções", () => {
  it("publicar duas pastas preserva as duas respostas", async () => {
    const resolver = {};
    definirVisibilidadeColecao.mockImplementation(
      (_u, nome) =>
        new Promise((r) => {
          resolver[nome] = r;
        })
    );
    const a = useStore.getState().definirColecao("A", "perfil");
    const b = useStore.getState().definirColecao("B", "perfil");
    resolver.A({ nome: "A", visibilidade: "perfil" });
    await a;
    resolver.B({ nome: "B", visibilidade: "perfil" });
    await b;
    expect(
      linhas()
        .map((c) => c.nome)
        .sort()
    ).toEqual(["A", "B"]);
  });

  it.each(["sucesso", "erro"])("a busca antiga não altera a conta nova: %s", async (resultado) => {
    let resolver, rejeitar;
    listarColecoes.mockImplementation(
      () =>
        new Promise((r, j) => {
          resolver = r;
          rejeitar = j;
        })
    );
    const busca = useStore.getState().carregarColecoes(true);
    useStore.getState().setUser({ id: "outra" });
    useStore.setState({ colecoes: [{ nome: "Da outra conta" }] });
    if (resultado === "erro") rejeitar(new Error("offline"));
    else resolver([PUBLICADA]);
    await busca;
    expect(linhas()).toEqual([{ nome: "Da outra conta" }]);
  });

  it("a publicação antiga não libera a trava nem anuncia na conta nova", async () => {
    let resolver;
    definirVisibilidadeColecao.mockImplementation(
      () =>
        new Promise((r) => {
          resolver = r;
        })
    );
    const gravacao = useStore.getState().definirColecao("Berserk", "link");
    useStore.getState().setUser({ id: "outra" });
    const publicarNoFeed = vi.fn();
    useStore.setState({ colecoes: [], colecaoOcupada: new Set(["Berserk"]), publicarNoFeed });
    resolver(PUBLICADA);
    await gravacao;
    expect(linhas()).toEqual([]);
    expect(useStore.getState().colecaoOcupada.has("Berserk")).toBe(true);
    expect(publicarNoFeed).not.toHaveBeenCalled();
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  listarColecoes.mockImplementation(async () => []);
  respondeCom({ link: PUBLICADA, privada: PRIVADA, perfil: NO_PERFIL });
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

describe("escolher o estado de uma lista", () => {
  it("publica no link e guarda a linha que o banco devolveu, com o token", async () => {
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));

    expect(definirVisibilidadeColecao).toHaveBeenCalledWith("eu", "Berserk", "link");
    expect(linhas()).toEqual([PUBLICADA]);
    expect(linhas()[0].share_id).toBe("tok-1");
  });

  it("publica no perfil, e é um estado à parte do link", async () => {
    await act(async () => useStore.getState().definirColecao("Berserk", "perfil"));

    expect(definirVisibilidadeColecao).toHaveBeenCalledWith("eu", "Berserk", "perfil");
    expect(linhas()).toEqual([NO_PERFIL]);
  });

  // Os três são EXCLUSIVOS: ir para o perfil desliga o link. É
  // limitação de verdade, e está escrita no cabeçalho do
  // supabase/listas-no-perfil.sql — não é descuido do store.
  it("do link para o perfil, o link deixa de valer", async () => {
    montar({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().definirColecao("Berserk", "perfil"));

    expect(linhas()).toEqual([NO_PERFIL]);
  });

  it("volta para privada", async () => {
    montar({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));

    expect(definirVisibilidadeColecao).toHaveBeenCalledWith("eu", "Berserk", "privada");
    expect(linhas()).toEqual([PRIVADA]);
  });

  // Antes isto era um interruptor, e "tocar no que já está valendo"
  // significava ir para o outro estado. Com três valores, tocar no
  // atual não quer dizer nada — e gravar do mesmo jeito custaria uma
  // ida ao banco e um evento de feed repetido.
  it("escolher o estado que já está valendo não faz nada", async () => {
    montar({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));
    expect(definirVisibilidadeColecao).not.toHaveBeenCalled();
  });

  it("coleção sem linha já é privada, e voltar para privada não grava", async () => {
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));
    expect(definirVisibilidadeColecao).not.toHaveBeenCalled();
  });

  it("não duplica a linha ao trocar de estado duas vezes", async () => {
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));
    await act(async () => useStore.getState().definirColecao("Berserk", "perfil"));
    expect(linhas()).toHaveLength(1);
  });

  it("mexe só na coleção escolhida", async () => {
    const outra = { nome: "Miura", visibilidade: "link", share_id: "tok-2" };
    montar({ colecoes: [outra] });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));

    expect(linhas()).toHaveLength(2);
    expect(linhas().find((c) => c.nome === "Miura")).toEqual(outra);
  });

  // Voltar para privada uma coleção que nunca teve linha: o `update`
  // não acha nada e devolve null. Não há o que guardar, e não é erro.
  it("sem linha no banco, não inventa linha", async () => {
    montar({ colecoes: [PUBLICADA] });
    respondeCom({ privada: null });
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));

    expect(linhas()).toEqual([]);
    expect(useStore.getState().toast).toBe(null);
  });

  it("falhou ao publicar: nada entra e avisa", async () => {
    definirVisibilidadeColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));

    expect(linhas()).toEqual([]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível publicar/i);
  });

  it("falhou ao despublicar: continua publicada e avisa", async () => {
    montar({ colecoes: [PUBLICADA] });
    definirVisibilidadeColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));

    expect(linhas()).toEqual([PUBLICADA]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível despublicar/i);
  });

  // O estado só sai de "ocupado" no `finally`: sem isso, uma falha
  // deixaria os chips desabilitados para sempre.
  it("solta o ocupado mesmo quando falha", async () => {
    definirVisibilidadeColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));
    expect(useStore.getState().colecaoOcupada).toEqual(new Set());
  });

  it("com outra gravação DA MESMA coleção em curso, não dispara a segunda", async () => {
    montar({ colecaoOcupada: new Set(["Berserk"]) });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));
    expect(definirVisibilidadeColecao).not.toHaveBeenCalled();
  });

  // O guard travava QUALQUER coleção enquanto outra estivesse em voo —
  // publicar "Miura" desabilitava o clique em "Berserk" também, embora
  // o botão de "Berserk" continuasse desenhado como livre.
  it("com OUTRA coleção em gravação, esta dispara normalmente", async () => {
    montar({ colecaoOcupada: new Set(["Miura"]) });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));
    expect(definirVisibilidadeColecao).toHaveBeenCalledWith("eu", "Berserk", "link");
  });

  it("sem usuário não tenta nada", async () => {
    montar({ user: null });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));
    expect(definirVisibilidadeColecao).not.toHaveBeenCalled();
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

  it("publicar no link anuncia a lista", async () => {
    comFeed();
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));

    expect(publicarNoFeed).toHaveBeenCalledWith([
      { tipo: "listou", obra_id: null, colecao: "Berserk", dados: {} },
    ]);
    expect(apagarEventosDaLista).not.toHaveBeenCalled();
  });

  // ---------- e publicar no PERFIL não anuncia ----------
  // O evento carrega o NOME da lista e vai para quem segue; a lista no
  // perfil é visível para quem pode ver a ESTANTE, que pode ser bem
  // menos gente (perfil `publico` com estante `amigos`). Anunciar seria
  // contar o recorte para quem não pode abri-lo — e o recorte é
  // justamente o que se está publicando.
  it("publicar no perfil NÃO anuncia", async () => {
    comFeed();
    await act(async () => useStore.getState().definirColecao("Berserk", "perfil"));

    expect(publicarNoFeed).not.toHaveBeenCalled();
    expect(apagarEventosDaLista).not.toHaveBeenCalled();
  });

  // Despublicar é retirar. Deixar "publicou a lista X" no feed de todo
  // mundo depois de retirá-la é o que o bloco 4 do atividades.sql quer
  // evitar — e o feed não pode consultar `colecoes`, que é só do dono.
  it("voltar para privada retira o anúncio", async () => {
    comFeed({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));

    expect(apagarEventosDaLista).toHaveBeenCalledWith("eu", "Berserk");
    expect(publicarNoFeed).not.toHaveBeenCalled();
  });

  // Sair do link para o perfil também retira: o endereço anunciado
  // parou de funcionar (a `colecao_publica` exige `link`), e um feed
  // apontando para um link morto é pior que nenhum feed.
  it("sair do link para o perfil retira o anúncio", async () => {
    comFeed({ colecoes: [PUBLICADA] });
    await act(async () => useStore.getState().definirColecao("Berserk", "perfil"));

    expect(apagarEventosDaLista).toHaveBeenCalledWith("eu", "Berserk");
    expect(publicarNoFeed).not.toHaveBeenCalled();
  });

  // Nunca houve anúncio: não há o que apagar, e uma ida ao banco por
  // gesto que não muda nada é uma ida ao banco desperdiçada.
  it("sair do perfil para privada não tenta retirar anúncio nenhum", async () => {
    comFeed({ colecoes: [NO_PERFIL] });
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));

    expect(apagarEventosDaLista).not.toHaveBeenCalled();
  });

  // O feed vem depois da gravação e nunca a atrapalha.
  it("falhar ao retirar o anúncio não desfaz a despublicação", async () => {
    comFeed({ colecoes: [PUBLICADA] });
    apagarEventosDaLista.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().definirColecao("Berserk", "privada"));

    expect(linhas()).toEqual([PRIVADA]);
    expect(useStore.getState().toast).toBe(null);
  });

  it("publicação que falhou não anuncia nada", async () => {
    comFeed();
    definirVisibilidadeColecao.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().definirColecao("Berserk", "link"));

    expect(publicarNoFeed).not.toHaveBeenCalled();
  });
});
