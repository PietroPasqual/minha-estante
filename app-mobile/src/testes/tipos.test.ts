import {
  ABAS,
  NOMES_DE_TIPO,
  ORDEM_DOS_STATUS,
  STATUS,
  TIPOS,
  fmtChap,
  somaPorUnidade,
  tipoDe,
  type NomeDeTipo,
} from "@/nucleo/tipos";
import { ORDEM_DOS_STATUS as ORDEM_DO_DESIGN, status as statusDoDesign } from "@/design/tokens";
import vetores from "@/nucleo/vetores/tipos.json";

type VetorDeTipo = { id: string; [chave: string]: unknown };

const tiposDaWeb = vetores.tipos as VetorDeTipo[];

// ---------- os vetores vieram do helpers.js da web ----------
// Mesmo mecanismo da fila (ver docs/decisoes/0007): gerados importando as
// tabelas, e não transcritos. Uma unidade trocada de um lado fica vermelha
// no outro — e "unidade errada" é o defeito que a pessoa vê primeiro, num
// filme dizendo "128 cap." em vez de "128 min".
describe("os seis tipos batem com a web", () => {
  it("são os mesmos seis, na mesma ordem", () => {
    expect(NOMES_DE_TIPO).toEqual(tiposDaWeb.map((t) => t.id));
  });

  it.each(tiposDaWeb.map((t) => [t.id, t] as const))("o tipo %s é idêntico", (id, daWeb) => {
    const meu = TIPOS[id as NomeDeTipo] as Record<string, unknown>;
    for (const [chave, valor] of Object.entries(daWeb)) {
      if (chave === "id") continue;
      expect(meu[chave]).toEqual(valor);
    }
  });

  it("cada tipo tem a unidade que o card desenha", () => {
    const unidades = Object.fromEntries(NOMES_DE_TIPO.map((n) => [n, TIPOS[n].unidade]));
    expect(unidades).toEqual({
      manga: "cap.",
      serie: "ep.",
      dorama: "ep.",
      anime: "ep.",
      filme: "min",
      livro: "pág.",
    });
  });

  it("filme conta minuto e livro conta página, e os dois na coluna chapter", () => {
    expect(TIPOS.filme.minutos).toBe(true);
    expect(TIPOS.livro.paginas).toBe(true);
  });
});

describe("os status batem com a web", () => {
  it("são os mesmos, na mesma ordem", () => {
    expect(ORDEM_DOS_STATUS).toEqual(vetores.status.map((s) => s.id));
  });

  it.each(vetores.status)("o rótulo de $id é o mesmo", (s) => {
    expect(STATUS[s.id as keyof typeof STATUS].label).toBe(s.label);
  });

  it("em_pausa vem antes de finalizado — é onde ela cai na história de uma obra", () => {
    expect(ORDEM_DOS_STATUS.indexOf("em_pausa")).toBeLessThan(
      ORDEM_DOS_STATUS.indexOf("finalizado")
    );
  });

  it("dropado fica entre em_pausa e finalizado — a ordem que o dono pediu na web", () => {
    expect(ORDEM_DOS_STATUS.indexOf("em_pausa")).toBeLessThan(ORDEM_DOS_STATUS.indexOf("dropado"));
    expect(ORDEM_DOS_STATUS.indexOf("dropado")).toBeLessThan(
      ORDEM_DOS_STATUS.indexOf("finalizado")
    );
  });
});

// ---------- a segunda lista de status, a do design ----------
// O card da Estante e o chip do detalhe tiram cor E rótulo de
// `tokens.status`, e não do `STATUS` acima — que é o único que os vetores
// conferiam. Quando a web trocou "Começar" por "Fila" e ganhou o Dropado, o
// `STATUS` teria ficado vermelho e o `tokens.status` teria continuado verde,
// com a tela mostrando o rótulo velho e quebrando no status novo
// (`tokensDeStatus[obra.status].cor` de `undefined`). Aqui as duas listas
// passam a ser uma só aos olhos do teste.
describe("os status do design são os mesmos da web", () => {
  it("mesmos status, na mesma ordem, nas duas listas do design", () => {
    expect(Object.keys(statusDoDesign)).toEqual(vetores.status.map((s) => s.id));
    expect([...ORDEM_DO_DESIGN]).toEqual(vetores.status.map((s) => s.id));
  });

  it.each(vetores.status)("o rótulo que o card desenha para $id é o da web", (s) => {
    expect(statusDoDesign[s.id as keyof typeof statusDoDesign].rotulo).toBe(s.label);
  });
});

describe("as abas batem com a web", () => {
  it("mesma quantidade, mesmos ids e rótulos", () => {
    expect(ABAS.map((a) => ({ id: a.id, label: a.label }))).toEqual(vetores.abas);
  });
});

describe("tipoDe", () => {
  it("tipo desconhecido cai onde a web faz cair", () => {
    expect(tipoDe({ tipo: "nao-existe" }).label).toBe(vetores.tipoDesconhecidoCaiEm);
  });

  it("obra sem tipo, nula ou indefinida também cai no padrão", () => {
    expect(tipoDe({}).label).toBe(vetores.tipoDesconhecidoCaiEm);
    expect(tipoDe(null).label).toBe(vetores.tipoDesconhecidoCaiEm);
    expect(tipoDe(undefined).label).toBe(vetores.tipoDesconhecidoCaiEm);
  });

  it("um tipo conhecido devolve ele mesmo", () => {
    expect(tipoDe({ tipo: "filme" }).unidade).toBe("min");
  });
});

describe("fmtChap", () => {
  it.each(vetores.formatacao.map((c) => [String(c.entrada), c] as const))(
    "formata %s como a web",
    (_rotulo, caso) => {
      const entrada = caso.entrada === "NaN" ? NaN : (caso.entrada as number | null);
      expect(fmtChap(entrada)).toBe(caso.saida);
    }
  );
});

describe("somaPorUnidade", () => {
  it.each(vetores.soma.map((c) => [c.nome, c] as const))("soma %s como a web", (_nome, caso) => {
    expect(somaPorUnidade(caso.obras)).toEqual(caso.saida);
  });

  it("nunca soma capítulo com minuto no mesmo número", () => {
    const r = somaPorUnidade([
      { tipo: "manga", chapter: 10 },
      { tipo: "filme", chapter: 128 },
    ]);
    expect(r).toHaveLength(2);
    expect(r.map((x) => x.unidade)).toEqual(["cap.", "min"]);
  });

  it("a ordem vem de TIPOS, e não da estante", () => {
    const a = somaPorUnidade([
      { tipo: "filme", chapter: 1 },
      { tipo: "manga", chapter: 1 },
    ]);
    const b = somaPorUnidade([
      { tipo: "manga", chapter: 1 },
      { tipo: "filme", chapter: 1 },
    ]);
    expect(a).toEqual(b);
  });

  it("lista nula não estoura", () => {
    expect(somaPorUnidade(null)).toEqual([]);
    expect(somaPorUnidade(undefined)).toEqual([]);
  });
});
