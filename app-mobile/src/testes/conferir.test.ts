import type { Contagem } from "@/nucleo/catalogo/contagem";
import type { Obra } from "@/recursos/estante/repositorio";
import {
  GRAVA_A_CADA,
  LIMITE_POR_RODADA,
  PAUSA_MS,
  chaveDoDia,
  conferirNovidades,
  type DepsDaConferida,
} from "@/recursos/novidades/conferir";

// ---------- a rodada diária (ADR 0032) ----------
const AGORA = Date.parse("2026-10-01T15:00:00.000Z");
const DIA = "2026-10-01";

const obra = (n: number): Obra =>
  ({ id: `o${n}`, name: `Obra ${n}`, tipo: "manga" }) as unknown as Obra;

function montar(quantas: number, extra: Partial<DepsDaConferida> = {}) {
  const marcas = new Map<string, string>();
  const obras = Array.from({ length: quantas }, (_, i) => obra(i + 1));
  const lotes: { ids: string[]; resultados: Record<string, unknown> }[] = [];
  const deps: DepsDaConferida = {
    repo: {
      alvoDaConferida: jest.fn(async () => ({ obras, conhecidos: { o1: 7 } })),
      registrarConferida: jest.fn(async (_u, lote, resultados) => {
        lotes.push({ ids: lote.map((o) => o.id), resultados: { ...resultados } });
        return { comNovidade: Object.keys(resultados).length, atualizadas: 1 };
      }),
    },
    local: {
      ler: async (k) => marcas.get(k) ?? null,
      gravar: async (k, v) => {
        marcas.set(k, v);
      },
    },
    contar: jest.fn(async (): Promise<Contagem | null> => ({
      titulo: "X",
      total: 10,
      aprox: false,
      pub: "lancamento",
    })),
    agora: () => AGORA,
    esperar: jest.fn(async () => {}),
    continuar: () => true,
    ...extra,
  };
  return { deps, marcas, lotes };
}

describe("a rodada diária", () => {
  it("confere todas, grava a cada dez, pausa entre elas e marca o dia", async () => {
    const { deps, marcas, lotes } = montar(GRAVA_A_CADA + 3);
    const resumo = await conferirNovidades("ana", deps);
    expect(resumo).toEqual({ conferidas: 13, comNovidade: 13, atualizadas: 2, completa: true });
    expect(lotes.map((l) => l.ids.length)).toEqual([10, 3]);
    expect(deps.esperar).toHaveBeenCalledTimes(12);
    expect(deps.esperar).toHaveBeenCalledWith(PAUSA_MS);
    expect(marcas.get(chaveDoDia("ana"))).toBe(DIA);
    // os conhecidos de antes vão junto para a comparação
    expect(deps.repo.registrarConferida).toHaveBeenCalledWith(
      "ana",
      expect.any(Array),
      expect.any(Object),
      {
        o1: 7,
      }
    );
  });

  it("pede no máximo o limite da rodada", async () => {
    const { deps } = montar(1);
    await conferirNovidades("ana", deps);
    expect(deps.repo.alvoDaConferida).toHaveBeenCalledWith("ana", LIMITE_POR_RODADA);
  });

  it("já conferiu hoje: nem pergunta ao repositório", async () => {
    const { deps, marcas } = montar(3);
    marcas.set(chaveDoDia("ana"), DIA);
    expect(await conferirNovidades("ana", deps)).toBeNull();
    expect(deps.repo.alvoDaConferida).not.toHaveBeenCalled();
  });

  it("o dia é de cada conta", async () => {
    const { deps, marcas } = montar(1);
    marcas.set(chaveDoDia("bruno"), DIA);
    expect(await conferirNovidades("ana", deps)).not.toBeNull();
  });

  it("estante vazia não marca o dia: a descida que chegar ainda confere hoje", async () => {
    const { deps, marcas } = montar(0);
    expect(await conferirNovidades("ana", deps)).toBeNull();
    expect(marcas.size).toBe(0);
  });

  it("o app saiu da frente: grava o que já fez, e não marca o dia", async () => {
    let restam = 4;
    const { deps, marcas, lotes } = montar(20, { continuar: () => restam-- > 0 });
    const resumo = await conferirNovidades("ana", deps);
    expect(resumo).toMatchObject({ conferidas: 4, completa: false });
    expect(lotes.flatMap((l) => l.ids)).toEqual(["o1", "o2", "o3", "o4"]);
    expect(marcas.size).toBe(0);
  });

  it("a obra que falha não leva as outras, e o incerto não grava número", async () => {
    let n = 0;
    const contar = jest.fn(async (): Promise<Contagem | null> => {
      n += 1;
      if (n === 1) throw new Error("fora do ar");
      if (n === 2) return { titulo: "X", total: 0, aprox: false, pub: "lancamento", incerto: true };
      return null;
    });
    const { deps, lotes } = montar(3, { contar });
    const resumo = await conferirNovidades("ana", deps);
    expect(resumo).toMatchObject({ conferidas: 3, completa: true });
    // as três entram no lote (ganham a data), nenhuma com resultado
    expect(lotes).toEqual([{ ids: ["o1", "o2", "o3"], resultados: {} }]);
  });
});
