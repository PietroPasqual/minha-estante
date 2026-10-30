import { describe, expect, it } from "vitest";
import {
  CAMPOS_DA_OBRA,
  TAMANHO_MAX,
  VERSAO,
  limparObra,
  problemaNaObra,
  problemaNoArquivo,
  problemaNoTamanho,
  relatorio,
  repartir,
  resumo,
} from "./backup";

// ---------- "todas já estavam aqui", com trezentas falhando ----------
// A importação antiga tinha UMA saída: a lista das obras criadas. Tudo o
// que não entrava — duplicata, arquivo estranho, recusa do banco —
// virava a mesma ausência, e a tela lia essa ausência de um jeito só.

const obra = (name, extra = {}) => ({ name, status: "lendo", chapter: 1, ...extra });

describe("o arquivo inteiro", () => {
  it("um backup normal passa", () => {
    expect(problemaNoArquivo({ versao: 1, obras: [obra("X")] }, 100)).toBeNull();
  });

  // Arquivo exportado antes de o campo `versao` existir é backup de
  // alguém: era um array solto, e continua entrando.
  it("a forma antiga (array solto) continua entrando", () => {
    expect(problemaNoArquivo([obra("X")], 100)).toBeNull();
  });

  it("sem versão declarada também passa", () => {
    expect(problemaNoArquivo({ obras: [obra("X")] }, 100)).toBeNull();
  });

  // Um arquivo mais novo pode ter campo com outro significado, e
  // adivinhar é pior do que recusar.
  it("versão futura é recusada, dizendo qual é qual", () => {
    const p = problemaNoArquivo({ versao: VERSAO + 1, obras: [] }, 100);
    expect(p).toMatch(new RegExp(`${VERSAO + 1}`));
    expect(p).toMatch(new RegExp(`${VERSAO}`));
  });

  it.each([
    [null, /não é um backup/i],
    ["texto", /não é um backup/i],
    [{ versao: 1 }, /sem a lista/i],
    [{ versao: 1, obras: "nada" }, /sem a lista/i],
  ])("recusa %p", (dados, esperado) => {
    expect(problemaNoArquivo(dados, 100)).toMatch(esperado);
  });

  // Ler um arquivo enorme inteiro na memória do celular trava a aba
  // antes de qualquer mensagem aparecer.
  it("arquivo grande demais é recusado antes de ser lido", () => {
    const p = problemaNoArquivo({ obras: [] }, TAMANHO_MAX + 1);
    expect(p).toMatch(/grande demais/i);
  });

  it("e no limite exato ainda passa", () => {
    expect(problemaNoArquivo({ obras: [] }, TAMANHO_MAX)).toBeNull();
  });

  // O tamanho é conferido sozinho, ANTES de o arquivo ser lido — e essa
  // chamada não pode reclamar de "não é um backup" só porque ainda não
  // há conteúdo nenhum para olhar. Foi o que aconteceu na primeira
  // versão disto, e teria recusado TODA importação.
  it("a checagem de tamanho não opina sobre o conteúdo", () => {
    expect(problemaNoTamanho(100)).toBeNull();
    expect(problemaNoTamanho(0)).toBeNull();
    expect(problemaNoTamanho(TAMANHO_MAX + 1)).toMatch(/grande demais/i);
  });
});

describe("uma obra do arquivo", () => {
  it("uma obra normal passa", () => {
    expect(problemaNaObra(obra("Frieren"))).toBeNull();
  });

  it.each([
    [null, /não é uma obra/],
    ["texto", /não é uma obra/],
    [[], /não é uma obra/],
    [{}, /sem nome/],
    [{ name: "   " }, /sem nome/],
    [{ name: "x".repeat(400) }, /longo demais/],
    [{ name: "X", chapter: "abc" }, /não é número/],
    [{ name: "X", tags: "romance" }, /formato errado/],
    [{ name: "X", status: "abandonada" }, /status desconhecido \(abandonada\)/],
    [{ name: "X", status: "toString" }, /status desconhecido/],
  ])("recusa %p", (bruta, esperado) => {
    expect(problemaNaObra(bruta)).toMatch(esperado);
  });

  // Os cinco status entram — Dropado incluso — e o ausente também (o
  // banco põe 'lendo').
  it.each(["lendo", "comecar", "em_pausa", "dropado", "finalizado", undefined, null])(
    "aceita o status %p",
    (status) => {
      expect(problemaNaObra(obra("Frieren", { status }))).toBeNull();
    }
  );

  it("uma obra dropada viaja inteira: status, capítulo e listas", () => {
    const dropada = obra("Berserk", {
      status: "dropado",
      chapter: 120,
      releituras: ["2025-01-01T00:00:00.000Z"],
      finalizacoes: ["2024-06-01T00:00:00.000Z"],
    });
    expect(limparObra(dropada)).toMatchObject({
      status: "dropado",
      chapter: 120,
      releituras: ["2025-01-01T00:00:00.000Z"],
      finalizacoes: ["2024-06-01T00:00:00.000Z"],
    });
  });
});

// ---------- campo desconhecido não pode derrubar a obra ----------
// Um `insert` com coluna que não existe é recusado INTEIRO: a obra se
// perderia por causa de um enfeite.
describe("limpar a obra", () => {
  it("guarda os campos conhecidos", () => {
    const limpa = limparObra(obra("X", { tags: ["a"], notes: "minha nota" }));
    expect(limpa).toMatchObject({ name: "X", status: "lendo", tags: ["a"], notes: "minha nota" });
  });

  it("descarta o que não conhece, inclusive os internos", () => {
    const limpa = limparObra(
      obra("X", { id: "abc", user_id: "u", created_at: "ontem", campo_inventado: 1 })
    );
    expect(limpa).not.toHaveProperty("id");
    expect(limpa).not.toHaveProperty("user_id");
    expect(limpa).not.toHaveProperty("created_at");
    expect(limpa).not.toHaveProperty("campo_inventado");
  });

  // `undefined` explícito e campo ausente são coisas diferentes para o
  // PostgREST; o que não veio não deve ser inventado.
  it("campo ausente não vira `undefined` no objeto", () => {
    expect(Object.keys(limparObra({ name: "X" }))).toEqual(["name"]);
  });
});

describe("repartir a lista antes de gravar", () => {
  const atuais = [{ name: "Berserk" }];

  it("separa nova, duplicada e quebrada", () => {
    const r = repartir([obra("Frieren"), obra("Berserk"), { name: "" }], atuais);
    expect(r.validas.map((v) => v.obra.name)).toEqual(["Frieren"]);
    expect(r.duplicadas).toBe(1);
    expect(r.invalidas).toHaveLength(1);
  });

  it("a duplicata não olha maiúscula nem espaço", () => {
    expect(repartir([obra("  bErSeRk ")], atuais).duplicadas).toBe(1);
  });

  // Sem isto, as duas eram criadas e a estante ficava com a obra
  // repetida — uma duplicata que a própria importação fabricou.
  it("duas linhas iguais DENTRO do arquivo contam como duplicata", () => {
    const r = repartir([obra("Frieren"), obra("Frieren")], []);
    expect(r.validas).toHaveLength(1);
    expect(r.duplicadas).toBe(1);
  });

  it("a linha do arquivo vai junto, para o relatório poder apontar", () => {
    const r = repartir([obra("A"), { name: "" }, obra("C")], []);
    expect(r.invalidas[0].linha).toBe(2);
    expect(r.validas.map((v) => v.linha)).toEqual([1, 3]);
  });

  it("lista vazia não estoura", () => {
    expect(repartir([], atuais)).toEqual({ validas: [], duplicadas: 0, invalidas: [] });
    expect(repartir(null, null).validas).toEqual([]);
  });
});

// ---------- a frase do fim ----------
// É aqui que a mentira acontecia.
describe("o resumo", () => {
  it("com tudo falhando, NÃO diz que já estavam aqui", () => {
    const frase = resumo({ criadas: 0, duplicadas: 0, falhas: 300 });
    expect(frase, "a frase antiga voltou").not.toMatch(/já estava/i);
    expect(frase).toMatch(/300 não entraram/);
  });

  // Uma importação parcial não é sucesso: o problema vem primeiro.
  it("o que deu errado vem antes do que deu certo", () => {
    const frase = resumo({ criadas: 3, falhas: 297 });
    expect(frase.indexOf("297")).toBeLessThan(frase.indexOf("3 importadas"));
  });

  it("tudo certo é curto e direto", () => {
    expect(resumo({ criadas: 5 })).toBe("5 importadas.");
  });

  it("todas duplicadas continua sendo dito", () => {
    expect(resumo({ duplicadas: 4 })).toMatch(/4 já estavam aqui/);
  });

  it("arquivo vazio tem a sua própria frase", () => {
    expect(resumo({})).toMatch(/não tinha obra nenhuma/i);
  });

  it("singular e plural", () => {
    expect(resumo({ criadas: 1 })).toBe("1 importada.");
    expect(resumo({ duplicadas: 1 })).toMatch(/1 já estava aqui/);
    expect(resumo({ falhas: 1 })).toMatch(/1 não entrou/);
  });

  it("os três montes juntos", () => {
    expect(resumo({ criadas: 2, duplicadas: 3, invalidas: 1, falhas: 1 })).toBe(
      "2 não entraram, 2 importadas, 3 já estavam aqui."
    );
  });
});

describe("o relatório que se baixa", () => {
  const dados = {
    invalidas: [{ linha: 2, nome: "(sem nome)", motivo: "sem nome" }],
    falhas: [{ linha: 7, nome: "Frieren", motivo: "recusada pelo servidor" }],
  };

  it("diz quantas e separa por origem do problema", () => {
    const t = relatorio(dados, new Date("2026-08-27T12:00:00Z"));
    expect(t).toMatch(/Não entraram: 2/);
    expect(t).toMatch(/linha 2: \(sem nome\) — sem nome/);
    expect(t).toMatch(/linha 7: Frieren — recusada pelo servidor/);
    expect(t.indexOf("o arquivo trouxe assim")).toBeLessThan(t.indexOf("o servidor recusou"));
  });

  it("sem nada a relatar, não inventa seções", () => {
    const t = relatorio({}, new Date());
    expect(t).toMatch(/Não entraram: 0/);
    expect(t).not.toMatch(/o servidor recusou/);
  });
});

describe("a lista de campos", () => {
  it("não deixa passar campo do servidor", () => {
    for (const interno of ["id", "user_id", "created_at", "updated_at", "compartilhada_de"]) {
      expect(CAMPOS_DA_OBRA, `"${interno}" não pode vir do arquivo`).not.toContain(interno);
    }
  });

  it("a anotação privada VAI no backup: é dado da pessoa", () => {
    expect(CAMPOS_DA_OBRA).toContain("notes");
  });
});

import { paraCsv, tempoDesdeBackup } from "./backup";

describe("a estante em planilha", () => {
  it("cabeçalho com as colunas do backup, e uma linha por obra", () => {
    const csv = paraCsv([{ name: "Berserk", chapter: 100, tags: ["ação", "drama"] }]);
    const [cab, linha] = csv.slice(1).split("\r\n");
    expect(cab).toBe(CAMPOS_DA_OBRA.join(","));
    expect(linha.startsWith("Berserk,,100,")).toBe(true);
    expect(linha).toContain('"ação; drama"');
  });

  it("vírgula e aspas vão entre aspas, com as de dentro dobradas", () => {
    const csv = paraCsv([{ name: 'Oi, "mundo"' }]);
    expect(csv).toContain('"Oi, ""mundo"""');
  });

  // Uma planilha executa "=1+1" como fórmula; o apóstrofo desarma.
  it("célula que começa como fórmula é desarmada", () => {
    expect(paraCsv([{ name: "=HYPERLINK(1)" }])).toContain("'=HYPERLINK(1)");
  });

  it("começa com BOM, para o Excel ler os acentos", () => {
    expect(paraCsv([]).charCodeAt(0)).toBe(0xfeff);
  });
});

describe("há quanto tempo foi o último backup", () => {
  const agora = new Date(2026, 9, 30, 8, 0);
  it.each([
    [null, null],
    [new Date(2026, 9, 30, 7, 0).getTime(), "hoje"],
    [new Date(2026, 9, 29, 23, 0).getTime(), "ontem"],
    [new Date(2026, 9, 16, 12, 0).getTime(), "há 14 dias"],
  ])("%s → %s", (quando, frase) => {
    expect(tempoDesdeBackup(quando, agora)).toBe(frase);
  });
});
