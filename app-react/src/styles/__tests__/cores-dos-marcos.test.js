import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NIVEL_MAXIMO } from "../../lib/marcos";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- as cores dos marcos ----------
// Pedido do usuário: cor própria por degrau, e não variação de
// tonalidade do vermelho. Os matizes contam uma história de temperatura
// — chama fria é vermelha, quente é laranja, depois amarela, e a mais
// quente puxa para o azul.
//
// Este arquivo existe porque o teste de aparência que já havia compara
// NOMES de token. Dois tokens com o mesmo valor passariam por ele — e
// foi exatamente esse buraco (dois níveis idênticos) que escapou uma vez.
// Aqui os VALORES são lidos e medidos.

const luminancia = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const canais = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
};

const contraste = (a, b) => {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return +((claro + 0.05) / (escuro + 0.05)).toFixed(2);
};

// "redmean": aproximação barata da diferença que o olho percebe, melhor
// que distância euclidiana crua em RGB e sem precisar de biblioteca.
const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const distancia = (a, b) => {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.round(
    Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db)
  );
};

// Os três blocos de tema, como no contraste-acento.test.js: o claro, o do
// `prefers-color-scheme: dark` e o do `[data-theme="dark"]`.
const blocos = {
  claro: css.slice(0, css.indexOf("@media (prefers-color-scheme: dark)")),
  automatico: (() => {
    const i = css.indexOf("@media (prefers-color-scheme: dark)");
    return css.slice(i, css.indexOf('[data-theme="dark"]', i));
  })(),
  escolhido: css.slice(css.indexOf('[data-theme="dark"]')),
};

const token = (bloco, nome) => {
  const m = blocos[bloco].match(new RegExp(`--${nome}:\\s*(#[0-9A-Fa-f]{6})`));
  return m && m[1];
};

const NIVEIS = Array.from({ length: NIVEL_MAXIMO }, (_, i) => i + 1);

// O selo fica sobre `--surface`, que é branco no claro e #241F19 no
// escuro. É contra ESSE fundo que a cor precisa se sustentar.
const FUNDO = { claro: "#FFFFFF", automatico: "#241F19", escolhido: "#241F19" };

describe("cada marco tem cor própria em todos os temas", () => {
  it("os oito tokens existem nos três blocos", () => {
    const faltando = [];
    for (const bloco of Object.keys(blocos))
      for (const n of NIVEIS) if (!token(bloco, `marco-${n}`)) faltando.push(`${bloco}/marco-${n}`);
    expect(faltando).toEqual([]);
  });

  // Os dois blocos escuros descrevem o MESMO tema: divergir daria uma
  // tela para quem escolhe no botão e outra para quem deixa no automático.
  it("os dois blocos escuros combinam", () => {
    for (const n of NIVEIS)
      expect(token("automatico", `marco-${n}`), `marco-${n}`).toBe(
        token("escolhido", `marco-${n}`)
      );
    // e são DIFERENTES do claro, senão não haveria duas paletas
    const iguais = NIVEIS.filter(
      (n) => token("claro", `marco-${n}`) === token("escolhido", `marco-${n}`)
    );
    expect(iguais, "a paleta escura virou cópia da clara").toEqual([]);
  });
});

// A chama é elemento gráfico: o mínimo do WCAG (1.4.11) é 3:1. Os valores
// foram calculados para cair entre 4.5 e 7.5 — folga sobre o mínimo sem
// virar carvão.
describe("toda cor se sustenta sobre o fundo do selo", () => {
  for (const bloco of ["claro", "escolhido"]) {
    it(`no tema ${bloco === "claro" ? "claro" : "escuro"}, nenhuma some no fundo`, () => {
      const fracos = NIVEIS.map((n) => ({
        n,
        c: contraste(token(bloco, `marco-${n}`), FUNDO[bloco]),
      }))
        .filter((x) => x.c < 3)
        .map((x) => `marco-${x.n} deu ${x.c}`);
      expect(fracos).toEqual([]);
    });
  }
});

// ---------- e cada degrau tem de PARECER outro ----------
// A lição que este projeto já pagou uma vez: dois níveis com a mesma
// aparência passaram por todos os testes, porque ninguém comparava o que
// aparece. Aqui a comparação é entre os valores, degrau a degrau.
describe("nenhum degrau é confundível com o vizinho", () => {
  const MINIMO = 60;
  for (const bloco of ["claro", "escolhido"]) {
    it(`no tema ${bloco === "claro" ? "claro" : "escuro"}, vizinhos são distinguíveis`, () => {
      const perto = [];
      for (let n = 2; n <= NIVEL_MAXIMO; n++) {
        const d = distancia(token(bloco, `marco-${n - 1}`), token(bloco, `marco-${n}`));
        if (d < MINIMO) perto.push(`marco-${n - 1} e marco-${n} distam ${d}`);
      }
      expect(perto, `mínimo ${MINIMO}`).toEqual([]);
    });
  }

  // Nenhuma cor pode repetir dentro da mesma paleta, mesmo em degraus
  // não vizinhos: o primeiro e o quinto iguais confundiriam do mesmo jeito.
  it("não há cor repetida na mesma paleta", () => {
    for (const bloco of ["claro", "escolhido"]) {
      const cores = NIVEIS.map((n) => token(bloco, `marco-${n}`));
      expect(new Set(cores).size, `${bloco}: ${cores.join(" ")}`).toBe(NIVEL_MAXIMO);
    }
  });

  // O nível 0 (menos de 10 dias) é a chama vermelha de sempre. Se um
  // marco nascesse igual a ela, o primeiro degrau não mudaria nada — que
  // foi o defeito da primeira versão.
  it("nenhum marco é o vermelho do nível 0", () => {
    for (const bloco of ["claro", "escolhido"]) {
      const vermelho = token(bloco, "red");
      expect(vermelho, `--red não encontrado no bloco ${bloco}`).toBeTruthy();
      const colididos = NIVEIS.filter(
        (n) => distancia(token(bloco, `marco-${n}`), vermelho) < MINIMO
      );
      expect(colididos, `${bloco}: marcos indistinguíveis do vermelho base`).toEqual([]);
    }
  });
});
