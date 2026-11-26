import {
  diarioPorMes,
  eventosDoDiario,
  fraseDoEvento,
  nomeDoMes,
  resumoDoMes,
  tituloDoDiario,
} from "@/nucleo/diario";
import { obraEmLeitura, posicaoEmTexto, type LeituraDaObra } from "@/nucleo/lendoAgora";
import { maisRelidas, totaisDeReleitura } from "@/nucleo/releitura";
import { TIPOS_ANIME, TIPOS_MANGA, agruparStats, type NumerosDoGrupo } from "@/nucleo/statsPerfil";
import vetores from "@/nucleo/vetores/vitrine.json";

// ---------- a vitrine do Perfil contra a web (ADR 0007 e 0060) ----------
// As obras do vetor têm a forma da web; aqui viram a forma do app, como o
// repositório faz ao ler do SQLite. As listas de datas passam CRUAS, lixo
// incluído: o porte trata sujeira como a web trata.
type ObraDaWeb = (typeof vetores.obras)[number] & {
  first_chapter?: number | null;
  temporada?: number | null;
};

const paraApp = (o: ObraDaWeb) => ({
  id: o.id,
  name: o.name,
  tipo: o.tipo,
  status: o.status,
  chapter: o.chapter,
  lastChapter: o.last_chapter,
  primeiroCapitulo: o.first_chapter ?? null,
  releituras: o.releituras as unknown,
  finalizacoes: o.finalizacoes as unknown,
  criadaEm: o.created_at,
  tags: o.tags,
  favorite: o.favorite,
  rating: o.rating,
  temporada: o.temporada ?? null,
  atualizadaEm: Date.parse(o.updated_at) || 0,
});
type ObraDoApp = ReturnType<typeof paraApp>;

const OBRAS: ObraDoApp[] = (vetores.obras as ObraDaWeb[]).map(paraApp);
const leiturasDoApp = (
  ls: readonly { obra_id: string; created_at: string | null }[]
): LeituraDaObra[] => ls.map((l) => ({ obraId: l.obra_id, createdAt: l.created_at }));

const numeros = (d: NumerosDoGrupo<ObraDoApp>) => ({
  ...d,
  campeas: d.campeas.map((c) => ({ id: c.obra.id, vezes: c.vezes })),
});

it("o fuso é o do vetor", () => {
  expect(process.env.TZ).toBe(vetores.fuso);
});

describe("os números de cada grupo", () => {
  it("anime, séries & filmes", () => {
    expect(numeros(agruparStats(OBRAS, TIPOS_ANIME))).toEqual(vetores.grupos.anime);
  });
  it("mangá & livros (o sem tipo conta como mangá)", () => {
    expect(numeros(agruparStats(OBRAS, TIPOS_MANGA))).toEqual(vetores.grupos.manga);
  });
  it("todos os tipos", () => {
    expect(numeros(agruparStats(OBRAS, [...TIPOS_ANIME, ...TIPOS_MANGA]))).toEqual(
      vetores.grupos.todos
    );
  });
  it("estante vazia", () => {
    expect(numeros(agruparStats([], TIPOS_ANIME))).toEqual(vetores.grupos.vazio);
  });
});

describe("as releituras de um grupo", () => {
  it("os totais e as mais relidas", () => {
    expect(totaisDeReleitura(OBRAS)).toEqual(vetores.releituras.totais);
    expect(maisRelidas(OBRAS, 2).map((c) => ({ id: c.obra.id, vezes: c.vezes }))).toEqual(
      vetores.releituras.mais
    );
    expect(totaisDeReleitura(null)).toEqual(vetores.releituras.vazio);
  });
});

describe("lendo agora", () => {
  it.each(vetores.lendo_agora.map((c) => [c.caso, c] as const))("%s", (_caso, c) => {
    expect(obraEmLeitura(OBRAS, leiturasDoApp(c.leituras), c.escolhida)?.id ?? null).toBe(c.saida);
  });

  it("sem obra em Lendo nem leitura: nada", () => {
    expect(
      obraEmLeitura(
        OBRAS.filter((o) => o.status !== "lendo"),
        [],
        null
      )?.id ?? null
    ).toBe(vetores.sem_lendo);
  });

  it.each(Object.entries(vetores.posicoes))("onde parou: %s", (id, texto) => {
    expect(posicaoEmTexto(OBRAS.find((o) => o.id === id) as ObraDoApp)).toBe(texto);
  });
});

describe("o diário", () => {
  const evento = (ev: ReturnType<typeof eventosDoDiario<ObraDoApp>>[number]) => ({
    tipo: ev.tipo,
    obra: ev.obra.id,
    n: ev.n,
    quando: ev.quando,
    t: ev.t,
    exato: ev.exato,
    frase: fraseDoEvento(ev),
  });

  it("os eventos, na ordem da web", () => {
    expect(eventosDoDiario(OBRAS).map(evento)).toEqual(vetores.eventos);
  });

  it("por mês, no relógio local, com o resumo de cada um", () => {
    expect(
      diarioPorMes(OBRAS).map((m) => ({
        mes: m.mes,
        label: m.label,
        eventos: m.eventos.map(evento),
        resumo: resumoDoMes(m.eventos),
      }))
    ).toEqual(vetores.meses);
    expect(diarioPorMes(OBRAS, 2).map((m) => m.mes)).toEqual(vetores.meses_limite_2);
  });

  it("o título diz ler, ver ou os dois", () => {
    const doTipo = (tipos: readonly string[]) =>
      OBRAS.filter((o) => tipos.includes(o.tipo || "manga"));
    expect(tituloDoDiario(eventosDoDiario(OBRAS))).toBe(vetores.titulos.todos);
    expect(tituloDoDiario(eventosDoDiario(doTipo(TIPOS_MANGA)))).toBe(vetores.titulos.so_ler);
    expect(tituloDoDiario(eventosDoDiario(doTipo(TIPOS_ANIME)))).toBe(vetores.titulos.so_ver);
    expect(tituloDoDiario([])).toBe(vetores.titulos.vazio);
  });

  it.each(vetores.nomes_de_mes.map((c) => [c.chave, c.nome] as const))(
    "o mês %s",
    (chave, nome) => {
      expect(nomeDoMes(chave)).toBe(nome);
    }
  );
});
