import { CONQUISTAS, type Stats } from "@/nucleo/conquistas";
import {
  BASE,
  EXPOENTE,
  INSIGNIAS_EM_TELA_ESTREITA,
  LIMITE_INSIGNIAS,
  MINUTOS_POR_XP,
  NIVEL_MAXIMO,
  PAGINAS_POR_XP,
  TITULO_PADRAO,
  XP_POR_CAPITULO,
  XP_POR_EPISODIO,
  alternar,
  escolhasDoPerfil,
  insigniasEmUso,
  insigniasGuardadas,
  mover,
  nivelDe,
  nivelDosTotais,
  tituloEmUso,
  tituloValido,
  titulosDisponiveis,
  xpDe,
  xpParaNivel,
} from "@/nucleo/perfil";
import vetores from "@/nucleo/vetores/perfil.json";

// ---------- o nível, o título e as insígnias contra a web (ADR 0007 e 0039) ----------
// O JSON não carrega NaN, Infinity nem `undefined`: o gerador os grava
// marcados, e aqui eles voltam a ser o que eram.
const ESPECIAIS: Record<string, number> = {
  NaN: Number.NaN,
  Infinity: Infinity,
  "-Infinity": -Infinity,
};
const deJson = (v: unknown): unknown => {
  if (v && typeof v === "object" && "especial" in v) {
    return ESPECIAIS[(v as { especial: string }).especial];
  }
  if (v && typeof v === "object" && "indefinido" in v) return undefined;
  return v;
};

const STATS = vetores.estatisticas as unknown as Record<string, Stats | null>;

describe("as constantes", () => {
  it("as mesmas da web", () => {
    expect({
      XP_POR_CAPITULO,
      XP_POR_EPISODIO,
      PAGINAS_POR_XP,
      MINUTOS_POR_XP,
      BASE,
      EXPOENTE,
      NIVEL_MAXIMO,
      TITULO_PADRAO,
      LIMITE_INSIGNIAS,
      INSIGNIAS_EM_TELA_ESTREITA,
    }).toEqual(vetores.constantes);
  });
});

describe("o nível", () => {
  it.each(vetores.limiares.map((c) => [JSON.stringify(c.n), c] as const))(
    "o nível %s começa onde a web diz",
    (_n, caso) => {
      expect(xpParaNivel(deJson(caso.n) as number)).toBe(caso.xp);
    }
  );

  it.each(vetores.xps.map((c, i) => [i, c] as const))("totais %i viram o mesmo XP", (_i, caso) => {
    const totais =
      caso.totais &&
      Object.fromEntries(Object.entries(caso.totais).map(([k, v]) => [k, deJson(v)]));
    expect(xpDe(totais)).toBe(caso.xp);
    expect(nivelDosTotais(totais)).toEqual(caso.nivel);
  });

  it.each(vetores.porXp.map((c) => [JSON.stringify(c.xp), c] as const))(
    "%s XP é o mesmo nível",
    (_x, caso) => {
      expect(nivelDe(deJson(caso.xp))).toEqual(caso.nivel);
    }
  );
});

describe("o título", () => {
  it.each(vetores.titulos.map((c) => [c.stats, c] as const))("estatísticas %s", (nome, caso) => {
    const stats = STATS[nome];
    expect(titulosDisponiveis(stats)).toEqual(caso.disponiveis);
    for (const p of caso.pedidos) {
      const titulo = deJson(p.titulo);
      expect([titulo, tituloValido(titulo, stats)]).toEqual([titulo, p.valido]);
      expect([titulo, tituloEmUso(titulo, stats)]).toEqual([titulo, p.emUso]);
    }
  });
});

describe("as insígnias", () => {
  it.each(vetores.insignias.map((c) => [c.stats, c] as const))("estatísticas %s", (nome, caso) => {
    const stats = STATS[nome];
    for (const c of caso.casos) {
      const ids = deJson(c.ids);
      expect([ids, insigniasEmUso(ids, stats)]).toEqual([ids, c.emUso]);
    }
  });

  it("o que quem visita vê: a lista guardada, só sem o que não existe", () => {
    for (const c of vetores.guardadas) {
      const ids = deJson(c.ids);
      expect([ids, insigniasGuardadas(ids)]).toEqual([ids, c.guardadas]);
    }
  });

  it("subir e descer", () => {
    for (const m of vetores.movimentos) {
      expect([m.de, m.para, mover(m.ids, m.de, m.para)]).toEqual([m.de, m.para, m.resultado]);
    }
  });

  it("subir e descer não mexe na lista de entrada", () => {
    const ids = ["a", "b", "c"];
    mover(ids, 0, 2);
    expect(ids).toEqual(["a", "b", "c"]);
  });

  it("pôr e tirar, com o limite", () => {
    for (const a of vetores.alternancias) {
      expect([a.ids, a.id, alternar(a.ids, a.id)]).toEqual([a.ids, a.id, a.resultado]);
    }
  });
});

// ---------- a regra do app: o que ele não sabe julgar, ele não apaga ----------
describe("as escolhas do perfil", () => {
  const poucas = STATS.poucas as Stats;
  const zerada = STATS.zerada as Stats;

  it("sem nada que o app não saiba julgar, é a regra da web", () => {
    for (const nome of ["zerada", "poucas", "muitas"]) {
      const stats = STATS[nome] as Stats;
      for (const titulo of [null, "Colecionador", "Lendário", "Precavido", "Não existe"]) {
        for (const insignias of [null, ["sociavel", "lendario"], ["coruja", "precavido"]]) {
          const e = escolhasDoPerfil({ titulo, insignias }, stats, []);
          expect(e.titulo).toBe(tituloEmUso(titulo, stats));
          expect(e.titulos).toEqual(titulosDisponiveis(stats));
          expect(e.insignias).toEqual(insigniasEmUso(insignias, stats));
        }
      }
    }
  });

  it("quanto falta conta as conquistas, e não o padrão", () => {
    expect(escolhasDoPerfil({ titulo: null, insignias: null }, zerada).faltam).toBe(
      CONQUISTAS.length
    );
    // "poucas" abre quatro
    expect(escolhasDoPerfil({ titulo: null, insignias: null }, poucas).faltam).toBe(
      CONQUISTAS.length - 4
    );
  });

  it("a Precavido escolhida na web continua — e não é oferecida a quem não a guardou", () => {
    const comEla = escolhasDoPerfil(
      { titulo: "Precavido", insignias: ["precavido", "colecionador"] },
      poucas
    );
    expect(comEla.titulo).toBe("Precavido");
    expect(comEla.titulos).toEqual([
      "Leitor",
      "Primeira página",
      "Colecionador",
      "Centenário",
      "Sociável",
      "Precavido",
    ]);
    expect(comEla.insignias).toEqual(["precavido", "colecionador"]);
    expect(comEla.disponiveis).toEqual([
      "primeira-pagina",
      "colecionador",
      "centenario",
      "sociavel",
      "precavido",
    ]);

    const semEla = escolhasDoPerfil({ titulo: "Colecionador", insignias: ["sociavel"] }, poucas);
    expect(semEla.titulos).not.toContain("Precavido");
    expect(semEla.disponiveis).not.toContain("precavido");
    expect(semEla.titulo).toBe("Colecionador");
  });

  it("o que o app não sabe julgar não abre o que está trancado", () => {
    const e = escolhasDoPerfil(
      { titulo: "Lendário", insignias: ["lendario", "nao-existe"] },
      poucas
    );
    expect(e.titulo).toBe(TITULO_PADRAO);
    expect(e.insignias).toEqual([]);
  });

  it("três no máximo, mesmo com a que fica", () => {
    const e = escolhasDoPerfil(
      {
        titulo: null,
        insignias: ["precavido", "colecionador", "centenario", "primeira-pagina"],
      },
      poucas
    );
    expect(e.insignias).toEqual(["precavido", "colecionador", "centenario"]);
  });

  it("o padrão guardado por engano é o padrão", () => {
    expect(escolhasDoPerfil({ titulo: "Leitor", insignias: [] }, poucas).titulo).toBe("Leitor");
  });
});
