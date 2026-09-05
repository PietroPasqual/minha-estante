import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
const corpoDe = (sel, contexto = "") =>
  REGRAS.find((x) => x.sel === sel && x.contexto === contexto)?.corpo ?? null;

// ---------- por que o tema escuro está escrito DUAS vezes ----------
// Um bloco responde à preferência do sistema:
//
//   @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }
//
// e o outro à escolha manual de quem usa:
//
//   :root[data-theme="dark"]
//
// CSS não deixa juntar os dois numa lista de seletores: um é condição de
// mídia, o outro é atributo. Então a duplicação não é descuido — é o que
// a linguagem obriga enquanto os dois caminhos existirem.
//
// (Há uma saída moderna, `light-dark()`, que declararia cada token uma
// vez só dentro do `:root` e deixaria o `color-scheme` decidir. Ela troca
// a paleta inteira de forma, mexe nos testes que leem estes blocos e não
// tem nada a ver com layout — ficou anotada como próximo passo em vez de
// entrar de carona.)
//
// ---------- o que este arquivo impede, então ----------
// A duplicação em si é inofensiva. O perigo é ela DEIXAR de ser
// duplicação: mexer num token e esquecer o gêmeo faz o app ter dois
// temas escuros diferentes — um para quem deixou no automático e outro
// para quem escolheu à mão. Ninguém percebe, porque cada pessoa vê um só.
//
// Existia meia guarda contra isso: o `contraste-acento.test.js` obriga os
// cinco acentos e o `--surface-2` a combinarem. Sobravam ~37 tokens
// livres para divergir em silêncio.
const bloco = {
  automatico: corpoDe(':root:not([data-theme="light"])', "@media (prefers-color-scheme: dark)"),
  escolhido: corpoDe(':root[data-theme="dark"]'),
};

// Sem comentário e sem espaço à toa: o que interessa é o par
// nome → valor, e não como o arquivo o escreveu.
const tokens = (corpo) => {
  const limpo = corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
  const fora = {};
  for (const [, nome, valor] of limpo.matchAll(/(--[a-z0-9-]+|color-scheme)\s*:\s*([^;]+);/g))
    fora[nome] = valor.replace(/\s+/g, " ").trim();
  return fora;
};

describe("os dois temas escuros são gêmeos, e continuam sendo", () => {
  it("os dois blocos foram encontrados", () => {
    // Se um seletor mudar, todo o resto compararia `null` com `null` e
    // passaria — a falha mais silenciosa que um teste destes pode ter.
    expect(bloco.automatico, "sumiu o bloco da preferência do sistema").toBeTruthy();
    expect(bloco.escolhido, "sumiu o bloco da escolha manual").toBeTruthy();
  });

  it("declaram exatamente os mesmos tokens", () => {
    const a = Object.keys(tokens(bloco.automatico)).sort();
    const b = Object.keys(tokens(bloco.escolhido)).sort();
    const soAutomatico = a.filter((k) => !b.includes(k));
    const soEscolhido = b.filter((k) => !a.includes(k));
    expect(
      { soAutomatico, soEscolhido },
      "token declarado num tema escuro e não no outro: quem escolheu o " +
        "tema à mão vê uma tela diferente de quem deixou no automático"
    ).toEqual({ soAutomatico: [], soEscolhido: [] });
  });

  it("e com os mesmos valores, token por token", () => {
    const a = tokens(bloco.automatico);
    const b = tokens(bloco.escolhido);
    const divergem = Object.keys(a)
      .filter((k) => k in b && a[k] !== b[k])
      .map((k) => `${k}: automático "${a[k]}" × escolhido "${b[k]}"`);
    expect(divergem, "os dois temas escuros deixaram de ser o mesmo tema").toEqual([]);
  });

  // Guarda de tamanho: se alguém apagar o corpo de um dos dois, os dois
  // testes acima passam felizes comparando dois conjuntos vazios.
  it("e não são dois blocos vazios", () => {
    expect(Object.keys(tokens(bloco.automatico)).length).toBeGreaterThan(30);
  });
});
