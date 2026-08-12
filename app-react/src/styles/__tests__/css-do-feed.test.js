import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ler = (p) => readFileSync(resolve(process.cwd(), p), "utf8");
const sempre = ler("src/styles/index.css"); // entra pelo main.jsx: carrega sempre
const doPerfil = ler("src/features/perfil/perfil.css"); // viaja no pedaço do Perfil

const feed = [
  ler("src/features/social/FeedCard.jsx"),
  ler("src/features/social/FeedPostCorpo.jsx"),
].join("\n");

// ---------- estilo de um pedaço não vale para outro ----------
// O FeedCard desenha com `perfil-card`, `perfil-section-title` e
// `perfil-empty` — nomes que nasceram no perfil.css. Só que aquele
// arquivo viaja no PEDAÇO do Perfil (ver o comentário em HomePage.jsx,
// que mediu a economia disso), e o Feed é outro pedaço.
//
// Medido no navegador antes do conserto: quem abria o Feed sem nunca ter
// passado pelo Perfil via o feed com borda 0, sem sombra, sem respiro e
// com 1288px de largura. Depois de visitar o Perfil uma vez, o MESMO
// feed virava 640px com cartão. A aparência dependia do caminho — e o
// Feed é a seção padrão, então o estado quebrado era o comum.
//
// Nenhum teste pegava: em jsdom todo CSS é texto que ninguém aplica, e
// os dois arquivos existem no disco de qualquer jeito.
describe("o Feed não empresta estilo de um pedaço adiado", () => {
  const classes = [...new Set([...feed.matchAll(/\bperfil-[a-z-]+/g)].map((m) => m[0]))];

  it("acha as classes `perfil-*` que o Feed usa", () => {
    expect(classes.length).toBeGreaterThan(0);
  });

  for (const c of classes) {
    it(`\`${c}\` está no CSS que carrega sempre`, () => {
      expect(sempre).toMatch(new RegExp(`\\.${c}\\s*[,{.:]`));
    });
  }

  // A outra metade: se a regra ficar nos DOIS arquivos, ela volta a
  // divergir com o tempo — e a do perfil.css ganharia por carregar
  // depois, sem ninguém entender por quê.
  for (const c of classes) {
    it(`\`${c}\` não ficou duplicada no perfil.css`, () => {
      expect(doPerfil).not.toMatch(new RegExp(`^\\.${c}\\s*\\{`, "m"));
    });
  }
});
