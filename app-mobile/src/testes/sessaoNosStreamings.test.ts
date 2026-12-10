import { interpretar, type SessaoBruta } from "@/nucleo/assistindo";
import { type ObraParaCasar } from "@/nucleo/casarComEstante";
import { casarPorCatalogo, type EpisodioCatalogo } from "@/nucleo/casarPorCatalogo";
import { continuaUmaSessao } from "@/nucleo/sessaoDeEpisodios";
import { normalizar } from "@/nucleo/tipos";

// A regra da sessão nos quatro streamings, com o formato de metadata que
// cada um publica (o mesmo de src/testes/assistindo.test.ts, lido no
// aparelho) e os episódios reais do TMDB (dez/2026). Para cada caso: o que
// o app acha, e se marca sozinho — antes (só certeza do catálogo) e agora
// (ou continua uma sessão).

const T = (n: string) => `android.media.metadata.${n}`;
const PACOTES = {
  netflix: "com.netflix.mediaclient",
  max: "com.wbd.stream",
  disney: "com.disney.disneyplus",
  crunchyroll: "com.crunchyroll.crunchyroid",
} as const;
const HORA = 3_600_000;
const AGORA = 100 * HORA;

function tocou(streaming: keyof typeof PACOTES, metadata: SessaoBruta["metadata"]) {
  const a = interpretar({
    pacote: PACOTES[streaming],
    estado: 3,
    posicaoMs: 0,
    atualizadoEm: 1000,
    velocidade: 1,
    agora: 1000,
    metadata,
  });
  if (!a) throw new Error("não interpretou");
  return a;
}

function obra(id: string, name: string, extra: Partial<ObraParaCasar>): ObraParaCasar {
  return {
    id,
    name,
    tipo: "serie",
    status: "lendo",
    chapter: 0,
    lastChapter: null,
    temporada: null,
    volumes: [],
    tmdbId: null,
    aliases: [],
    ...extra,
  };
}

function eps(
  tmdbId: string,
  temporada: number,
  lista: [number, string, number][]
): EpisodioCatalogo[] {
  return lista.map(([episodio, nomePt, duracaoMin]) => ({
    tmdbId,
    temporada,
    episodio,
    nomePt,
    nomePtNorm: normalizar(nomePt),
    nomeEn: null,
    nomeEnNorm: null,
    duracaoMin,
  }));
}

const mentalista = obra("mentalista", "O Mentalista", {
  chapter: 12,
  lastChapter: 151,
  tmdbId: "5920",
});
const moonKnight = obra("mk", "Cavaleiro da Lua", { chapter: 2, lastChapter: 6, tmdbId: "92749" });
const gloria = obra("gloria", "A Glória Eterna", { chapter: 1, lastChapter: 8, tmdbId: "334030" });
const overgeared = obra("overgeared", "Overgeared", {
  tipo: "anime",
  chapter: 10,
  lastChapter: 12,
  tmdbId: "324502",
});
const estante = [mentalista, moonKnight, gloria, overgeared];
const catalogo = [
  ...eps("5920", 1, [
    [12, "Rum Vermelho", 42],
    [13, "Pinte de Vermelho", 43],
    [14, "Carmesim Casanova", 44],
  ]),
  ...eps("92749", 1, [
    [2, "Invoque o Traje", 53],
    [3, "O Tipo Amigável", 53],
  ]),
  ...eps("334030", 1, [
    [1, "Velhos Conhecidos", 31],
    [2, "Hora de Sofrer", 21],
  ]),
  ...eps("324502", 1, [
    [10, "Metal Perfeito", 24],
    [11, "Episódio 11", 24],
  ]),
];

// O anterior da mesma obra, contado do mesmo streaming uma hora antes.
function anterior(streaming: string, obraId: string, temporada: number | null, episodio: number) {
  return {
    streaming,
    temporada,
    episodio,
    contadoEm: AGORA - HORA,
    status: "marcado",
    obraIdMarcada: obraId,
  };
}

function marcaSozinho(a: ReturnType<typeof tocou>, contados: ReturnType<typeof anterior>[]) {
  const c = casarPorCatalogo(a, estante, catalogo);
  if (c.situacao !== "casou") return { casou: null, antes: false, agora: false };
  const antes = c.certeza !== "catalogo-provavel";
  const sessao = continuaUmaSessao({ ...a, contadoEm: AGORA }, c.obra.id, c.avanco, contados);
  return { casou: c.obra.id, avanco: c.avanco, antes, agora: antes || sessao };
}

describe("Netflix: título com tradução própria, temporada e episódio", () => {
  // "13. O quadro" na Netflix, "Pinte de Vermelho" no TMDB (print, dez/2026).
  const e13 = tocou("netflix", {
    [T("DISPLAY_SUBTITLE")]: "T1:E13 - O quadro",
    [T("TITLE")]: "O quadro",
    [T("DURATION")]: 42 * 60_000 + 30_000,
  });

  it("com o E12 contado da Netflix, marca o E13 sozinho (antes pedia o toque)", () => {
    expect(marcaSozinho(e13, [anterior("netflix", "mentalista", 1, 12)])).toMatchObject({
      casou: "mentalista",
      avanco: { tipo: "episodio", de: 12, para: 13 },
      antes: false,
      agora: true,
    });
  });

  it("sem o E12 contado (primeiro da sessão), continua pedindo o toque", () => {
    expect(marcaSozinho(e13, [])).toMatchObject({ casou: "mentalista", agora: false });
  });

  it("com o E12 contado de OUTRO streaming, também pede", () => {
    expect(marcaSozinho(e13, [anterior("max", "mentalista", 1, 12)])).toMatchObject({
      agora: false,
    });
  });

  it("um episódio pulado (E14 com o E12 contado) pede", () => {
    const e14 = tocou("netflix", {
      [T("DISPLAY_SUBTITLE")]: "T1:E14 - Casanova escarlate",
      [T("DURATION")]: 43 * 60_000,
    });
    expect(marcaSozinho(e14, [anterior("netflix", "mentalista", 1, 12)]).agora).toBe(false);
  });
});

describe("Netflix: o limite que fica", () => {
  // A Netflix não publica a série. Outra série FORA da estante, no mesmo
  // T1:E13 e com duração parecida, logo depois do E12 do Mentalista, é
  // lida como o Mentalista — antes pedia o toque, agora marca (com o
  // Desfazer no aviso). A janela curta (12 h) e o número exato estreitam
  // o caso; uma série que esteja na estante, ou no índice global, é achada
  // pelo título antes.
  const outra = tocou("netflix", {
    [T("DISPLAY_SUBTITLE")]: "T1:E13 - Um episódio de outra série",
    [T("DURATION")]: 43 * 60_000,
  });

  it("dentro da janela, marca o Mentalista", () => {
    expect(marcaSozinho(outra, [anterior("netflix", "mentalista", 1, 12)]).agora).toBe(true);
  });

  it("no dia seguinte (fora das 12 h), pede o toque", () => {
    const ontem = { ...anterior("netflix", "mentalista", 1, 12), contadoEm: AGORA - 13 * HORA };
    expect(marcaSozinho(outra, [ontem]).agora).toBe(false);
  });

  it("com duração muito diferente (um episódio de 25 min), não acha o Mentalista", () => {
    const curta = tocou("netflix", {
      [T("DISPLAY_SUBTITLE")]: "T1:E13 - Uma comédia",
      [T("DURATION")]: 25 * 60_000,
    });
    expect(marcaSozinho(curta, [anterior("netflix", "mentalista", 1, 12)]).agora).toBe(false);
  });
});

describe("Disney+: série, temporada e episódio — já marcava sozinho", () => {
  it("o título diferente não importa: o nome da série e o número bastam", () => {
    const e3 = tocou("disney", {
      [T("DISPLAY_SUBTITLE")]: "T1:E3 Um título que o TMDB não tem",
      [T("DURATION")]: 3185000,
      [T("TITLE")]: "Cavaleiro da Lua",
    });
    expect(marcaSozinho(e3, [])).toMatchObject({
      casou: "mk",
      avanco: { tipo: "episodio", de: 2, para: 3 },
      antes: true,
      agora: true,
    });
  });
});

describe("HBO Max: a série e o título, sem número", () => {
  it("título que bate no catálogo: já marcava sozinho", () => {
    const e2 = tocou("max", {
      [T("DISPLAY_SUBTITLE")]: "A Glória Eterna",
      [T("DISPLAY_TITLE")]: "Hora de Sofrer",
      [T("TITLE")]: "Hora de Sofrer",
      [T("DURATION")]: 21 * 60_000,
    });
    expect(marcaSozinho(e2, [])).toMatchObject({ casou: "gloria", antes: true, agora: true });
  });

  it("sem número publicado, a sessão não muda nada", () => {
    const e2 = tocou("max", {
      [T("DISPLAY_SUBTITLE")]: "A Glória Eterna",
      [T("TITLE")]: "Um título que não bate",
      [T("DURATION")]: 21 * 60_000,
    });
    const r = marcaSozinho(e2, [anterior("max", "gloria", null, 1)]);
    expect(r.agora).toBe(r.antes);
  });
});

describe("Crunchyroll: o título, ou só o número quando ainda não traduziu", () => {
  it("só o número, com o ep. 10 contado da Crunchyroll: marca o 11 sozinho", () => {
    const e11 = tocou("crunchyroll", {
      [T("TITLE")]: "Episódio 11",
      [T("DISPLAY_TITLE")]: "Episódio 11",
      [T("MEDIA_ID")]: "GE00999999PTBR",
      [T("DURATION")]: 23 * 60_000 + 40_000,
    });
    expect(marcaSozinho(e11, [anterior("crunchyroll", "overgeared", null, 10)])).toMatchObject({
      casou: "overgeared",
      antes: false,
      agora: true,
    });
    expect(marcaSozinho(e11, []).agora).toBe(false);
  });

  it("o palpite pelo título provisório (sem número) continua pedindo o toque", () => {
    const e11 = tocou("crunchyroll", {
      [T("TITLE")]: "O Papa Amaldiçoado",
      [T("MEDIA_ID")]: "GE00999999PTBR",
      [T("DURATION")]: 23 * 60_000 + 40_000,
    });
    expect(marcaSozinho(e11, [anterior("crunchyroll", "overgeared", null, 10)])).toMatchObject({
      casou: "overgeared",
      antes: false,
      agora: false,
    });
  });
});

describe("Netflix: a notificação do player com uma série que não é série", () => {
  // Medido no aparelho (dez/2026), O Mentalista com o E9 a E13 já marcados
  // da Netflix: o E14 apareceu como da série "T1" e o E15 como da série
  // "Casanova escarlate" (o título do E14, que a notificação ainda trazia),
  // e os dois ficaram "Não está na sua estante".
  const N = (nome: string) => `estanty.${nome}`;
  const noE13 = { ...mentalista, chapter: 13 };
  const noE14 = { ...mentalista, chapter: 14 };
  const comE15 = [...catalogo, ...eps("5920", 1, [[15, "Febre Escarlate", 43]])];

  // As chaves exatas de "Ver o que o app publicou" no aparelho.
  const e14 = tocou("netflix", {
    [T("DISPLAY_SUBTITLE")]: "T1:E14 - Casanova escarlate",
    [T("DURATION")]: 2628000,
    [T("DISPLAY_TITLE")]: "Casanova escarlate",
    [T("TITLE")]: "Casanova escarlate",
    [N("NOTIFICACAO_TITULO")]: "Casanova escarlate",
    [N("NOTIFICACAO_TEXTO")]: "T1:E14 - Casanova escarlate",
  });
  const metadataDoE15 = {
    [T("DISPLAY_SUBTITLE")]: "T1:E15 - Veneno",
    [T("DURATION")]: 2613000,
    [T("DISPLAY_TITLE")]: "Veneno",
    [T("TITLE")]: "Veneno",
    [N("NOTIFICACAO_TITULO")]: "Casanova escarlate",
    [N("NOTIFICACAO_TEXTO")]: "T1:E14 - Casanova escarlate",
  };
  const e15 = tocou("netflix", metadataDoE15);

  it('"T1:E14 Título" não faz do "T1" a série', () => {
    expect(e14).toMatchObject({ serie: null, temporada: 1, episodio: 14 });
  });

  it("a temporada sozinha nunca é série", () => {
    const so = tocou("netflix", {
      [T("DISPLAY_SUBTITLE")]: "T1:E14 - Casanova escarlate",
      [T("DURATION")]: 43 * 60_000,
      [N("NOTIFICACAO_SUBTEXTO")]: "T1",
    });
    expect(so.serie).toBeNull();
  });

  it("o E14 cai no Mentalista e, com o E13 contado da Netflix, marca sozinho", () => {
    const c = casarPorCatalogo(e14, [noE13], comE15);
    expect(c).toMatchObject({
      situacao: "casou",
      obra: { id: "mentalista" },
      avanco: { tipo: "episodio", de: 13, para: 14 },
    });
    if (c.situacao !== "casou") return;
    expect(
      continuaUmaSessao({ ...e14, contadoEm: AGORA }, c.obra.id, c.avanco, [
        anterior("netflix", "mentalista", 1, 13),
      ])
    ).toBe(true);
  });

  it("no E15, a notificação ainda no E14 não muda o episódio nem vira série", () => {
    expect(e15).toMatchObject({
      serie: null,
      temporada: 1,
      episodio: 15,
      tituloDoEpisodio: "Veneno",
    });
    // Mesmo com as chaves da notificação chegando antes das do player.
    const invertida = tocou("netflix", Object.fromEntries(Object.entries(metadataDoE15).reverse()));
    expect(invertida).toMatchObject({ serie: null, temporada: 1, episodio: 15 });
  });

  it("o E15 cai no Mentalista", () => {
    const c = casarPorCatalogo(e15, [noE14], comE15);
    expect(c).toMatchObject({
      situacao: "casou",
      obra: { id: "mentalista" },
      avanco: { tipo: "episodio", de: 14, para: 15 },
    });
  });

  it("com uma série que não bate em nada (fonte que não se sabe velha), o T:E ainda acha", () => {
    const comSerieErrada = { ...e15, serie: "Casanova escarlate" };
    expect(casarPorCatalogo(comSerieErrada, [noE14], comE15)).toMatchObject({
      situacao: "casou",
      obra: { id: "mentalista" },
      avanco: { tipo: "episodio", de: 14, para: 15 },
    });
  });

  it("uma série de verdade que não está na estante continua fora dela", () => {
    const outra = tocou("disney", {
      [T("DISPLAY_SUBTITLE")]: "T2:E5 Um título qualquer",
      [T("TITLE")]: "Uma Série Fora da Estante",
      [T("DURATION")]: 50 * 60_000,
    });
    expect(casarPorCatalogo(outra, [noE13], comE15).situacao).toBe("fora-da-estante");
  });
});
