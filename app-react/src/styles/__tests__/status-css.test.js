import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { STATUS } from "../../lib/helpers";

// ---------- Todo status precisa de cor ----------
// Acrescentar uma chave em STATUS faz a aba, o <select> do card, a faixa
// lateral e os chips aparecerem sozinhos — mas SEM COR, porque o CSS
// enumera os status um a um, em seis lugares.
//
// Eram sete: a coluna do quadro (`.kb-head`) saiu da lista quando o
// quadro foi removido do app.
//
// O estrago não é estético. `.status-select` pinta o texto com
// `--sobre-acento`, que no tema claro é branco: sem a regra de fundo, o
// rótulo do status vira texto branco no papel claro — invisível. Foi o
// que aconteceu ao criar `em_pausa` (o texto ainda era `#fff` escrito à
// mão), e só apareceu medindo a tela.
//
// Este teste lê o CSS de verdade. É grosseiro de propósito: qualquer
// coisa mais esperta não pegaria o caso que importa.
// caminho a partir da raiz do projeto: em jsdom, o import.meta.url
// do vitest não é um endereço de arquivo
const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

const FAMILIAS = [
  { nome: "aba ativa", selo: (k) => `.tab.active[data-tab="${k}"]` },
  { nome: "faixa do card", selo: (k) => `.card.st-${k}::before` },
  { nome: "pílula de status", selo: (k) => `.status-select.${k}` },
  { nome: "chip do formulário", selo: (k) => `.chip.on.c-${k}` },
  { nome: "lista compacta", selo: (k) => `.lc-status.${k}` },
  { nome: "grade", selo: (k) => `.tile.st-${k}::before` },
];

describe("cada status tem cor em todas as telas", () => {
  for (const { nome, selo } of FAMILIAS) {
    it(nome, () => {
      for (const k of Object.keys(STATUS)) {
        expect(css, `faltou ${selo(k)} — o status "${k}" fica sem cor na ${nome}`).toContain(
          selo(k)
        );
      }
    });
  }

  // A pílula é a que machuca: texto branco fixo, então sem fundo o
  // rótulo some no tema claro.
  it("a pílula de status nunca fica sem fundo", () => {
    for (const k of Object.keys(STATUS)) {
      const regra = css.split("\n").find((l) => l.includes(`.status-select.${k}`));
      expect(regra, `sem regra para ${k}`).toBeTruthy();
      expect(regra, `a regra de ${k} não define background`).toMatch(/background:/);
    }
  });
});

// ---------- a trava é um cadeado, não um rótulo apagado ----------
// A pílula de quem chegou ao fim ("Finalizado", com o cadeado) tinha
// `opacity: 0.62`, de antes de o cadeado existir. A opacidade apagava o
// fundo E o texto: 2.39 de contraste no tema claro e 1.93 no escuro —
// lia como defeito, e não como trava. O cadeado e a seta que some já
// dizem que não dá para trocar dali, sem custar a leitura.
describe("a pílula travada continua legível", () => {
  it("não apaga a pílula com opacidade", () => {
    const linha = css.split("\n").find((l) => l.includes(".status-select:disabled"));
    expect(linha, "a regra da pílula travada sumiu").toBeTruthy();
    expect(linha, "a opacidade voltou: o rótulo do status travado fica ilegível").not.toMatch(
      /opacity/
    );
  });
});
