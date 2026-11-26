import vetores from "@/nucleo/vetores/fila.json";
import {
  CLASSES,
  ESPERA_BASE_MS,
  ESPERA_TETO_MS,
  PERMANENTES,
  TENTATIVAS_MAX,
  classeDoErro,
  consolidar,
  decidirDespacho,
  ehDuplicata,
  ehTemporario,
  marcarFalha,
  proximaEspera,
  type Classe,
  type ErroBruto,
  type Operacao,
} from "@/nucleo/fila-regras";

type VetorDeClasse = { nome: string; erro: ErroBruto; classe: string; duplicata: boolean };
type VetorDeBackoff = { tentativas: number; esperaMs: number; quarentenaPorTeto: boolean };

const classes = vetores.classes as VetorDeClasse[];
const backoff = vetores.backoff as VetorDeBackoff[];

describe("os vetores vieram da web, e o porte tem de bater com eles", () => {
  it("as constantes são as mesmas", () => {
    expect(TENTATIVAS_MAX).toBe(vetores.constantes.TENTATIVAS_MAX);
    expect(ESPERA_BASE_MS).toBe(vetores.constantes.ESPERA_BASE_MS);
    expect(ESPERA_TETO_MS).toBe(vetores.constantes.ESPERA_TETO_MS);
  });

  it("a lista de erros permanentes é a mesma", () => {
    expect([...PERMANENTES].sort()).toEqual([...vetores.permanentes].sort());
  });

  it.each(classes.map((c) => [c.nome, c] as const))("classifica %s como a web", (_nome, caso) => {
    expect(classeDoErro(caso.erro)).toBe(caso.classe);
  });

  it.each(classes.map((c) => [c.nome, c] as const))("reconhece duplicata em %s", (_nome, caso) => {
    expect(ehDuplicata(caso.erro)).toBe(caso.duplicata);
  });

  it.each(backoff.map((b) => [b.tentativas, b] as const))(
    "espera da tentativa %s bate com a web",
    (_t, caso) => {
      expect(proximaEspera(caso.tentativas)).toBe(caso.esperaMs);
    }
  );

  it("o vetor cobre todas as classes que o porte conhece", () => {
    const vistas = new Set(classes.map((c) => c.classe));
    const semVetor = CLASSES.filter((classe) => !vistas.has(classe));
    expect(semVetor).toEqual([]);
  });
});

describe("marcarFalha", () => {
  it("erro de rede volta para a fila com hora marcada", () => {
    const f = marcarFalha(0, { message: "Failed to fetch" }, 1000);
    expect(f.classe).toBe<Classe>("rede");
    expect(f.quarentena).toBe(false);
    expect(f.proximaTentativa).toBe(1000 + ESPERA_BASE_MS);
  });

  it("RLS vai direto para a quarentena, na primeira tentativa", () => {
    const f = marcarFalha(0, { code: "42501" }, 1000);
    expect(f.quarentena).toBe(true);
    expect(f.proximaTentativa).toBe(null);
  });

  it.each(PERMANENTES)("%s nunca espera para tentar de novo", (classe) => {
    const codigos: Record<string, string> = { rls: "42501", fk: "23503", validacao: "23514" };
    const f = marcarFalha(0, { code: codigos[classe] }, 1);
    expect(f.classe).toBe(classe);
    expect(f.quarentena).toBe(true);
  });

  it("coluna ausente NÃO é permanente — quem não rodou o SQL ainda vai rodar", () => {
    const f = marcarFalha(0, { code: "42703" }, 1000);
    expect(f.classe).toBe<Classe>("ausente");
    expect(f.quarentena).toBe(false);
  });

  it("o teto de tentativas manda para a quarentena", () => {
    expect(marcarFalha(TENTATIVAS_MAX - 2, { message: "Load failed" }, 1).quarentena).toBe(false);
    expect(marcarFalha(TENTATIVAS_MAX - 1, { message: "Load failed" }, 1).quarentena).toBe(true);
  });

  it("a espera não passa do teto, mesmo em tentativa alta", () => {
    expect(proximaEspera(20)).toBe(ESPERA_TETO_MS);
  });

  it("a mensagem é cortada — o erro do Supabase carrega details e hint", () => {
    const f = marcarFalha(0, { message: "x".repeat(1000) }, 1);
    expect(f.ultimoErro).toHaveLength(300);
  });

  it("guarda a mensagem, e não o objeto inteiro", () => {
    const f = marcarFalha(0, { code: "23503", message: "viola FK" }, 1);
    expect(f.ultimoErro).toBe("viola FK");
  });
});

const op = (n: number, campos: Partial<Operacao>): Operacao => ({
  n,
  tipo: "update",
  id: null,
  tmp: null,
  obraId: null,
  campos: {},
  noAr: false,
  ...campos,
});

describe("consolidar", () => {
  it("update sobre insert parado entra DENTRO do insert", () => {
    const fila = [op(1, { tipo: "insert", tmp: "tmp_a" })];
    const r = consolidar(fila, {
      tipo: "update",
      id: "tmp_a",
      tmp: null,
      obraId: null,
      campos: { chapter: 5 },
    });
    expect(r).toEqual({ acao: "fundir", alvo: 1, campos: { chapter: 5 }, dentroDoInsert: true });
  });

  it("update sobre insert NO AR não funde — a alteração se perderia", () => {
    const fila = [op(1, { tipo: "insert", tmp: "tmp_a", noAr: true })];
    const r = consolidar(fila, {
      tipo: "update",
      id: "tmp_a",
      tmp: null,
      obraId: null,
      campos: { chapter: 5 },
    });
    expect(r.acao).toBe("empilhar");
  });

  it("dois updates da mesma obra viram um", () => {
    const fila = [op(1, { tipo: "update", id: "obra-1", campos: { chapter: 3 } })];
    const r = consolidar(fila, {
      tipo: "update",
      id: "obra-1",
      tmp: null,
      obraId: null,
      campos: { rating: 5 },
    });
    expect(r).toEqual({ acao: "fundir", alvo: 1, campos: { rating: 5 }, dentroDoInsert: false });
  });

  it("delete cancela insert, update, leitura e atividade da mesma obra", () => {
    const fila = [
      op(1, { tipo: "insert", tmp: "tmp_a" }),
      op(2, { tipo: "update", id: "tmp_a" }),
      op(3, { tipo: "leitura", id: "tmp_a" }),
      op(4, { tipo: "atividade", obraId: "tmp_a" }),
      op(5, { tipo: "update", id: "outra" }),
    ];
    const r = consolidar(fila, {
      tipo: "delete",
      id: "tmp_a",
      tmp: null,
      obraId: null,
      campos: {},
    });
    expect(r).toEqual({ acao: "cancelar", remover: [1, 2, 3, 4], eraNova: true });
  });

  it("delete de obra que JÁ existe no banco não é 'eraNova'", () => {
    const fila = [op(1, { tipo: "update", id: "obra-real" })];
    const r = consolidar(fila, {
      tipo: "delete",
      id: "obra-real",
      tmp: null,
      obraId: null,
      campos: {},
    });
    expect(r).toEqual({ acao: "cancelar", remover: [1], eraNova: false });
  });

  it("delete não mexe no que já está no ar", () => {
    const fila = [op(1, { tipo: "update", id: "obra-1", noAr: true })];
    const r = consolidar(fila, {
      tipo: "delete",
      id: "obra-1",
      tmp: null,
      obraId: null,
      campos: {},
    });
    expect(r).toEqual({ acao: "cancelar", remover: [], eraNova: false });
  });

  it("duas leituras da mesma obra NÃO se fundem — são dois momentos", () => {
    const fila = [op(1, { tipo: "leitura", id: "obra-1", campos: { delta: 3 } })];
    const r = consolidar(fila, {
      tipo: "leitura",
      id: "obra-1",
      tmp: null,
      obraId: null,
      campos: { delta: 2 },
    });
    expect(r.acao).toBe("empilhar");
  });

  it("fila vazia sempre empilha", () => {
    expect(
      consolidar([], { tipo: "update", id: "x", tmp: null, obraId: null, campos: {} }).acao
    ).toBe("empilhar");
  });
});

describe("decidirDespacho", () => {
  const todas = { leitura: true, atividade: true };

  it("update com id ainda temporário espera o insert passar", () => {
    const r = decidirDespacho({ tipo: "update", id: "tmp_a", obraId: null }, {}, todas);
    expect(r).toEqual({ acao: "adiar", porque: "id-temporario" });
  });

  it("update usa o id real quando o insert já passou nesta rodada", () => {
    const r = decidirDespacho(
      { tipo: "update", id: "tmp_a", obraId: null },
      { tmp_a: "real" },
      todas
    );
    expect(r).toEqual({ acao: "enviar", alvo: "real" });
  });

  it("delete de obra que nunca existiu é pulado, não enviado", () => {
    const r = decidirDespacho({ tipo: "delete", id: "tmp_a", obraId: null }, {}, todas);
    expect(r).toEqual({ acao: "pular", porque: "nunca-existiu" });
  });

  it("leitura sem a função FICA na fila — omissão não apaga histórico", () => {
    const r = decidirDespacho(
      { tipo: "leitura", id: "real", obraId: null },
      {},
      { leitura: false, atividade: true }
    );
    expect(r).toEqual({ acao: "adiar", porque: "sem-funcao" });
  });

  it("leitura espera o insert da obra — a FK garantiria o erro", () => {
    const r = decidirDespacho({ tipo: "leitura", id: "tmp_a", obraId: null }, {}, todas);
    expect(r).toEqual({ acao: "adiar", porque: "id-temporario" });
  });

  it("atividade espera a obra dela", () => {
    const r = decidirDespacho({ tipo: "atividade", id: null, obraId: "tmp_a" }, {}, todas);
    expect(r).toEqual({ acao: "adiar", porque: "id-temporario" });
  });

  it("atividade sem obra segue — nem toda atividade tem obra", () => {
    const r = decidirDespacho({ tipo: "atividade", id: null, obraId: null }, {}, todas);
    expect(r).toEqual({ acao: "enviar", alvo: null });
  });

  it("insert sempre sai", () => {
    expect(decidirDespacho({ tipo: "insert", id: null, obraId: null }, {}, todas).acao).toBe(
      "enviar"
    );
  });
});

describe("ehTemporario", () => {
  it("reconhece o prefixo que o cliente gera", () => {
    expect(ehTemporario("tmp_abc")).toBe(true);
  });

  it("um uuid real não é temporário", () => {
    expect(ehTemporario("3f2504e0-4f89-11d3-9a0c-0305e82c3301")).toBe(false);
  });

  it("nulo e indefinido não são temporários", () => {
    expect(ehTemporario(null)).toBe(false);
    expect(ehTemporario(undefined)).toBe(false);
  });
});
