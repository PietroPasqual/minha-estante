import {
  CONQUISTAS,
  calcularStats,
  conquistaPorId,
  contarDesbloqueadas,
  DEPENDEM_DO_SERVIDOR,
  estadoDasConquistas,
  idsDesbloqueados,
  leuDeMadrugada,
  progressoDe,
  type ContextoDasConquistas,
  type ObraDaConquista,
  type Stats,
} from "@/nucleo/conquistas";
import type { Leitura } from "@/nucleo/streak";
import vetores from "@/nucleo/vetores/conquistas.json";

// ---------- as conquistas contra a web (ADR 0007 e 0038) ----------
describe("o fuso é o do vetor", () => {
  it("a madrugada é a do relógio local", () => {
    expect(process.env.TZ).toBe(vetores.fuso);
  });
});

describe("a lista", () => {
  it("as mesmas conquistas, na mesma ordem, com os mesmos ids, textos e alvos", () => {
    expect(CONQUISTAS.map(({ test: _t, ...resto }) => resto)).toEqual(vetores.lista);
  });

  it("os ids são únicos — é o que `perfis.insignias` guarda", () => {
    expect(new Set(CONQUISTAS.map((c) => c.id)).size).toBe(CONQUISTAS.length);
  });
});

describe("as regras, campo a campo", () => {
  it.each(vetores.regras.map((c) => [c.nome, c] as const))("%s", (_n, caso) => {
    const stats = caso.stats as unknown as Stats;
    expect(idsDesbloqueados(stats)).toEqual(caso.desbloqueadas);
    expect(contarDesbloqueadas(stats)).toBe(caso.quantas);
    expect(Object.fromEntries(CONQUISTAS.map((c) => [c.id, progressoDe(c, stats)]))).toEqual(
      caso.progresso
    );
  });

  it("sem estatística, nada desbloqueado", () => {
    expect(idsDesbloqueados(null)).toEqual(vetores.vazias.semStats);
    expect(idsDesbloqueados(undefined)).toEqual([]);
  });
});

// O vetor fala a língua da web: as obras com os nomes de coluna dela, e a
// meta e as marcas no `localStorage`. Aqui viram o que o app passa.
type ObraDaWeb = {
  chapter: unknown;
  status: string;
  favorite: boolean;
  rating: unknown;
  tags: string[];
  tipo: string | null;
  cover_url: string | null;
  notes: string;
  link: string;
  serie: string | null;
  compartilhada_de: string | null;
  temporada: unknown;
  created_at: string;
};

const paraApp = (o: ObraDaWeb): ObraDaConquista => ({
  chapter: o.chapter,
  status: o.status,
  favorite: o.favorite,
  rating: o.rating,
  tags: o.tags,
  tipo: o.tipo,
  coverUrl: o.cover_url,
  nota: o.notes,
  link: o.link,
  serie: o.serie,
  temporada: o.temporada,
  criadaEm: o.created_at,
});

const SEMANA_DO_VETOR = "2026-09-28";

function contextoDoApp(
  obras: ObraDaWeb[],
  ctx: { amigos?: number; grupos?: number; maxSemana?: number; leituras?: Leitura[] } | null,
  marcas: Record<string, string>
): ContextoDasConquistas {
  const progresso = marcas["meta:progresso"]
    ? (JSON.parse(marcas["meta:progresso"]) as { semana: string; lidos: number })
    : null;
  return {
    ...(ctx ?? {}),
    importadas: obras.filter((o) => o.compartilhada_de).length,
    meta: {
      alvo: parseInt(marcas["meta:alvo"] ?? "30", 10),
      lidos: progresso && progresso.semana === SEMANA_DO_VETOR ? progresso.lidos : 0,
    },
    fezBackup: marcas["achv:backup"] === "1",
    coruja: marcas["achv:coruja"] === "1",
  };
}

describe("a estante vira estatísticas, como na web", () => {
  it.each(vetores.contextos.map((c) => [c.nome, c] as const))("%s", (_n, caso) => {
    const obras = caso.obras as ObraDaWeb[];
    const stats = calcularStats(
      obras.map(paraApp),
      contextoDoApp(obras, caso.ctx as never, caso.marcas as Record<string, string>),
      Date.parse(vetores.agora)
    );
    expect(stats).toEqual(caso.stats);
  });

  it("obra sem data de criação não é de 1970", () => {
    const semData: ObraDaConquista = {
      chapter: 1,
      status: "lendo",
      favorite: false,
      rating: null,
      tags: [],
      tipo: "manga",
      coverUrl: null,
      nota: null,
      link: null,
      serie: null,
      temporada: null,
      criadaEm: null,
    };
    const s = calcularStats([semData], {}, Date.parse(vetores.agora));
    expect(s.diasEstante).toBe(0);
    expect(idsDesbloqueados(s)).toEqual(["primeira-pagina"]);
    const comData = { ...semData, criadaEm: "2026-09-01T12:00:00Z" };
    expect(calcularStats([semData, comData], {}, Date.parse(vetores.agora)).diasEstante).toBe(30);
  });

  it("sem contexto: nada de fora, e o relógio é o de agora", () => {
    const s = calcularStats([]);
    expect(s.metaBatida).toBe(false);
    expect(s.amigos).toBe(0);
    expect(s.diasEstante).toBe(0);
  });
});

describe("a madrugada", () => {
  it.each(vetores.madrugadas.map((c, i) => [i, c] as const))("%i", (_i, caso) => {
    expect(leuDeMadrugada(caso.leituras as (Leitura | null)[] | null)).toBe(caso.madrugada);
  });
});

describe("achar pelo id", () => {
  it("o id desconhecido é null, e não a primeira da lista", () => {
    for (const c of vetores.porId) expect(conquistaPorId(c.id)?.nome ?? null).toBe(c.nome);
  });
});

describe("o que a tela pode afirmar", () => {
  const zerado = calcularStats([], {}, Date.parse(vetores.agora));
  const estadoDe = (id: string, servidorRespondeu: boolean, stats = zerado) =>
    estadoDasConquistas(stats, { servidorRespondeu }).find((e) => e.conquista.id === id);

  it("sem resposta do servidor, as seis que dependem dele ficam a conferir", () => {
    expect([...DEPENDEM_DO_SERVIDOR].sort()).toEqual([
      "boa-indicacao",
      "comunidade",
      "em-boa-companhia",
      "meta-batida",
      "rede-formada",
      "sociavel",
    ]);
    for (const id of DEPENDEM_DO_SERVIDOR) {
      expect(estadoDe(id, false)).toEqual(
        expect.objectContaining({ estado: "conferir", progresso: null })
      );
      expect(estadoDe(id, true)?.estado).toBe("trancada");
    }
    // a que não depende do servidor continua trancada, com barra
    expect(estadoDe("colecionador", false)).toEqual(
      expect.objectContaining({ estado: "trancada", progresso: { atual: 0, alvo: 10, pct: 0 } })
    );
  });

  it("feita é feita, mesmo sem servidor — a contagem guardada já disse", () => {
    const comAmigo = { ...zerado, amigos: 1 };
    expect(estadoDe("sociavel", false, comAmigo)?.estado).toBe("feita");
    expect(estadoDe("sociavel", false, comAmigo)?.progresso).toBeNull();
  });

  it("o backup é pela web, salvo se a marca disser que foi feito", () => {
    expect(estadoDe("precavido", true)?.estado).toBe("web");
    expect(estadoDe("precavido", true, { ...zerado, fezBackup: true })?.estado).toBe("feita");
  });

  it("uma linha por conquista, na ordem da lista", () => {
    expect(
      estadoDasConquistas(zerado, { servidorRespondeu: true }).map((e) => e.conquista.id)
    ).toEqual(CONQUISTAS.map((c) => c.id));
  });
});
