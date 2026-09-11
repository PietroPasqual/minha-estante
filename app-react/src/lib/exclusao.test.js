import { describe, it, expect } from "vitest";
import {
  PASSOS,
  contarParaApagar,
  nickConfere,
  proximoPasso,
  mensagemDoQueFaltou,
  repetirResolve,
} from "./exclusao";

// ---------- a tela mais cara de errar do app ----------
// Apagar conta é irreversível. As regras aqui são as das seções 2 e 6 do
// `supabase/EXCLUSAO-DE-CONTA.md`, e este arquivo é onde elas param de
// ser prosa.

describe("o relatório do passo 2 é contado, não estimado", () => {
  const dados = {
    obras: [1, 2, 3],
    anotacoes: [1],
    colecoes: [],
    mensagens: [1, 2],
    publicacoes: [],
  };

  it("conta o que existe", () => {
    const linhas = contarParaApagar(dados);
    expect(linhas).toEqual([
      { rotulo: "obras", n: 3 },
      { rotulo: "anotação", n: 1 },
      { rotulo: "mensagens", n: 2 },
    ]);
  });

  // Uma lista com "0 coleções" no meio gasta a atenção de quem está
  // tomando uma decisão irreversível com uma linha que não diz nada — e
  // faz a lista parecer maior do que é.
  it("o que está em zero não aparece", () => {
    const rotulos = contarParaApagar(dados).map((l) => l.rotulo);
    expect(rotulos).not.toContain("coleções");
    expect(rotulos).not.toContain("publicações");
  });

  it("singular e plural, para a frase não sair torta", () => {
    const [uma] = contarParaApagar({ obras: [1] });
    expect(uma).toEqual({ rotulo: "obra", n: 1 });
  });

  it("sem dados, não promete nada", () => {
    expect(contarParaApagar(null)).toEqual([]);
    expect(contarParaApagar({})).toEqual([]);
  });

  // O relatório precisa falar das MENSAGENS: elas cascateiam e somem dos
  // dois lados da conversa (seção 4.3), e quem ficou perde metade do
  // histórico. Esconder isso seria a pior omissão possível aqui.
  it("as mensagens estão na lista, porque somem para o outro lado também", () => {
    const rotulos = contarParaApagar({ mensagens: [1], grupos_mensagens: [1] }).map(
      (l) => l.rotulo
    );
    expect(rotulos).toContain("mensagem");
    expect(rotulos).toContain("mensagem em grupo");
  });
});

describe("digitar o @nick, e não `tem certeza?`", () => {
  it("o nick certo confirma", () => {
    expect(nickConfere("fulano", "fulano")).toBe(true);
  });

  // Quem digita "@fulano" e quem digita "fulano " quiseram a mesma
  // coisa; recusar por causa disso é castigar acerto.
  it("o @ e os espaços das pontas não contam", () => {
    expect(nickConfere("@fulano", "fulano")).toBe(true);
    expect(nickConfere("  fulano  ", "fulano")).toBe(true);
    expect(nickConfere(" @fulano ", "fulano")).toBe(true);
  });

  // O nick é único sem diferenciar caixa (ver `limparNick`), então
  // exigir a caixa exata seria inventar regra que o resto do app não tem.
  it("maiúscula não diferencia", () => {
    expect(nickConfere("FuLaNo", "fulano")).toBe(true);
  });

  it("nick errado NÃO confirma", () => {
    expect(nickConfere("fulan", "fulano")).toBe(false);
    expect(nickConfere("fulanos", "fulano")).toBe(false);
    expect(nickConfere("outro", "fulano")).toBe(false);
  });

  // O caso perigoso: campo vazio não pode valer como confirmação, nem
  // quando a conta não tem nick.
  it("vazio nunca confirma", () => {
    expect(nickConfere("", "fulano")).toBe(false);
    expect(nickConfere("   ", "fulano")).toBe(false);
    expect(nickConfere("@", "fulano")).toBe(false);
  });

  it("e sem nick na conta, nada confirma", () => {
    expect(nickConfere("", "")).toBe(false);
    expect(nickConfere("qualquer", null)).toBe(false);
    expect(nickConfere("", null)).toBe(false);
  });
});

describe("a ordem dos passos é a que foi decidida", () => {
  // A ordem não é gosto: o backup vem ANTES da senha porque oferecer a
  // cópia depois de a pessoa já ter se comprometido é oferecer tarde, e
  // a senha vem antes do nick porque reautenticar é o portão, e o nick é
  // a última chance de desistir.
  it("relatório, backup, senha, nick, apagando", () => {
    expect(PASSOS).toEqual(["relatorio", "backup", "senha", "nick", "apagando"]);
  });

  it("cada passo aponta para o seguinte", () => {
    expect(proximoPasso("relatorio")).toBe("backup");
    expect(proximoPasso("backup")).toBe("senha");
    expect(proximoPasso("senha")).toBe("nick");
    expect(proximoPasso("nick")).toBe("apagando");
  });

  it("o último não tem seguinte, e passo inventado também não", () => {
    expect(proximoPasso("apagando")).toBeNull();
    expect(proximoPasso("inventado")).toBeNull();
  });
});

// ---------- o conselho depende do que faltou ----------
// Ver o cabeçalho de `repetirResolve` no exclusao.js: a frase antiga
// mandava repetir sempre, e para `denuncias_anonimizadas` repetir é um
// laço — a coluna é `not null` até alguém rodar o SQL no painel, então
// toda tentativa falha igual.
describe("mensagemDoQueFaltou", () => {
  it("manda repetir quando repetir adianta", () => {
    expect(repetirResolve(["storage"])).toBe(true);
    expect(mensagemDoQueFaltou(["storage"])).toMatch(/Entre de novo e repita/);
  });

  it("manda repetir quando só as capas falharam", () => {
    expect(repetirResolve(["capas_anuladas", "storage"])).toBe(true);
  });

  it("NÃO manda repetir quando a anonimização de denúncias falhou", () => {
    expect(repetirResolve(["denuncias_anonimizadas", "auth"])).toBe(false);
    const frase = mensagemDoQueFaltou(["denuncias_anonimizadas", "auth"]);
    expect(frase, "não pode mandar tentar de novo").not.toMatch(/tente de novo|repita/i);
    expect(frase).toMatch(/suporte/);
  });

  it("basta um passo insolúvel para a frase mudar", () => {
    expect(repetirResolve(["storage", "denuncias_anonimizadas"])).toBe(false);
  });

  it("diz o que ficou pendente nos dois caminhos", () => {
    expect(mensagemDoQueFaltou(["storage"])).toContain("storage");
    expect(mensagemDoQueFaltou(["denuncias_anonimizadas"])).toContain("denuncias_anonimizadas");
  });

  it("avisa que a conta continua inteira, para a pessoa não achar que perdeu tudo", () => {
    expect(mensagemDoQueFaltou(["denuncias_anonimizadas"])).toMatch(/continua inteira/);
  });

  it("lista vazia não promete repetição", () => {
    expect(repetirResolve([])).toBe(false);
  });
});
