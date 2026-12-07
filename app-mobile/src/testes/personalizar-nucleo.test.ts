import type { Stats } from "@/nucleo/conquistas";
import {
  DETALHES_VAZIOS,
  acrescentarTag,
  lerDetalhes,
  quantosDetalhes,
  tagsDaEstante,
} from "@/nucleo/novaObra";
import {
  EMOJIS_SUGERIDOS,
  PRAZOS,
  prazoPorId,
  quandoVence,
  statusEmUso,
  sugestaoDaObra,
  textoDoStatusValido,
} from "@/nucleo/status";
import {
  CORES,
  molduraLiberada,
  molduraPorId,
  moldurasNaGrade,
  progressoDaMoldura,
  requisitoEmTexto,
} from "@/recursos/molduras/catalogo";
import { MOLDURAS, PALETA } from "@/recursos/molduras/pacote";

// ---------- as regras do Personalizar e do "Mais detalhes" (Passo 16o, ADR 0069) ----------
const m = (id: string) => {
  const achada = molduraPorId(id);
  if (!achada) throw new Error(id);
  return achada;
};
const stats = (parte: Partial<Stats>) => ({ totalObras: 0, ...parte }) as Stats;
const dias = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    delta: 1,
    created_at: new Date(Date.UTC(2026, 8, 1 + i, 15)).toISOString(),
  }));
const CTX = { stats: null, leituras: [], cedidas: [], guardada: null };

describe("as molduras", () => {
  it("o catálogo é o do site: 14, com nome e um requisito cada", () => {
    expect(MOLDURAS).toHaveLength(14);
    for (const x of MOLDURAS) {
      expect(x.nome).toBeTruthy();
      expect(Object.keys(x.requisito)).toHaveLength(1);
    }
  });

  it("a conquista libera; sem ela, trancada com o progresso", () => {
    expect(molduraLiberada(m("anel"), CTX)).toBe(false);
    expect(molduraLiberada(m("anel"), { ...CTX, stats: stats({ totalObras: 1 }) })).toBe(true);
    expect(
      progressoDaMoldura(m("pontilhada"), { stats: stats({ totalObras: 4 }), leituras: [] })
    ).toEqual({
      atual: 4,
      alvo: 10,
    });
    expect(requisitoEmTexto(m("pontilhada"))).toBe("Colecionador: 10 obras na estante");
  });

  it("a sequência conta os dias seguidos, até o alvo", () => {
    expect(molduraLiberada(m("tracejada"), { ...CTX, leituras: dias(6) })).toBe(false);
    expect(molduraLiberada(m("tracejada"), { ...CTX, leituras: dias(7) })).toBe(true);
    expect(progressoDaMoldura(m("tracejada"), { stats: null, leituras: dias(9) })).toEqual({
      atual: 7,
      alvo: 7,
    });
    expect(requisitoEmTexto(m("cantos"))).toBe("30 dias seguidos de leitura");
  });

  it("a guardada vale mesmo sem a história no aparelho", () => {
    expect(molduraLiberada(m("chama"), { ...CTX, guardada: "chama" })).toBe(true);
  });

  it("as de presente só aparecem e valem para quem as ganhou", () => {
    const ids = (c: string[], g: string | null = null) => moldurasNaGrade(c, g).map((x) => x.id);
    expect(ids([])).not.toContain("inverno");
    expect(ids(["inverno"])).toContain("inverno");
    expect(ids([], "inverno")).toContain("inverno");
    expect(molduraLiberada(m("inverno"), CTX)).toBe(false);
    expect(molduraLiberada(m("inverno"), { ...CTX, cedidas: ["inverno"] })).toBe(true);
    expect(requisitoEmTexto(m("inverno"))).toBe("Só de presente");
    expect(progressoDaMoldura(m("inverno"), CTX)).toBeNull();
  });

  it("a Soneca (Kuromi) e a Orelhas (gato) ficam abertas no app", () => {
    const ids = moldurasNaGrade([], null).map((x) => x.id);
    expect(ids).toContain("soneca");
    expect(ids).toContain("orelhas");
    expect(molduraLiberada(m("soneca"), CTX)).toBe(true);
    expect(molduraLiberada(m("orelhas"), CTX)).toBe(true);
  });

  it("as cores são a paleta do site, com nome", () => {
    expect(CORES.map((c) => c.id)).toEqual(Object.keys(PALETA));
    for (const c of CORES) expect(c.nome).toBeTruthy();
    expect(molduraPorId("do-futuro")).toBeNull();
  });
});

describe("o status", () => {
  const agora = new Date(2026, 11, 4, 10, 0);

  it("os prazos: hoje até o fim do dia, a semana com folga, para sempre sem prazo", () => {
    expect(PRAZOS.map((p) => p.id)).toEqual(["hoje", "4h", "3d", "1s", "sempre"]);
    expect(new Date(prazoPorId("hoje")?.calcular(agora) as string).getHours()).toBe(23);
    expect(Date.parse(prazoPorId("4h")?.calcular(agora) as string) - agora.getTime()).toBe(
      4 * 3600e3
    );
    expect(Date.parse(prazoPorId("1s")?.calcular(agora) as string) - agora.getTime()).toBeLessThan(
      7 * 864e5
    );
    expect(prazoPorId("sempre")?.calcular(agora)).toBeNull();
    expect(prazoPorId("nunca")).toBeNull();
  });

  it("vencido some; sem emoji nem texto, nada", () => {
    const de = { emoji: "📖", texto: "lendo", expiraEm: new Date(2026, 11, 4, 9).toISOString() };
    expect(statusEmUso(de, agora)).toBeNull();
    expect(statusEmUso({ ...de, expiraEm: null }, agora)).toEqual({ emoji: "📖", texto: "lendo" });
    expect(statusEmUso({ emoji: null, texto: null, expiraEm: null }, agora)).toBeNull();
    expect(statusEmUso({ ...de, expiraEm: "lixo" }, agora)).toBeNull();
    expect(statusEmUso(null)).toBeNull();
  });

  it("o texto: uma linha, de 1 a 60", () => {
    expect(textoDoStatusValido("lendo")).toBe(true);
    expect(textoDoStatusValido("   ")).toBe(false);
    expect(textoDoStatusValido("a\nb")).toBe(false);
    expect(textoDoStatusValido("x".repeat(61))).toBe(false);
  });

  it("a sugestão sai da obra em leitura, cortada no limite", () => {
    expect(sugestaoDaObra({ name: "Berserk" })).toEqual({ emoji: "📖", texto: "lendo Berserk" });
    expect(sugestaoDaObra({ name: "x".repeat(80) })?.texto).toHaveLength(60);
    expect(sugestaoDaObra(null)).toBeNull();
    expect(EMOJIS_SUGERIDOS).toContain("📖");
  });

  it("quando vence, em palavras", () => {
    expect(quandoVence(null)).toBe("não expira");
    expect(quandoVence(new Date(2026, 11, 4, 18, 5).toISOString(), agora)).toBe("some às 18:05");
    expect(quandoVence(new Date(2026, 11, 6, 8, 0).toISOString(), agora)).toBe(
      "some em 06/12, 08:00"
    );
  });
});

describe("os detalhes da obra nova", () => {
  const sem = { comTemporada: true };

  it("vazio não vira campo", () => {
    expect(lerDetalhes(DETALHES_VAZIOS, sem)).toEqual({ campos: {}, capa: null, recusa: null });
    expect(quantosDetalhes(DETALHES_VAZIOS, " ")).toBe(0);
  });

  it("o preenchido vira campo da porta única", () => {
    const d = {
      favorito: true,
      nota: 8,
      pasta: " Marvel ",
      link: "https://ler.exemplo/x",
      capa: "https://capas.exemplo/a.jpg",
      capituloInicial: "12,5",
      temporada: "2",
    };
    expect(lerDetalhes(d, sem)).toEqual({
      campos: {
        favorite: true,
        rating: 8,
        serie: "Marvel",
        link: "https://ler.exemplo/x",
        primeiroCapitulo: 12.5,
        temporada: 2,
      },
      capa: "https://capas.exemplo/a.jpg",
      recusa: null,
    });
    expect(quantosDetalhes(d, "minha anotação")).toBe(8);
  });

  it("o tipo sem temporada ignora a temporada", () => {
    expect(
      lerDetalhes({ ...DETALHES_VAZIOS, temporada: "200" }, { comTemporada: false }).recusa
    ).toBeNull();
  });

  it("recusa antes de a obra entrar, com o campo certo", () => {
    const campo = (parte: object) =>
      lerDetalhes({ ...DETALHES_VAZIOS, ...parte }, sem).recusa?.campo;
    expect(campo({ capa: "http://inseguro/a.jpg" })).toBe("capa");
    expect(campo({ temporada: "100" })).toBe("temporada");
    expect(campo({ capituloInicial: "-1" })).toBe("capituloInicial");
    expect(campo({ capituloInicial: "abc" })).toBe("capituloInicial");
    expect(campo({ pasta: "p".repeat(201) })).toBe("pasta");
    expect(campo({ link: "l".repeat(2001) })).toBe("link");
    expect(campo({ nota: 11 })).toBe("nota");
  });
});

describe("as tags da estante (Passo 16r)", () => {
  const obras = [
    { tags: ["Ação", "seinen", "_arquivada"] },
    { tags: ["acao", "drama"] },
    { tags: ["drama", "ação", " "] },
  ];
  it("das mais usadas para as menos, sem as de sistema, uma grafia só", () => {
    expect(tagsDaEstante(obras, "")).toEqual(["Ação", "drama", "seinen"]);
  });
  it("tira as que já estão no campo e filtra pelo pedaço", () => {
    expect(tagsDaEstante(obras, "drama, ")).toEqual(["Ação", "seinen"]);
    expect(tagsDaEstante(obras, "drama, se")).toEqual(["seinen"]);
    expect(tagsDaEstante(obras, "ACA")).toEqual(["Ação"]);
    expect(tagsDaEstante(obras, "", 1)).toEqual(["Ação"]);
  });
  it("acrescentar completa o pedaço e deixa a vírgula pronta", () => {
    expect(acrescentarTag("", "drama")).toBe("drama, ");
    expect(acrescentarTag("ação, se", "seinen")).toBe("ação, seinen, ");
    expect(acrescentarTag("ação, ", "drama")).toBe("ação, drama, ");
  });
});
