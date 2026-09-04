import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);

// ---------- por que este arquivo existe ao lado do contraste-acento ----------
// O `contraste-acento.test.js` mede UMA pergunta muito bem: texto branco
// (ou tinta) sobre cor cheia. Ele não alcança as superfícies, e não
// alcança nada que não seja um par de tokens de cor — a escala
// tipográfica, as durações e o degradê de capa passariam por ele sem
// serem olhados.
//
// Este arquivo guarda o vocabulário do redesenho: que os tokens EXISTEM,
// que os que dependem de tema existem nos três blocos e combinam entre os
// dois escuros, e que os dois que carregam texto em cima passam o mínimo
// do WCAG — calculado, e não anotado à mão.

const corpoDe = (sel, contexto = "") => {
  const r = REGRAS.find((x) => x.sel === sel && x.contexto === contexto);
  return r ? r.corpo : null;
};

const blocos = {
  claro: corpoDe(":root"),
  automatico: corpoDe(':root:not([data-theme="light"])', "@media (prefers-color-scheme: dark)"),
  escolhido: corpoDe(':root[data-theme="dark"]'),
};

// O mesmo cálculo do WCAG do vizinho, com uma adição que lá não fazia
// falta: compor uma cor TRANSLÚCIDA sobre um fundo. O degradê da capa é
// preto com alfa, e o que importa é a cor que sobra depois de composto.
const canal = (v) => {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const rgbDe = (hex) => {
  const cheio =
    hex.length === 4
      ? "#" +
        hex
          .slice(1)
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  const n = parseInt(cheio.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const luminancia = (hex) => {
  const [r, g, b] = rgbDe(hex).map(canal);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return +((claro + 0.05) / (escuro + 0.05)).toFixed(2);
};
// preto com alfa `a` composto sobre `fundo`
const pretoSobre = (a, fundo) => {
  const canais = rgbDe(fundo).map((v) => Math.round(v * (1 - a)));
  return "#" + canais.map((v) => v.toString(16).padStart(2, "0")).join("");
};

const token = (bloco, nome) => {
  const m = blocos[bloco].match(new RegExp(`--${nome}:\\s*(#[0-9A-Fa-f]{3,8})`));
  return m && m[1];
};

describe("os tokens de fundação existem", () => {
  const NOMES = [
    "gutter",
    "max-conteudo",
    "max-texto",
    "surface-1",
    "surface-2",
    "linha",
    "overlay-img",
    "sobre-imagem",
    "txt-display",
    "txt-secao",
    "txt-corpo",
    "txt-meta",
    "dur-curta",
    "dur-media",
  ];

  for (const nome of NOMES) {
    it(`--${nome} está declarado no :root`, () => {
      expect(blocos.claro, "o bloco `:root` sumiu").toBeTruthy();
      expect(blocos.claro).toMatch(new RegExp(`--${nome}:`));
    });
  }
});

// ---------- o que depende de tema precisa estar nos três blocos ----------
// `--surface-2` é o único token novo com valor próprio por tema: os
// outros ou são medida (não têm cor), ou leem `--ink`/`--surface` e
// viram sozinhos, ou são literais de propósito (o degradê da capa).
//
// Os dois blocos escuros descrevem o MESMO tema, e divergir aqui daria
// uma tela para quem escolhe no botão e outra para quem deixa no
// automático — é a mesma trava que o `contraste-acento.test.js` põe nos
// acentos.
describe("a segunda superfície existe nos três blocos e combina no escuro", () => {
  for (const bloco of Object.keys(blocos)) {
    it(`o bloco ${bloco} declara --surface-2`, () => {
      expect(blocos[bloco], `o bloco ${bloco} sumiu`).toBeTruthy();
      expect(token(bloco, "surface-2"), `--surface-2 faltou no bloco ${bloco}`).toBeTruthy();
    });
  }

  it("os dois blocos escuros combinam", () => {
    expect(token("automatico", "surface-2")).toBe(token("escolhido", "surface-2"));
  });

  for (const [bloco, tinta] of [
    ["claro", "#181410"],
    ["escolhido", "#F1EADC"],
  ]) {
    it(`${bloco}: a tinta em cima da segunda superfície passa no WCAG`, () => {
      const v = contraste(tinta, token(bloco, "surface-2"));
      // 4.5 é o mínimo de AA para texto pequeno, que é o que costuma
      // morar num painel secundário: rótulo, contagem, legenda.
      expect(v, `deu ${v} sobre ${token(bloco, "surface-2")}`).toBeGreaterThanOrEqual(4.5);
    });
  }
});

// ---------- o degradê da capa é o pior caso, e o pior caso é branco ----------
// Ele NÃO segue o tema de propósito (o que está atrás é a arte, não o
// papel), então a conferência não pode ser "passa nos dois temas" — tem
// que ser "passa sobre a capa mais clara possível". Capa branca é o
// limite: qualquer arte real deixa a rampa mais escura, nunca mais clara.
describe("o degradê de capa deixa o texto legível sobre a capa mais clara", () => {
  const rampa = blocos.claro.match(/--overlay-img:\s*linear-gradient\(([\s\S]*?)\);/);

  it("ele é declarado uma vez só, como gradiente", () => {
    expect(rampa, "sumiu o degradê padrão de texto sobre capa").toBeTruthy();
    const definem = REGRAS.filter((r) => /--overlay-img:/.test(r.corpo)).map((r) => r.sel);
    expect(definem, "o degradê é um só: dois valores divergem na primeira edição").toEqual([
      ":root",
    ]);
  });

  it("a base da rampa carrega o texto", () => {
    const alfas = [...rampa[1].matchAll(/rgba\(0,\s*0,\s*0,\s*([\d.]+)\)/g)].map((m) =>
      Number(m[1])
    );
    expect(alfas.length, "a rampa perdeu as paradas de preto").toBeGreaterThan(1);
    const base = Math.max(...alfas);
    const v = contraste(token("claro", "sobre-imagem"), pretoSobre(base, "#FFFFFF"));
    expect(v, `a base da rampa deu ${v} sobre capa branca`).toBeGreaterThanOrEqual(4.5);
  });

  it("e o meio dela também, que é onde a segunda linha cai", () => {
    const alfas = [...rampa[1].matchAll(/rgba\(0,\s*0,\s*0,\s*([\d.]+)\)/g)]
      .map((m) => Number(m[1]))
      .sort((a, b) => b - a);
    const meio = alfas[1];
    const v = contraste(token("claro", "sobre-imagem"), pretoSobre(meio, "#FFFFFF"));
    expect(v, `o meio da rampa deu ${v} sobre capa branca`).toBeGreaterThanOrEqual(4.5);
  });
});

// ---------- a escala é uma curva, e não uma escada ----------
// O ponto do `clamp` aqui não é elegância: é que uma escada por `@media`
// obriga a lembrar de TODOS os degraus a cada ajuste, e foi assim que o
// `.masthead h1` acabou com três definições para um tamanho só.
describe("a escala tipográfica não tem degrau", () => {
  for (const nome of ["txt-display", "txt-secao", "txt-corpo", "txt-meta"]) {
    it(`--${nome} é um clamp`, () => {
      expect(blocos.claro).toMatch(new RegExp(`--${nome}:\\s*clamp\\(`));
    });

    it(`--${nome} não é redefinido por @media`, () => {
      const dentro = REGRAS.filter((r) => r.contexto && new RegExp(`--${nome}:`).test(r.corpo)).map(
        (r) => `${r.contexto} ${r.sel}`
      );
      expect(dentro, `--${nome} voltou a virar escada`).toEqual([]);
    });
  }

  it("o teto do display cabe na primeira dobra de um telefone", () => {
    // `clamp(min, preferido, max)` — a 320px o mínimo é quem manda, e é
    // ele que decide se o título come a tela do telefone.
    const m = blocos.claro.match(/--txt-display:\s*clamp\(([\d.]+)rem/);
    expect(m, "sumiu o piso do display").toBeTruthy();
    expect(Number(m[1]), "o título voltou a nascer grande demais no telefone").toBeLessThanOrEqual(
      2
    );
  });
});

describe("as durações do movimento cabem no teto declarado", () => {
  for (const [nome, teto] of [
    ["dur-curta", 180],
    ["dur-media", 280],
  ]) {
    it(`--${nome} fica dentro de ${teto}ms`, () => {
      const m = blocos.claro.match(new RegExp(`--${nome}:\\s*(\\d+)ms`));
      expect(m, `sumiu --${nome}`).toBeTruthy();
      // O limite do documento de trabalho é 120–280ms. Passar disso é
      // movimento que a pessoa espera terminar, e é o que transforma
      // acabamento em atraso.
      expect(Number(m[1])).toBeLessThanOrEqual(teto);
      expect(Number(m[1])).toBeGreaterThanOrEqual(120);
    });
  }

  it("quem pediu menos movimento continua desligando as duas", () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*\s*\{[^}]*transition:\s*none\s*!important/
    );
  });
});
