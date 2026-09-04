import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

// ---------- movimento é acabamento, e acabamento tem teto ----------
// O app tinha SETE durações diferentes escritas à mão — 0.1s, 0.12s,
// 0.14s, 0.15s, 0.18s, 0.2s, 0.28s —, e a diferença entre 0.12 e 0.14
// não era decisão de ninguém: era o número que estava na mão de quem
// escreveu. Sessenta e cinco declarações passaram a ler `--dur-curta`
// (a resposta ao toque) ou `--dur-media` (a mudança de estado que o olho
// acompanha).
//
// Este arquivo é o que impede a oitava de aparecer. Ele varre TODAS as
// folhas, e não só a global: metade do movimento do app mora nas folhas
// de feature.

const FOLHAS = [
  "src/styles/index.css",
  "src/features/perfil/perfil.css",
  "src/features/social/social.css",
  "src/features/estante/estante.css",
  "src/features/stats/stats.css",
  "src/features/estante/roleta.css",
  "src/features/estante/historico.css",
  "src/features/sessao/sessao.css",
];

const arquivos = FOLHAS.map((caminho) => ({
  caminho,
  css: readFileSync(resolve(process.cwd(), caminho), "utf8"),
}));

// ---------- as duas exceções, nomeadas ----------
// O teto de 280ms vale para RESPOSTA — o botão que afunda, a cor que
// troca, o painel que abre. Estas duas não são resposta a nada: elas são
// o DADO subindo, e a meio segundo ele é acompanhável; a 220ms já acabou
// antes de o olho chegar nele.
//
// A lista é fixa e nomeada de propósito: uma terceira exceção obriga
// alguém a vir aqui e escrever o motivo, em vez de acrescentar 400ms num
// canto e ninguém notar.
const EXCECOES = [".anel-feito", ".meta-fill"];

// Propriedades que o navegador resolve na composição ou na pintura.
// Animar largura, altura, `top` ou margem obriga a refazer LAYOUT a cada
// quadro — e numa lista de 300 obras isso é a diferença entre uma
// transição e um travamento.
const PERMITIDAS = new Set([
  "transform",
  "opacity",
  "color",
  "background",
  "background-color",
  "border-color",
  "box-shadow",
  "filter",
  "stroke-dashoffset",
  // `rotate` é a propriedade independente (a seta do `<select>` girando
  // ao abrir), e não uma função de layout: o navegador a resolve na
  // composição, igual ao `transform`.
  "rotate",
  // A regra global de `prefers-reduced-motion` é `transition: none` —
  // ela DESLIGA movimento, então não tem por que passar pelo filtro que
  // decide o que pode ser animado.
  "none",
]);

// ---------- e as três que animam layout de propósito ----------
// As três têm em comum o mesmo formato: um elemento ISOLADO, cuja caixa
// não empurra nada em volta, e para o qual `transform` não serve.
const LAYOUT_PERMITIDO = {
  ".rail": ["width"],
  ".sessao-painel": ["width", "height", "border-radius"],
  ".meta-fill": ["width"],
};

const declaracoes = () => {
  const achadas = [];
  for (const { caminho, css } of arquivos)
    for (const r of analisarCss(css)) {
      const corpo = r.corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
      const m = corpo.match(/transition:\s*([^;]+)/);
      if (m) achadas.push({ caminho, sel: r.sel, linha: r.linha, valor: m[1].trim() });
    }
  return achadas;
};

describe("toda transição usa a duração declarada do app", () => {
  const todas = declaracoes();

  it("a varredura acha transições nas folhas", () => {
    expect(todas.length, "o teste passaria vazio").toBeGreaterThan(30);
  });

  it("nenhuma escreve a duração à mão", () => {
    const soltas = todas
      .filter((d) => !EXCECOES.includes(d.sel))
      .filter((d) => /\b\d*\.?\d+s\b/.test(d.valor))
      .map((d) => `${d.caminho}:${d.linha} ${d.sel} — ${d.valor}`);
    expect(
      soltas,
      "use `--dur-curta` (resposta ao toque) ou `--dur-media` (estado que o olho acompanha)"
    ).toEqual([]);
  });

  it("as exceções continuam sendo duas, e nomeadas", () => {
    // Se uma delas sumir do CSS, a lista vira letra morta e o teste
    // passa a não guardar nada.
    for (const sel of EXCECOES)
      expect(
        todas.some((d) => d.sel === sel),
        `${sel} sumiu: a exceção não descreve mais nada`
      ).toBe(true);
  });
});

describe("nada anima layout, exceto o que está nomeado", () => {
  it("as propriedades animadas são de composição ou pintura", () => {
    const ruins = [];
    for (const d of declaracoes()) {
      // A primeira palavra de cada parte é a propriedade; o resto é
      // duração e curva.
      const props = d.valor
        .split(",")
        .map((p) => p.trim().split(/\s+/)[0])
        .filter(Boolean);
      for (const prop of props) {
        if (PERMITIDAS.has(prop)) continue;
        if ((LAYOUT_PERMITIDO[d.sel] || []).includes(prop)) continue;
        ruins.push(`${d.caminho}:${d.linha} ${d.sel} anima \`${prop}\``);
      }
    }
    expect(ruins, "animar layout obriga o navegador a refluir a cada quadro").toEqual([]);
  });
});

// ---------- o que roda em laço ----------
// "Nada em loop fora de carregamento" é a regra. As três que sobrevivem
// estão aqui com o motivo, porque duas delas NÃO são carregamento e
// ficaram por decisão:
//
//   brilho      o esqueleto. É carregamento, e é o caso previsto.
//   pulsaFila   a fila de alterações esperando conexão. É carregamento
//               com outro nome: ela some quando a fila esvazia.
//   chama-pulsa a chama da sequência acesa, e só na barra grande. Ela é
//               a comemoração de estar lendo todo dia — a única coisa do
//               app que é PARA puxar o olho. O comentário dela já
//               registra que no cabeçalho ela não pulsa, justamente para
//               não virar distração.
//
// Todas as três param para quem pediu menos movimento.
describe("nada roda em laço, exceto o que está nomeado", () => {
  const EM_LACO = ["brilho", "pulsaFila", "chama-pulsa"];

  it("a lista de laços é a declarada", () => {
    const achados = new Set();
    for (const { css } of arquivos)
      for (const m of css.matchAll(/animation:\s*([\w-]+)[^;]*\binfinite\b/g)) achados.add(m[1]);
    expect([...achados].sort()).toEqual([...EM_LACO].sort());
  });
});

// ---------- quem pediu menos movimento vê o ESTADO, não o caminho ----------
// A regra global desliga `transition` e `animation` em `*`. O que ela NÃO
// pode fazer é esconder a mudança de estado: se a única marca de "aba
// aberta" fosse a animação, quem desligou o movimento ficaria sem saber
// onde está.
describe("movimento reduzido desliga o caminho, não o estado", () => {
  const global = arquivos[0].css;

  it("a regra global existe e alcança tudo", () => {
    expect(global).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*\s*\{[^}]*transition:\s*none\s*!important/
    );
    expect(global).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\*\s*\{[^}]*animation:\s*none\s*!important/
    );
  });

  // Os três estados que o redesenho criou: a marca da navegação de
  // baixo, a do grupo segmentado e o item aberto do rail. Nenhum deles
  // pode depender de animação para ser visto — todos têm cor cheia ou
  // inversão de tinta e papel por baixo.
  it("os estados novos são pintados, e não animados", () => {
    const REGRAS = analisarCss(global);
    const corpo = (sel) => {
      const r = REGRAS.filter((x) => x.sel === sel).find((x) => /background/.test(x.corpo));
      expect(r, `${sel} sumiu`).toBeTruthy();
      return r.corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
    };
    expect(corpo(".bnav-marca")).toMatch(/background:\s*var\(--red\)/);
    expect(corpo(".seg-marca")).toMatch(/background:\s*var\(--ink\)/);
    expect(corpo(".rail-item.ativo")).toMatch(/background:\s*var\(--ink\)/);
  });
});
