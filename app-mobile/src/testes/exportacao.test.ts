import { COLUNAS_DO_BANCO, NUNCA_SAI_DO_DONO, type Tabela } from "@/dados/esquema";
import {
  AVISO_DO_ARQUIVO,
  FONTES,
  FORA_DA_EXPORTACAO,
  ORDEM_DA_EXPORTACAO,
  PAGINA,
  VERSAO_COMPLETA,
  arquivosEnviados,
  colunasDaExportacao,
  fraseDosDados,
  montarCompleto,
  motivoLegivel,
  nomeDoArquivo,
  ordemDe,
  totalDeRegistros,
} from "@/nucleo/exportacao";
import vetores from "@/nucleo/vetores/exportacao.json";

// ---------- "exportar todos os meus dados", contra a web (ADR 0007 e 0044) ----------
describe("o manifesto é o da web", () => {
  it("as mesmas 20 fontes, na mesma ordem, com os mesmos filtros", () => {
    expect(FONTES.map((f) => ({ ...f, ...(f.ou ? { ou: [...f.ou] } : {}) }))).toEqual(
      vetores.FONTES
    );
    expect(FONTES).toHaveLength(20);
    expect(VERSAO_COMPLETA).toBe(vetores.VERSAO_COMPLETA);
  });

  it("cada chave uma vez só, e nenhuma fonte filtra de dois jeitos", () => {
    expect(new Set(FONTES.map((f) => f.chave)).size).toBe(FONTES.length);
    expect(FONTES.filter((f) => f.por && f.ou)).toEqual([]);
  });

  it("toda coluna de filtro existe na tabela", () => {
    for (const f of FONTES) {
      const reais = COLUNAS_DO_BANCO[f.tabela] as readonly string[];
      for (const c of [...(f.por ? [f.por] : []), ...(f.ou ?? [])]) {
        expect(`${f.tabela}.${c}: ${reais.includes(c)}`).toBe(`${f.tabela}.${c}: true`);
      }
    }
  });
});

describe("as colunas: explícitas, nunca o curinga", () => {
  it("cada fonte pede a tabela inteira, coluna por coluna", () => {
    for (const f of FONTES) {
      const pedidas = colunasDaExportacao(f.tabela).split(",");
      const fora = FORA_DA_EXPORTACAO[f.tabela] ?? [];
      expect(pedidas).toEqual(
        (COLUNAS_DO_BANCO[f.tabela] as readonly string[]).filter((c) => !fora.includes(c))
      );
      expect(pedidas).not.toContain("*");
    }
  });

  it("as chaves da inscrição de aviso não saem; o resto sai", () => {
    expect(colunasDaExportacao("push_inscricoes")).toBe("id,user_id,endpoint,created_at");
  });

  it("o que nunca sai do dono vai ao dono: anotação, mensagens e o link da estante", () => {
    for (const [tabela, colunas] of Object.entries(NUNCA_SAI_DO_DONO)) {
      if (!FONTES.some((f) => f.tabela === tabela)) continue;
      for (const c of colunas as readonly string[]) {
        expect(colunasDaExportacao(tabela as Tabela).split(",")).toContain(c);
      }
    }
  });

  it("a seleção sai sem espaço", () => {
    for (const f of FONTES) expect(colunasDaExportacao(f.tabela)).not.toMatch(/\s/);
  });
});

describe("a ordem da paginação", () => {
  it("tabela sem id tem ordem própria, e toda coluna de ordem existe", () => {
    for (const f of FONTES) {
      const reais = COLUNAS_DO_BANCO[f.tabela] as readonly string[];
      const ordem = ordemDe(f.tabela);
      for (const c of ordem)
        expect(`${f.tabela}.${c}: ${reais.includes(c)}`).toBe(`${f.tabela}.${c}: true`);
      if (!reais.includes("id")) expect(ORDEM_DA_EXPORTACAO[f.tabela]).toBeDefined();
    }
  });

  it("a da web, tabela por tabela, e id para o resto", () => {
    expect(ordemDe("colecoes")).toEqual(["user_id", "nome"]);
    expect(ordemDe("seguidores")).toEqual(["seguidor", "seguido"]);
    expect(ordemDe("obras")).toEqual(["id"]);
    expect(ordemDe("mensagens")).toEqual(["id"]);
    expect(PAGINA).toBe(500);
  });
});

describe("o arquivo, contra a web", () => {
  it.each(vetores.enviados.map((c, i) => [i, c] as const))(
    "os arquivos enviados, caso %i",
    (_i, c) => {
      expect(arquivosEnviados(c.dados)).toEqual(c.urls);
    }
  );

  it.each(vetores.montagens.map((c, i) => [i, c] as const))("a montagem %i", (_i, c) => {
    const arquivo = montarCompleto({ ...c.entrada, quando: new Date(vetores.quando) });
    expect(arquivo).toEqual(c.arquivo);
    // e na mesma ordem de campos
    expect(Object.keys(arquivo)).toEqual(Object.keys(c.arquivo));
  });

  it.each(vetores.nomes.map((c) => [c.quando, c] as const))("o nome em %s", (_q, c) => {
    expect(nomeDoArquivo(new Date(c.quando))).toBe(c.nome);
  });

  it("o aviso de que não é restaurável vai dentro", () => {
    expect(montarCompleto({}).aviso).toBe(AVISO_DO_ARQUIVO);
    expect(AVISO_DO_ARQUIVO).toMatch(/NÃO é restaurável/);
  });

  it("sem arquivos, sem nada: lista vazia", () => {
    expect(arquivosEnviados()).toEqual([]);
  });
});

describe("o que o servidor disse, em português", () => {
  it.each<[unknown, string]>([
    [{ code: "23505" }, "já existe uma obra igual"],
    [{ code: "42501" }, "o servidor recusou a gravação"],
    [{ code: "23514" }, "algum valor está fora do que o banco aceita"],
    [{ code: "22P02" }, "algum valor está fora do que o banco aceita"],
    [{ code: "PGRST204" }, "o arquivo tem um campo que o banco não conhece"],
    [{ code: "42703" }, "o arquivo tem um campo que o banco não conhece"],
    [{ message: "TypeError: Network request failed" }, "a conexão caiu no meio"],
    [{ message: "Failed to fetch" }, "a conexão caiu no meio"],
    [{ message: "timeout" }, "a conexão caiu no meio"],
    [{ code: "PGRST301", message: "JWT expired" }, "recusada pelo servidor (PGRST301)"],
    [{}, "recusada pelo servidor"],
    [null, "recusada pelo servidor"],
    ["texto solto", "recusada pelo servidor"],
  ])("%j", (erro, frase) => {
    expect(motivoLegivel(erro)).toBe(frase);
  });
});

describe("a frase do fim", () => {
  const arq = (
    contagem: Record<string, number>,
    incompleto?: { o_que: string; motivo: string }[]
  ) => ({
    contagem,
    completo: !incompleto,
    ...(incompleto ? { incompleto } : {}),
  });

  it("completo", () => {
    expect(fraseDosDados(arq({ obras: 3, mensagens: 2 }))).toBe("Seus dados saíram: 5 registros.");
    expect(fraseDosDados(arq({ obras: 1 }))).toBe("Seus dados saíram: 1 registro.");
    expect(fraseDosDados(arq({}))).toBe("Seus dados saíram: 0 registros.");
  });

  it("faltando partes, diz quantas, com o plural certo", () => {
    const uma = [{ o_que: "mensagens", motivo: "x" }];
    expect(fraseDosDados(arq({ obras: 3 }, uma))).toBe(
      'Saíram 3 registros, mas 1 parte faltou — veja "incompleto" no arquivo.'
    );
    expect(fraseDosDados(arq({ obras: 1 }, [...uma, ...uma]))).toBe(
      'Saiu 1 registro, mas 2 partes faltaram — veja "incompleto" no arquivo.'
    );
  });

  it("o total soma todas as partes", () => {
    expect(totalDeRegistros({ contagem: { a: 2, b: 0, c: 7 } })).toBe(9);
  });
});
