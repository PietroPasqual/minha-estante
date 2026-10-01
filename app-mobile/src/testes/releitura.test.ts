import {
  avisoDeStatusTravado,
  avisoDeTeto,
  capTravado,
  carimbarFim,
  chegouAoFim,
  completarProgresso,
  datasDeFim,
  datasDeReleitura,
  inicioDaPrimeira,
  leituraAtual,
  limitarAoTotal,
  linhasDeLeitura,
  ordinal,
  reler,
  seloDeReleitura,
  semCarimbo,
  statusTravado,
  vezesRelida,
  type CamposDeFim,
  type LeituraComData,
  type ObraDeLeitura,
} from "@/nucleo/releitura";
import vetores from "@/nucleo/vetores/releitura.json";

// ---------- o porte contra a web (ADR 0007 e 0028) ----------
// As obras do vetor têm a forma da web; aqui viram a forma do app, como o
// repositório faz ao ler do SQLite. As listas passam CRUAS, lixo incluído:
// o porte tem de tratar ausência e sujeira como a web trata.
type ObraDaWeb = {
  name: string;
  tipo: string | null;
  status: string;
  chapter: number;
  last_chapter: number | null;
  first_chapter?: number | null;
  releituras?: unknown;
  finalizacoes?: unknown;
  created_at?: string;
};

const paraApp = (o: ObraDaWeb): ObraDeLeitura => ({
  name: o.name,
  tipo: o.tipo,
  status: o.status,
  chapter: o.chapter,
  lastChapter: o.last_chapter,
  primeiroCapitulo: o.first_chapter ?? null,
  releituras: o.releituras,
  finalizacoes: o.finalizacoes,
  criadaEm: o.created_at ?? null,
});

const OBRAS = Object.fromEntries(
  Object.entries(vetores.obras as Record<string, ObraDaWeb>).map(([k, o]) => [k, paraApp(o)])
) as Record<string, ObraDeLeitura>;
const obra = (chave: string) => OBRAS[chave] as ObraDeLeitura;
const QUANDO = vetores.quando;

describe("cada obra do vetor responde o que a web respondeu", () => {
  it.each(Object.entries(vetores.por_obra))("%s", (chave, esperado) => {
    const o = obra(chave);
    expect(datasDeReleitura(o)).toEqual(esperado.datasDeReleitura);
    expect(vezesRelida(o)).toBe(esperado.vezesRelida);
    expect(datasDeFim(o)).toEqual(esperado.datasDeFim);
    expect(leituraAtual(o)).toBe(esperado.leituraAtual);
    expect(seloDeReleitura(o)).toBe(esperado.seloDeReleitura);
    expect(capTravado(o)).toBe(esperado.capTravado);
    expect(statusTravado(o)).toBe(esperado.statusTravado);
    expect(avisoDeStatusTravado(o)).toBe(esperado.avisoDeStatusTravado);
    expect(o.lastChapter ? avisoDeTeto(o) : null).toBe(esperado.avisoDeTeto);
    expect(reler(o, QUANDO)).toEqual(esperado.reler);
    expect(semCarimbo(o, "lendo")).toEqual(esperado.semCarimbo);
  });
});

describe("as funções de caso", () => {
  it("ordinal", () => {
    for (const { n, saida } of vetores.ordinais) expect(ordinal(n)).toBe(saida);
  });

  it.each(vetores.fins.map((c) => [`${c.obra} → ${c.novo}`, c] as const))(
    "chegouAoFim %s",
    (_nome, c) => {
      expect(chegouAoFim(obra(c.obra), c.novo)).toBe(c.saida);
    }
  );

  it.each(vetores.tetos.map((c) => [`${c.obra} → ${c.valor}`, c] as const))(
    "limitarAoTotal %s",
    (_nome, c) => {
      expect(limitarAoTotal(obra(c.obra), c.valor)).toBe(c.saida);
    }
  );

  it.each(vetores.carimbos.map((c, i) => [`${i} ${c.obra}`, c] as const))(
    "carimbarFim %s",
    (_nome, c) => {
      expect(carimbarFim(obra(c.obra), c.campos as CamposDeFim | null, QUANDO)).toEqual(c.saida);
    }
  );

  it.each(vetores.completos.map((c, i) => [`${i} ${c.obra}`, c] as const))(
    "completarProgresso %s",
    (_nome, c) => {
      expect(completarProgresso(obra(c.obra), c.campos as CamposDeFim)).toEqual(c.saida);
    }
  );

  // O caminho inteiro do `mudarStatus` da web, que o repositório repete.
  it.each(vetores.mudancas_de_status.map((c) => [`${c.obra} → ${c.status}`, c] as const))(
    "mudar o status %s",
    (_nome, c) => {
      expect(statusTravado(obra(c.obra))).toBe(c.travado);
      expect(
        completarProgresso(obra(c.obra), carimbarFim(obra(c.obra), { status: c.status }, QUANDO))
      ).toEqual(c.saida);
    }
  );

  it.each(vetores.inicios.map((c, i) => [`${i} ${c.obra}`, c] as const))(
    "inicioDaPrimeira %s",
    (_nome, c) => {
      expect(inicioDaPrimeira(obra(c.obra), c.leituras as LeituraComData[])).toEqual(c.saida);
    }
  );

  it.each(vetores.linhas.map((c, i) => [`${i} ${c.obra}`, c] as const))(
    "linhasDeLeitura %s",
    (_nome, c) => {
      expect(linhasDeLeitura(obra(c.obra), c.leituras as LeituraComData[])).toEqual(c.saida);
    }
  );
});

describe("o vetor prova alguma coisa", () => {
  it("tem travas dos dois tipos, fins dos dois lados e um teto que segura", () => {
    const porObra = Object.values(vetores.por_obra);
    expect(porObra.some((o) => o.capTravado && !o.statusTravado)).toBe(true);
    expect(porObra.some((o) => o.statusTravado)).toBe(true);
    expect(vetores.fins.some((f) => f.saida) && vetores.fins.some((f) => !f.saida)).toBe(true);
    expect(vetores.tetos.some((t) => t.saida !== t.valor)).toBe(true);
  });
});
