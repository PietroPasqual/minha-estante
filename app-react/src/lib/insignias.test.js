import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  LIMITE_INSIGNIAS,
  INSIGNIAS_EM_TELA_ESTREITA,
  alternar,
  desenharInsignias,
  insigniasEmUso,
  insigniasGuardadas,
  mover,
} from "./insignias";

// Uma obra basta para "primeira-pagina"; dez para "colecionador".
const stats = (totalObras) => ({ totalObras, totalCaps: 0 });

describe("o limite é três, e o banco sabe disso", () => {
  it("são três", () => {
    expect(LIMITE_INSIGNIAS).toBe(3);
  });

  // ---------- o número mora em DOIS lugares ----------
  // Aqui e no CHECK do `perfil-fase-2.sql`. O `listas-e-sql.test.js`
  // compara listas, não números, então esta é a conferência do número —
  // e ela lê o .sql, como as outras.
  it("o CHECK do banco pede o mesmo número", () => {
    const sql = readFileSync(resolve(process.cwd(), "..", "supabase", "perfil-fase-2.sql"), "utf8");
    const m = sql.match(/perfis_insignias_ate_3[\s\S]*?cardinality\(insignias\)\s*<=\s*(\d+)/);
    expect(m, "sumiu a trava de quantidade do SQL").toBeTruthy();
    expect(Number(m[1])).toBe(LIMITE_INSIGNIAS);
  });

  it("cheio devolve nulo, e não empurra a mais antiga", () => {
    const cheia = ["primeira-pagina", "colecionador", "centenario"];
    expect(alternar(cheia, "devorador")).toBeNull();
    // A lista de entrada não foi tocada.
    expect(cheia).toHaveLength(3);
  });

  it("tirar abre vaga", () => {
    const cheia = ["primeira-pagina", "colecionador", "centenario"];
    const menos = alternar(cheia, "colecionador");
    expect(menos).toEqual(["primeira-pagina", "centenario"]);
    expect(alternar(menos, "devorador")).toHaveLength(3);
  });

  it("alternar não repete", () => {
    const uma = alternar(["primeira-pagina"], "primeira-pagina");
    expect(uma).toEqual([]);
  });
});

// ---------- o banco guarda a escolha; o direito é recalculado ----------
// Mesma regra do título e da moldura.
describe("uma insígnia não sobrevive ao que a justificava", () => {
  it("mostra a que está liberada", () => {
    expect(insigniasEmUso(["primeira-pagina"], stats(1))).toEqual(["primeira-pagina"]);
  });

  it("some a que deixou de valer", () => {
    // "colecionador" pede 10 obras.
    expect(insigniasEmUso(["colecionador"], stats(1))).toEqual([]);
  });

  it("id que não existe sai em silêncio", () => {
    expect(insigniasEmUso(["mestre-supremo", "primeira-pagina"], stats(1))).toEqual([
      "primeira-pagina",
    ]);
  });

  it("sem stats não mostra nada", () => {
    expect(insigniasEmUso(["primeira-pagina"], null)).toEqual([]);
  });

  it("lista vazia, nula ou de outro tipo devolve vazio", () => {
    for (const v of [[], null, undefined, "primeira-pagina", 3]) {
      expect(insigniasEmUso(v, stats(99))).toEqual([]);
    }
  });

  // ---------- o corte vem DEPOIS do filtro ----------
  // Cortar antes deixaria "três escolhidas, uma válida" mostrando uma
  // só, quando as outras duas que a pessoa escolheu poderiam aparecer.
  it("quatro escolhidas com uma inválida mostram três válidas", () => {
    const escolhidas = ["colecionador", "primeira-pagina", "centenario", "devorador"];
    const emUso = insigniasEmUso(escolhidas, { totalObras: 1, totalCaps: 600 });
    expect(emUso).toEqual(["primeira-pagina", "centenario", "devorador"]);
  });

  it("a ordem escolhida é preservada", () => {
    const emUso = insigniasEmUso(["centenario", "primeira-pagina"], {
      totalObras: 1,
      totalCaps: 100,
    });
    expect(emUso).toEqual(["centenario", "primeira-pagina"]);
  });
});

// Quem visita não lê as obras nem as leituras de outra pessoa, então não
// tem como recalcular. Desenha o que veio do banco.
describe("quem visita não recalcula", () => {
  it("mostra o guardado sem perguntar por stats", () => {
    expect(insigniasGuardadas(["colecionador"])).toEqual(["colecionador"]);
  });

  it("mas ainda filtra id que o app não conhece", () => {
    expect(insigniasGuardadas(["mestre-supremo", "coruja"])).toEqual(["coruja"]);
  });

  it("e ainda corta no limite", () => {
    const cinco = ["primeira-pagina", "colecionador", "centenario", "devorador", "lendario"];
    expect(insigniasGuardadas(cinco)).toHaveLength(LIMITE_INSIGNIAS);
  });

  it("nulo vira vazio", () => {
    expect(insigniasGuardadas(null)).toEqual([]);
  });
});

describe("mover de lugar", () => {
  const tres = ["a", "b", "c"];

  it("sobe", () => {
    expect(mover(tres, 1, 0)).toEqual(["b", "a", "c"]);
  });

  it("desce", () => {
    expect(mover(tres, 0, 1)).toEqual(["b", "a", "c"]);
  });

  it("não toca a lista de entrada", () => {
    mover(tres, 0, 2);
    expect(tres).toEqual(["a", "b", "c"]);
  });

  // O botão "subir" na primeira fica `disabled`, mas pode ser chamado
  // por teclado em navegador que ignore o atributo.
  it("índice fora da lista devolve a lista igual", () => {
    expect(mover(tres, 0, -1)).toBe(tres);
    expect(mover(tres, 0, 9)).toBe(tres);
    expect(mover(tres, 1, 1)).toBe(tres);
  });
});

describe("o que a tela desenha", () => {
  // ---------- traçado, e não emoji ----------
  // O `IconesConquista.jsx` existe porque 📖 é chapado, 🏆 é lustroso e
  // 🐉 é 3D — três famílias de desenho lado a lado, cada uma renderizada
  // de um jeito diferente em cada aparelho. A tela de estatísticas já
  // tinha trocado; as insígnias nasceram com o emoji por descuido, e a
  // foto mostrou.
  it("nome e traçado de cada uma", () => {
    const [i] = desenharInsignias(["coruja"]);
    expect(i.id).toBe("coruja");
    expect(i.nome).toBe("Coruja");
    expect(typeof i.Icone, "a insígnia perdeu o desenho").toBe("function");
    expect(i, "voltou a carregar emoji").not.toHaveProperty("emo");
  });

  // Conquista nova sem desenho na tabela sairia `undefined`, e um
  // `undefined` usado como componente derruba a tela inteira.
  it("toda insígnia devolvida tem desenho", () => {
    const todas = desenharInsignias(["coruja", "critico", "primeira-pagina"]);
    expect(todas).toHaveLength(3);
    for (const i of todas) expect(typeof i.Icone).toBe("function");
  });

  it("id desconhecido não vira item vazio", () => {
    expect(desenharInsignias(["mestre-supremo"])).toEqual([]);
  });
});

// ---------- o corte em tela estreita ----------
// Três emoji ao lado de um nome comem ~60px, e num card de feed a 320px
// o nome já briga com o horário e o menu "⋯". Cortadas, e não
// encolhidas: emoji menor vira mancha.
describe("em tela estreita sobra uma", () => {
  it("o número é um", () => {
    expect(INSIGNIAS_EM_TELA_ESTREITA).toBe(1);
  });

  it("e é menor que o limite, senão o corte não corta nada", () => {
    expect(INSIGNIAS_EM_TELA_ESTREITA).toBeLessThan(LIMITE_INSIGNIAS);
  });
});
