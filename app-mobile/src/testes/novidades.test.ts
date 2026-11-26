import { aplicarConferida } from "@/nucleo/novidades";
import vetores from "@/nucleo/vetores/novidades.json";

// ---------- a conferida contra a web (ADR 0032) ----------
// Um caso do vetor diverge de propósito: a obra sem total cadastrado e
// nunca conferida. A web anuncia o total inteiro como novidade (compara
// com `Number(null)`, que é 0); o app não anuncia nada — não há com o que
// comparar. O resto — o que regravar e o que lembrar — é igual.
const SEM_BASE = "sem total cadastrado e nunca conferida";

describe("a conferida responde como a web", () => {
  it.each(vetores.conferidas.map((c) => [c.nome, c] as const))("%s", (nome, caso) => {
    const obra = {
      id: "o",
      lastChapter: caso.obra.last_chapter as number | string | null,
      pubStatus: caso.obra.pub_status,
    };
    const conhecidos: Record<string, number> = caso.conhecido === null ? {} : { o: caso.conhecido };
    const {
      novidades,
      atualizar,
      conhecidos: depois,
    } = aplicarConferida([obra], caso.r ? { o: caso.r } : {}, conhecidos);
    const esperadoNovos = nome === SEM_BASE ? null : caso.novos;
    expect(novidades.o ?? null).toBe(esperadoNovos);
    expect(atualizar[0] ?? null).toEqual(caso.atualizar ? { ...caso.atualizar, id: "o" } : null);
    expect(depois.o ?? null).toBe(caso.conhecidoDepois);
  });

  it("o caso que diverge existe no vetor, e a web anuncia o total inteiro", () => {
    const caso = vetores.conferidas.find((c) => c.nome === SEM_BASE);
    expect(caso?.novos).toBe(120);
  });

  it("não mexe nos conhecidos de entrada, e cada obra cuida da sua", () => {
    const antes = { a: 10 };
    const { conhecidos, novidades } = aplicarConferida(
      [
        { id: "a", lastChapter: 10, pubStatus: "lancamento" },
        { id: "b", lastChapter: 5, pubStatus: "lancamento" },
      ],
      { a: { total: 12 }, b: { total: 7 } },
      antes
    );
    expect(antes).toEqual({ a: 10 });
    expect(conhecidos).toEqual({ a: 12, b: 7 });
    expect(novidades).toEqual({ a: 2, b: 2 });
  });
});
