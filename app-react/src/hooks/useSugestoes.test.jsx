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
