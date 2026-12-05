import { describe, it, expect } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { RESERVADOS, enderecoDoPerfil, nickDoCaminho, nickReservado } from "./perfilPorEndereco";
import { problemaNoPerfil } from "./perfilCadastro";

describe("nickDoCaminho", () => {
  it.each([
    ["/pietro", "pietro"],
    ["/pietro/", "pietro"],
    ["/@pietro", "pietro"],
    ["/Pietro", "pietro"],
    ["/ana_1", "ana_1"],
    ["/123", "123"],
  ])("%s é o perfil de @%s", (caminho, nick) => {
    expect(nickDoCaminho(caminho)).toBe(nick);
  });

  it.each([
    ["/", "a raiz é a estante"],
    ["", "vazio"],
    [null, "nada"],
    ["/ab", "curto demais para ser @nick"],
    ["/a".padEnd(23, "a"), "longo demais"],
    ["/onde-parei/", "hífen não existe em @nick: é página do site"],
    ["/index.html", "ponto não existe em @nick: é arquivo"],
    ["/assets/index-B1o.js", "dois níveis não é perfil"],
    ["/pietro/estante", "dois níveis não é perfil"],
    ["//pietro", "barra dupla"],
    ["/pietro%20", "codificado"],
    ["/ajuda", "reservado: página que o site pode ter"],
    ["/@suporte", "reservado também com @: se passar pelo Estanty"],
    ["/previa", "reservado: é uma Function"],
  ])("%s não é perfil (%s)", (caminho) => {
    expect(nickDoCaminho(caminho)).toBeNull();
  });
});

describe("enderecoDoPerfil", () => {
  it("o link curto, no domínio de quem copia", () => {
    expect(enderecoDoPerfil("pietro", "https://estanty.com.br")).toBe(
      "https://estanty.com.br/pietro"
    );
  });

  // Oferecer um link que não abre o perfil seria pior que não oferecer
  // nada: quem clicasse cairia na própria estante, ou numa página do site.
  it("sem @nick, ou com @nick que não vira link, não há link", () => {
    expect(enderecoDoPerfil(null, "https://x")).toBeNull();
    expect(enderecoDoPerfil("", "https://x")).toBeNull();
    expect(enderecoDoPerfil("ajuda", "https://x")).toBeNull();
    expect(enderecoDoPerfil("a b", "https://x")).toBeNull();
  });

  it("o link e o caminho são a mesma régua: todo link abre o perfil", () => {
    for (const nick of ["pietro", "ana_1", "x_y_z"]) {
      const link = enderecoDoPerfil(nick, "https://estanty.com.br");
      expect(nickDoCaminho(new URL(link).pathname)).toBe(nick);
    }
  });
});

// ---------- o que já existe no site está reservado ----------
// Um arquivo ou uma Function com o mesmo nome de um @nick VENCE o curinga
// da SPA, e o perfil dessa pessoa ficaria inalcançável pelo link. Este
// teste lê o `public/` e o `functions/` de verdade: criar
// `public/ajuda/` ou `functions/convite.js` sem reservar o nome deixa o
// teste vermelho.
describe("o que o site serve nunca vira perfil", () => {
  const NICK = /^[a-z0-9_]{3,20}$/;
  // `_headers`, `_redirects` e `_middleware` são configuração da
  // Cloudflare, e não endereço: o Pages não os serve como página.
  const nomes = (pasta) =>
    existsSync(pasta)
      ? readdirSync(pasta, { withFileTypes: true })
          .map((e) => (e.isDirectory() ? e.name : e.name.replace(/\.[^.]+$/, "")))
          .filter((n) => !n.startsWith("_"))
      : [];

  it("cada pasta e arquivo do public/ com cara de @nick está reservado", () => {
    const candidatos = nomes(resolve(process.cwd(), "public")).filter((n) => NICK.test(n));
    expect(candidatos.length, "a varredura não achou nada: o teste passaria vazio").toBeGreaterThan(
      0
    );
    for (const n of candidatos) expect(RESERVADOS.has(n), `public/${n}`).toBe(true);
  });

  it("cada Function com cara de @nick está reservada", () => {
    const candidatos = nomes(resolve(process.cwd(), "functions")).filter((n) => NICK.test(n));
    for (const n of candidatos) expect(RESERVADOS.has(n), `functions/${n}`).toBe(true);
  });

  it("a lista só tem o que poderia ser @nick (o resto seria peso morto)", () => {
    for (const n of RESERVADOS) expect(n, n).toMatch(NICK);
  });
});

describe("o cadastro recusa @nick reservado", () => {
  it("com o motivo, e no campo do @nick", () => {
    expect(problemaNoPerfil("Ana", "suporte")).toEqual({
      campo: "nick",
      texto: "O @suporte é um endereço do site — escolha outro.",
    });
    expect(nickReservado("Ajuda")).toBe(true);
    expect(problemaNoPerfil("Ana", "pietro")).toBeNull();
  });
});
