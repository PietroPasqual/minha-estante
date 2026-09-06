import { describe, it, expect } from "vitest";
import { mensagemDeAuth } from "../../../lib/erroAuth";
import { camposDoErro, marcado } from "../campoDoErro";

// ---------- este arquivo é o preço do acoplamento, pago em barulho ----------
// `camposDoErro` decide qual campo marcar lendo a FRASE que o
// `lib/erroAuth.js` devolve, e não o erro cru — copiar para cá as onze
// expressões regulares de lá seriam duas cópias da mesma decisão. O
// cabeçalho do `campoDoErro.js` explica a escolha.
//
// O risco é conhecido: mudar a redação lá deixa a tabela daqui órfã, e a
// tela volta a dizer o que houve sem dizer onde olhar — em silêncio, que
// é o pior jeito de uma regra morrer (foi assim que `.auth-msg.err` e
// `.auth-msg.ok` passaram anos sem dono).
//
// Então os casos abaixo não perguntam à tabela: eles alimentam ERROS DE
// VERDADE, na forma em que o Supabase os entrega, à porta única de
// tradução, e conferem o campo que sai do outro lado. Mudou a frase no
// erroAuth.js, este arquivo cai e diz qual linha da tabela ficou para
// trás.

const CASOS = [
  // O servidor sabe que um dos dois está errado e não diz qual: marcar só
  // um inventaria uma certeza que a resposta não tem.
  ["credenciais inválidas", new Error("Invalid login credentials"), ["email", "senha"]],
  ["email já cadastrado", new Error("User already registered"), ["email"]],
  ["email malformado", new Error("Unable to validate email address"), ["email"]],
  ["senha curta demais", new Error("Password should be at least 6 characters"), ["senha"]],
  ["senha trocada pela mesma", new Error("New password should be different"), ["senha"]],
  // O sinal preciso da senha vazada vem em `reasons`, e não na frase —
  // ver o `porMotivo` do erroAuth.js.
  ["senha vazada", Object.assign(new Error("weak"), { reasons: ["pwned"] }), ["senha"]],
  ["senha pouco variada", Object.assign(new Error("weak"), { reasons: ["characters"] }), ["senha"]],
  // ---------- e os que NÃO são culpa de campo nenhum ----------
  // Marcar o email porque a internet caiu manda a pessoa consertar o que
  // está certo.
  ["sem rede", new TypeError("Failed to fetch"), []],
  ["limite de tentativas", new Error("Request rate limit reached"), []],
  ["espera com segundos", new Error("you can only request this after 47 seconds"), []],
  ["email não confirmado", new Error("Email not confirmed"), []],
  // Erro desconhecido volta com a mensagem original (o erroAuth.js não
  // engole nada) — e uma frase que ninguém previu não aponta campo algum.
  ["erro desconhecido", new Error("something went sideways"), []],
];

describe("o erro traduzido diz qual campo marcar", () => {
  for (const [nome, erro, esperado] of CASOS) {
    it(`${nome} → ${esperado.length ? esperado.join(" e ") : "campo nenhum"}`, () => {
      const frase = mensagemDeAuth(erro);
      expect(
        camposDoErro(frase),
        `a frase é "${frase}" — se ela mudou no erroAuth.js, a tabela do campoDoErro.js precisa acompanhar`
      ).toEqual(esperado);
    });
  }

  it("e sem erro nenhum não há campo nenhum", () => {
    expect(camposDoErro("")).toEqual([]);
    expect(camposDoErro(null)).toEqual([]);
  });
});

describe("`marcado` só acende para o erro, e só no campo dele", () => {
  const erro = { tipo: "err", texto: "x", campos: ["email"] };

  it("acende no campo listado", () => {
    expect(marcado(erro, "email")).toBe(true);
  });

  it("e não nos outros", () => {
    expect(marcado(erro, "senha")).toBe(false);
    expect(marcado(erro, "nick")).toBe(false);
  });

  // Progresso e sucesso não marcam campo: "Entrando…" não é culpa de
  // ninguém, e "Conta criada!" muito menos.
  it("e não acende para mensagem que não é erro", () => {
    expect(marcado({ tipo: "trabalhando", texto: "Entrando…" }, "email")).toBe(false);
    expect(marcado({ tipo: "ok", texto: "Conta criada!" }, "email")).toBe(false);
    expect(marcado(null, "email")).toBe(false);
  });
});
