import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  LIMITE_DETALHES,
  MOTIVOS,
  NOME_DO_TIPO,
  TIPOS,
  mensagemDoErro,
  problemaNoPedido,
} from "./denuncias";

// O .sql fica FORA de app-react: o repositório tem o app numa pasta e o
// banco noutra, e é justamente por isso que as duas listas divergem sem
// ninguém ver.
const sql = readFileSync(resolve(process.cwd(), "..", "supabase", "denuncias.sql"), "utf8");
// ---------- o check de tipo foi REESCRITO depois ----------
// O `depoimentos.sql` derruba o `denuncias_tipo_alvo_check` e o recria
// com o tipo novo — é o único jeito de acrescentar um valor a um CHECK
// sem editar um arquivo que já rodou em produção. Então o check que
// VALE é o do arquivo mais novo, e é dele que a lista de tipos sai; o
// de motivo continua só no denuncias.sql.
const sqlDepoimentos = readFileSync(
  resolve(process.cwd(), "..", "supabase", "depoimentos.sql"),
  "utf8"
);

const dentroDoCheck = (nome) => {
  const fonte = nome === "tipo_alvo" ? sqlDepoimentos : sql;
  const m = fonte.match(
    new RegExp(`denuncias_${nome}_check check \\(\\s*${nome} in \\(([^)]*)\\)`)
  );
  if (!m) return null;
  return m[1].split(",").map((v) => v.trim().replace(/^'|'$/g, ""));
};

// ---------- a lista mora em dois arquivos, e é o que preocupa ----------
// A tela oferece os motivos daqui; o banco recusa o que não estiver no
// `check` de lá. Divergir não quebra teste nenhum, não quebra o build e
// não aparece na tela: aparece na cara de quem denunciou, no envio, como
// erro de constraint.
describe("o vocabulário é o mesmo aqui e no banco", () => {
  it("os oito motivos batem com o check da tabela", () => {
    const noBanco = dentroDoCheck("motivo");
    expect(noBanco, "o check de motivo sumiu do denuncias.sql").toBeTruthy();
    expect(MOTIVOS.map((m) => m.valor).sort()).toEqual([...noBanco].sort());
  });

  it("todo tipo com tela é aceito pelo banco", () => {
    const noBanco = dentroDoCheck("tipo_alvo");
    expect(noBanco).toBeTruthy();
    for (const tipo of TIPOS) expect(noBanco, `${tipo} não está no check`).toContain(tipo);
  });

  // O contrário NÃO é cobrado, e é de propósito: `publicacao` e
  // `comentario` existem no banco e não têm tela, porque o Feed está
  // desligado. O dia em que ele voltar, é a lista do app que cresce.
  it("o banco aceita mais tipos do que a tela oferece", () => {
    const noBanco = dentroDoCheck("tipo_alvo");
    expect(noBanco.length).toBeGreaterThan(TIPOS.length);
    expect(noBanco).toContain("publicacao");
  });

  it("todo tipo com tela sabe se dizer na tela", () => {
    for (const tipo of TIPOS) expect(NOME_DO_TIPO[tipo], tipo).toBeTruthy();
  });

  it("o teto dos detalhes é o mesmo dos dois lados", () => {
    const m = sql.match(/char_length\(coalesce\(detalhes, ''\)\) <= (\d+)/);
    expect(Number(m[1])).toBe(LIMITE_DETALHES);
  });
});

describe("o pedido é conferido antes de gastar uma ida ao banco", () => {
  const bom = { tipo: "perfil", alvoId: "u1", motivo: "spam", detalhes: "" };

  it("aceita o que está certo", () => {
    expect(problemaNoPedido(bom)).toBe("");
  });

  it("recusa tipo sem tela", () => {
    expect(problemaNoPedido({ ...bom, tipo: "publicacao" })).toMatch(/ainda não pode/);
  });

  it("recusa motivo fora da lista", () => {
    expect(problemaNoPedido({ ...bom, motivo: "xingar" })).toMatch(/motivo/);
  });

  it("recusa alvo vazio", () => {
    expect(problemaNoPedido({ ...bom, alvoId: "" })).toMatch(/não está mais/);
  });

  it("recusa detalhes acima do teto", () => {
    expect(problemaNoPedido({ ...bom, detalhes: "x".repeat(LIMITE_DETALHES + 1) })).toMatch(
      /longos/
    );
  });

  it("não explode sem argumento", () => {
    expect(problemaNoPedido()).toBeTruthy();
  });
});

// ---------- cada recusa tem a sua frase ----------
// "Você já denunciou" é aviso; "não está mais disponível" é informação;
// "muitas denúncias na última hora" é limite. Um "algo deu errado" para
// os três deixaria a pessoa sem saber se deve tentar de novo, esperar,
// ou nada.
describe("o erro do banco vira frase", () => {
  const casos = [
    ["duplicada", /já denunciou/i],
    ["limite", /muitas denúncias/i],
    ["proprio_conteudo", /próprio conteúdo/i],
    ["alvo_inexistente", /não está mais/i],
    ["tipo_invalido", /ainda não pode/i],
    ["sem_sessao", /Entre na sua conta/i],
    ["denuncias_motivo_check", /motivo da lista/i],
    ["denuncias_tamanho_check", /longos/i],
  ];

  it.each(casos)("%s", (bruto, esperado) => {
    expect(mensagemDoErro(new Error(`erro do postgres: ${bruto}`))).toMatch(esperado);
  });

  it("o que não conhece vira frase honesta, e não um código na tela", () => {
    const frase = mensagemDoErro(new Error("57014: canceling statement"));
    expect(frase).not.toMatch(/57014/);
    expect(frase).toMatch(/Tente de novo/);
  });

  it("aguenta erro que não é Error", () => {
    expect(mensagemDoErro(null)).toBeTruthy();
    expect(mensagemDoErro("duplicada")).toMatch(/já denunciou/i);
  });

  // As frases da lista de erro são cada uma a sua: se duas caíssem no
  // mesmo texto, distinguir as causas no código não serviria de nada.
  it("nenhuma frase se repete", () => {
    const frases = casos.map(([bruto]) => mensagemDoErro(new Error(bruto)));
    expect(new Set(frases).size).toBe(frases.length);
  });
});
