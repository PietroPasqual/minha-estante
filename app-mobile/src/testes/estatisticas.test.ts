import {
  MINIMO_ANOS,
  fraseDoAno,
  leiturasTerminadas,
  melhorAno,
  melhorDe,
  porAno,
  semDataDeFim,
} from "@/nucleo/anos";
import {
  MINIMO_NOTAS,
  faltamParaDesvio,
  fraseDeNotas,
  histogramaDeNotas,
  mediaEDesvio,
  notasDe,
  semGenero,
} from "@/nucleo/estatisticas";
import {
  MINIMO_DURACOES,
  duracaoDaEstante,
  duracoesDe,
  faltamParaMediana,
  fraseDeTempo,
  maratonas,
  medianaDeDias,
  ritmoDe,
  type ObraComRitmo,
} from "@/nucleo/ritmo";
import { inicioSemana, mapaDeCalor, porSemana, type Leitura } from "@/nucleo/streak";
import vetores from "@/nucleo/vetores/estatisticas.json";

// ---------- a tela de Estatísticas contra a web (ADR 0007 e 0037) ----------
// As obras do vetor têm a forma da web; aqui viram a forma do app, como o
// repositório faz ao ler do SQLite. As listas passam CRUAS, lixo incluído.
type ObraDaWeb = {
  id: string;
  name?: string;
  tipo?: string | null;
  status: string;
  chapter?: number;
  last_chapter?: number | null;
  created_at?: string;
  releituras?: unknown;
  finalizacoes?: unknown;
};

const paraApp = (o: ObraDaWeb | null): ObraComRitmo | null =>
  o && {
    id: o.id,
    name: o.name ?? "",
    tipo: o.tipo ?? null,
    status: o.status,
    chapter: o.chapter ?? 0,
    lastChapter: o.last_chapter ?? null,
    releituras: o.releituras,
    finalizacoes: o.finalizacoes,
    criadaEm: o.created_at ?? null,
  };

const numero = (v: number | string) => (v === "NaN" ? NaN : (v as number));

describe("o fuso é o do vetor", () => {
  it("o ano, o dia e a semana são do relógio local de quem gerou", () => {
    expect(process.env.TZ).toBe(vetores.fuso);
    expect(vetores.minimos).toEqual({
      notas: MINIMO_NOTAS,
      duracoes: MINIMO_DURACOES,
      anos: MINIMO_ANOS,
    });
  });
});

describe("como você dá nota", () => {
  it.each(vetores.notas.conjuntos.map((c) => [c.nome, c] as const))("%s", (_n, caso) => {
    const obras = caso.obras as { rating?: unknown }[];
    expect(notasDe(obras)).toEqual(caso.notas);
    expect(histogramaDeNotas(obras)).toEqual(caso.histograma);
    expect(mediaEDesvio(obras)).toEqual(caso.resumo);
    expect(fraseDeNotas(mediaEDesvio(obras))).toBe(caso.frase);
    expect(faltamParaDesvio(caso.resumo.n)).toBe(caso.faltam);
  });

  it("quantas faltam, com lixo", () => {
    for (const c of vetores.notas.faltas) expect(faltamParaDesvio(c.n)).toBe(c.faltam);
  });

  it("e quantas obras ficam sem gênero", () => {
    for (const c of vetores.notas.semGeneros) {
      expect(semGenero(c.obras as { tags?: string[] | null }[])).toBe(c.n);
    }
    expect(semGenero(null)).toBe(0);
  });
});

describe("quanto tempo uma leitura leva", () => {
  const obras = (vetores.tempo.obras as ObraDaWeb[]).map(paraApp) as ObraComRitmo[];
  const porId = Object.fromEntries(obras.map((o) => [o.id, o]));

  it.each(vetores.tempo.porObra.map((c) => [c.id, c] as const))("a obra %s", (id, caso) => {
    expect(duracoesDe(porId[id] as ObraComRitmo)).toEqual(caso.duracoes);
  });

  it.each(vetores.tempo.estantes.map((c) => [c.nome, c] as const))("a estante %s", (_n, caso) => {
    const lista = caso.nome === "nula" ? null : caso.ids.map((id) => porId[id] as ObraComRitmo);
    const r = duracaoDaEstante(lista);
    expect({
      ...r,
      maisRapida: r.maisRapida && {
        id: r.maisRapida.obra.id,
        n: r.maisRapida.n,
        dias: r.maisRapida.dias,
      },
      maisLenta: r.maisLenta && {
        id: r.maisLenta.obra.id,
        n: r.maisLenta.n,
        dias: r.maisLenta.dias,
      },
    }).toEqual(caso.resumo);
    expect(fraseDeTempo(r)).toBe(caso.frase);
    expect(maratonas(lista, {}, 10).map((m) => ({ ...m, obra: m.obra.id }))).toEqual(
      caso.maratonas
    );
    expect(maratonas(lista).map((m) => m.obra.id)).toEqual(caso.tres);
  });

  it("a mediana, o ritmo, as frases e quantas faltam", () => {
    for (const c of vetores.tempo.medianas) {
      expect(medianaDeDias(c.valores.map(numero))).toBe(c.mediana);
    }
    expect(medianaDeDias(null)).toBeNull();
    for (const c of vetores.tempo.ritmos) {
      expect(ritmoDe(numero(c.dias), c.capitulos)).toEqual(c.ritmo);
    }
    for (const c of vetores.tempo.frases) expect(fraseDeTempo(c.resumo)).toBe(c.frase);
    for (const c of vetores.tempo.faltas) expect(faltamParaMediana(c.n)).toBe(c.faltam);
  });

  it("as leituras da obra dão precisão ao começo da 1ª, por id", () => {
    // `d` foi restaurada: terminou antes do registro. Uma leitura do dia 20
    // de março diz que ela já estava sendo lida — o piso fica mais longo.
    const restaurada = porId.d as ObraComRitmo;
    const leituras = { d: [{ created_at: "2026-03-20T12:00:00Z" }] };
    const r = duracaoDaEstante([restaurada], leituras);
    expect(r.n).toBe(1);
    expect(r.pelaMetade).toBe(1);
    expect(r.mediana).toBe(12);
    expect(duracaoDaEstante([restaurada], {}).mediana).toBe(0);
  });
});

describe("o ano a ano", () => {
  const obras = (vetores.anos.obras as (ObraDaWeb | null)[]).map(paraApp);
  const porId = Object.fromEntries(obras.filter(Boolean).map((o) => [o!.id, o]));

  it("cada leitura terminada, no ano local (a virada conta no ano de quem leu)", () => {
    expect(leiturasTerminadas(obras).map((l) => ({ ...l, obra: l.obra.id }))).toEqual(
      vetores.anos.terminadas
    );
  });

  it.each(vetores.anos.tabelas.map((c) => [c.nome, c] as const))("%s", (_n, caso) => {
    const lista =
      caso.nome === "nula" ? null : caso.ids.map((id) => (id === null ? null : porId[id]!));
    const linhas = porAno(lista);
    expect(linhas).toEqual(caso.linhas);
    expect(melhorAno(lista)).toEqual(caso.melhor);
    expect(semDataDeFim(lista)).toBe(caso.sem);
    expect(fraseDoAno(linhas, semDataDeFim(lista))).toBe(caso.frase);
    expect(fraseDoAno(linhas)).toBe(caso.fraseSemRessalva);
  });

  it("as frases e o melhor ano", () => {
    for (const c of vetores.anos.frases) {
      expect(fraseDoAno(c.linhas, c.sem)).toBe(c.frase);
      expect(melhorDe(c.linhas)).toEqual(c.melhor);
    }
    expect(fraseDoAno(null)).toBeNull();
    expect(melhorDe(null)).toBeNull();
  });
});

describe("o mapa de calor", () => {
  it.each(vetores.mapas.map((c, i) => [i, c] as const))("%i", (_i, caso) => {
    expect(mapaDeCalor(caso.leituras as Leitura[] | null, caso.dias, caso.hoje)).toEqual(caso.mapa);
  });
});

describe("as oito semanas", () => {
  it.each(vetores.semanas.porAgora.map((c) => [c.agora, c] as const))(
    "agora = %s",
    (agora, caso) => {
      const r = porSemana(caso.leituras as Leitura[], new Date(agora));
      expect(r.inicios.map((t) => new Date(t).toISOString())).toEqual(caso.inicios);
      expect(r.valores).toEqual(caso.valores);
    }
  );

  it("a semana começa na segunda, à meia-noite local", () => {
    for (const c of vetores.semanas.inicios) {
      expect(inicioSemana(c.quando).toISOString()).toBe(c.inicio);
    }
  });

  it("leitura sem data não entra, e sem leitura é tudo zero", () => {
    const agora = new Date("2026-10-01T15:00:00-03:00");
    expect(porSemana([{ delta: 3, created_at: "lixo" }], agora).valores).toEqual(
      new Array(8).fill(0)
    );
    expect(porSemana(null, agora).valores).toEqual(new Array(8).fill(0));
  });
});
