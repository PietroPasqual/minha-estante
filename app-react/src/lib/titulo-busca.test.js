import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";

const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");

const meta = (nome) => {
  const m = html.match(new RegExp(`<meta name="${nome}" content="([^"]*)"`));
  return m ? m[1] : "";
};
const titulo = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
const descricao = meta("description");

// ---------- estas duas linhas são o anúncio do app no Google ----------
// O título era só a marca, e "Estanty" é palavra inventada: ninguém
// digita o nome de um app que ainda não conhece. A descrição definia o
// produto em vez de dizer o que a pessoa vai poder fazer.
//
// As duas apodrecem em silêncio de um jeito específico: alguém "limpa"
// o título de volta para a marca, ou escreve uma descrição longa que o
// Google corta no meio da palavra. Nada disso quebra o app, nada aparece
// em teste nenhum — só no resultado da busca, semanas depois.
const PROCURADAS = ["mangá", "manga", "anime", "série", "serie", "livro", "dorama", "filme"];
const quantasProcuradas = (texto) => {
  const t = texto.toLowerCase();
  // "mangás" casa com "mangá"; a raiz basta
  return PROCURADAS.filter((p) => t.includes(p)).length;
};

describe("o título do resultado de busca", () => {
  it("existe e traz a marca", () => {
    expect(titulo).not.toBe("");
    expect(titulo, "o nome do site sumiu do título").toContain("Estanty");
  });

  // O ponto todo da mudança: o título tem de conter o que se digita.
  it("não é só a marca", () => {
    expect(
      quantasProcuradas(titulo),
      `"${titulo}" não diz o que o app faz: ninguém procura por uma palavra inventada`
    ).toBeGreaterThanOrEqual(2);
  });

  // O Google corta por volta de 60 caracteres, no meio da palavra. Curto
  // demais é o outro lado: volta a ser só a marca.
  it("cabe no que o Google mostra", () => {
    expect(
      titulo.length,
      `título com ${titulo.length} caracteres: será cortado`
    ).toBeLessThanOrEqual(60);
    expect(titulo.length).toBeGreaterThan(20);
  });
});

describe("a descrição do resultado de busca", () => {
  it("existe", () => {
    expect(descricao).not.toBe("");
  });

  it("fala das obras que as pessoas procuram", () => {
    expect(quantasProcuradas(descricao)).toBeGreaterThanOrEqual(4);
  });

  // Entre 110 e 160: abaixo disso sobra espaço pago e não usado; acima,
  // o Google corta no meio da frase.
  it("tem o tamanho que o Google mostra inteiro", () => {
    expect(descricao.length, `descrição com ${descricao.length} caracteres`).toBeGreaterThanOrEqual(
      110
    );
    expect(descricao.length).toBeLessThanOrEqual(160);
  });

  // Repetir o título desperdiça a única linha de texto livre que o
  // resultado tem.
  it("não repete o título", () => {
    expect(descricao).not.toBe(titulo);
    expect(descricao.toLowerCase().startsWith(titulo.toLowerCase())).toBe(false);
  });
});

// ---------- e precisam estar no HTML que sai do servidor ----------
// O rastreador lê o HTML como ele chega. Um título posto por
// `document.title` depois que o app monta é um título que alguns
// leitores nunca veem — e aqui o app só monta depois do login, então
// nem o usuário deslogado chegaria lá.
describe("estão no HTML, não no JavaScript", () => {
  const varrer = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const caminho = join(dir, e.name);
      return e.isDirectory() ? varrer(caminho) : [caminho];
    });

  it("nada no src/ reescreve o título", () => {
    const fontes = varrer(resolve(process.cwd(), "src")).filter(
      (f) => /\.jsx?$/.test(f) && !/\.test\.jsx?$/.test(f)
    );
    expect(fontes.length, "a varredura não achou fonte nenhuma").toBeGreaterThan(50);
    const culpados = fontes.filter((f) => readFileSync(f, "utf8").includes("document.title"));
    expect(culpados).toEqual([]);
  });
});
