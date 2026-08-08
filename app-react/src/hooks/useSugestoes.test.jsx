import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, act, cleanup } from "@testing-library/react";

const buscarSugestoes = vi.fn(async () => []);
const esperaDoAniList = vi.fn(() => 0);
vi.mock("../services/capitulosService", () => ({
  buscarSugestoes: (...a) => buscarSugestoes(...a),
  esperaDoAniList: (...a) => esperaDoAniList(...a),
  buscarCapitulos: vi.fn(),
}));

import { useSugestoes } from "./useSugestoes";

// espelha o hook num objeto para o teste inspecionar sem tela
const montar = (nome, ativo = true, tipo = "manga") => {
  const visto = { atual: null, desenhos: 0 };
  const Espia = ({ nome, ativo, tipo }) => {
    visto.atual = useSugestoes(nome, ativo, tipo);
    visto.desenhos++;
    return null;
  };
  const r = render(<Espia nome={nome} ativo={ativo} tipo={tipo} />);
  return {
    visto,
    redesenhar: (n, a = true, t = "manga") => r.rerender(<Espia nome={n} ativo={a} tipo={t} />),
  };
};

const passar = async (ms) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};

describe("sugestões enquanto se digita", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    buscarSugestoes.mockClear();
    buscarSugestoes.mockResolvedValue([]);
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("não vai à rede com menos de 3 letras", async () => {
    const { redesenhar } = montar("be");
    await passar(1000);
    expect(buscarSugestoes).not.toHaveBeenCalled();
    redesenhar("ber");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenCalledWith("ber", "manga");
  });

  // Trocar o tipo troca o catálogo consultado: sem o tipo nas
  // dependências, a lista de mangás continuava na tela depois de o
  // formulário já estar em "anime".
  it("trocar o tipo com o nome digitado busca de novo, na fonte certa", async () => {
    const { redesenhar } = montar("berserk", true, "manga");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenCalledWith("berserk", "manga");

    redesenhar("berserk", true, "anime");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenLastCalledWith("berserk", "anime");
    expect(buscarSugestoes).toHaveBeenCalledTimes(2);
  });

  it("digitar rápido dispara UMA busca, não uma por tecla", async () => {
    const { redesenhar } = montar("ber");
    redesenhar("bers");
    redesenhar("berse");
    redesenhar("berserk");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenCalledTimes(1);
    expect(buscarSugestoes).toHaveBeenCalledWith("berserk", "manga");
  });

  it("resposta atrasada de uma busca antiga não sobrescreve a nova", async () => {
    let resolverAntiga;
    buscarSugestoes.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolverAntiga = r;
        })
    );
    const { visto, redesenhar } = montar("berserk");
    await passar(700); // a antiga saiu e está pendente

    buscarSugestoes.mockResolvedValueOnce([{ id: "novo", titulo: "Vagabond" }]);
    redesenhar("vagabond");
    await passar(700); // a nova saiu e respondeu

    await act(async () => {
      resolverAntiga([{ id: "velho", titulo: "Berserk" }]);
    });
    expect(visto.atual.sugestoes.map((s) => s.titulo)).toEqual(["Vagabond"]);
  });

  it("desligado (edição de obra) não busca nada", async () => {
    montar("berserk", false);
    await passar(1000);
    expect(buscarSugestoes).not.toHaveBeenCalled();
  });

  it("erro na busca não deixa lista velha na tela", async () => {
    buscarSugestoes.mockResolvedValueOnce([{ id: "1", titulo: "Berserk" }]);
    const { visto, redesenhar } = montar("berserk");
    await passar(700);
    expect(visto.atual.sugestoes).toHaveLength(1);

    buscarSugestoes.mockRejectedValueOnce(new Error("rede caiu"));
    redesenhar("vagabond");
    await passar(700);
    expect(visto.atual.sugestoes).toEqual([]);
  });

  it("limpar esvazia a lista", async () => {
    buscarSugestoes.mockResolvedValueOnce([{ id: "1", titulo: "Berserk" }]);
    const { visto } = montar("berserk");
    await passar(700);
    await act(async () => {
      visto.atual.limpar();
    });
    expect(visto.atual.sugestoes).toEqual([]);
  });

  // ---------- o clique que precisava de um segundo clique ----------
  // Escolher uma sugestão escreve o título no campo Nome. O nome é
  // dependência do efeito, então 600ms depois a busca saía DE NOVO e a
  // mesma lista reaparecia por cima do formulário já preenchido. Parecia
  // que o toque não tinha pego — e o segundo toque só reescolhia a mesma
  // obra, o que dava certo por acidente.
  //
  // Fora que era uma requisição por escolha, do lado errado da conta: a
  // resposta já estava na mão.
  it("depois de escolher, o nome preenchido não dispara busca nova", async () => {
    buscarSugestoes.mockResolvedValueOnce([{ id: "1", titulo: "I'm the Max-Level Newbie" }]);
    const { visto, redesenhar } = montar("max level");
    await passar(700);
    expect(visto.atual.sugestoes).toHaveLength(1);

    // é o que o formulário faz ao escolher: escreve o título e limpa
    await act(async () => {
      visto.atual.limpar("I'm the Max-Level Newbie");
    });
    redesenhar("I'm the Max-Level Newbie");
    await passar(1000);

    expect(visto.atual.sugestoes).toEqual([]);
    expect(buscarSugestoes).toHaveBeenCalledTimes(1);
  });

  // ---------- o tipo faz parte da pergunta ----------
  // A primeira versão do guarda olhava só o TÍTULO. Escolher a sugestão
  // e depois trocar o chip de mídia (escolheu o mangá, quis o anime)
  // caía no mesmo guarda, e a lista nunca vinha do catálogo novo — o
  // defeito que este hook já teve uma vez, quando `tipo` não estava nas
  // dependências, voltando por outra porta.
  it("trocar o tipo depois de escolher volta a buscar, na fonte nova", async () => {
    buscarSugestoes.mockResolvedValueOnce([{ id: "1", titulo: "Berserk" }]);
    const { visto, redesenhar } = montar("bers", true, "manga");
    await passar(700);
    await act(async () => {
      visto.atual.limpar("Berserk");
    });
    redesenhar("Berserk", true, "manga");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenCalledTimes(1); // quieto, como deve

    buscarSugestoes.mockResolvedValueOnce([{ id: "2", titulo: "Berserk (1997)" }]);
    redesenhar("Berserk", true, "anime");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenLastCalledWith("Berserk", "anime");
    expect(visto.atual.sugestoes).toHaveLength(1);
  });

  // Mas o campo continua sendo um campo: mexer nele depois volta a
  // sugerir, senão corrigir o título deixaria a pessoa sem lista.
  it("editar o nome depois de escolher volta a sugerir", async () => {
    buscarSugestoes.mockResolvedValueOnce([{ id: "1", titulo: "Berserk" }]);
    const { visto, redesenhar } = montar("bers");
    await passar(700);
    await act(async () => {
      visto.atual.limpar("Berserk");
    });
    redesenhar("Berserk");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenCalledTimes(1);

    buscarSugestoes.mockResolvedValueOnce([{ id: "2", titulo: "Berserk of Gluttony" }]);
    redesenhar("Berserk of");
    await passar(1000);
    expect(buscarSugestoes).toHaveBeenCalledTimes(2);
    expect(visto.atual.sugestoes).toHaveLength(1);
  });

  // Lista vazia por limite de requisição e lista vazia por "não existe"
  // são a mesma coisa na tela se o hook não contar a diferença — e é a
  // primeira que faz a pessoa tentar de novo na pior hora possível.
  describe("pausa pedida pelo catálogo", () => {
    beforeEach(() => esperaDoAniList.mockReturnValue(0));

    it("sem limite, não há espera para mostrar", async () => {
      const { visto } = montar("berserk");
      await passar(700);
      expect(visto.atual.espera).toBe(0);
    });

    it("com limite, o hook diz quantos segundos faltam", async () => {
      esperaDoAniList.mockReturnValue(42);
      const { visto } = montar("berserk");
      await passar(700);
      expect(visto.atual.espera).toBe(42);
      expect(visto.atual.sugestoes).toEqual([]);
    });

    it("a espera é lida mesmo quando a busca falha", async () => {
      buscarSugestoes.mockRejectedValueOnce(new Error("rede caiu"));
      esperaDoAniList.mockReturnValue(15);
      const { visto } = montar("berserk");
      await passar(700);
      expect(visto.atual.espera).toBe(15);
    });
  });
});
