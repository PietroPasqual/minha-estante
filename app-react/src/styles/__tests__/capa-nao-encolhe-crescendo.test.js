import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

const REGRAS = analisarCss(cssDaEstante());
const regrasDaGrade = REGRAS.filter(
  (r) => r.sel === ".grade" && /grid-template-columns/.test(r.corpo)
);

const colunasDe = (corpo) => (corpo.match(/grid-template-columns:\s*([^;]+)/) || [])[1]?.trim();
const vaoDe = (corpo) => {
  const m = corpo.match(/gap:\s*(\d+)px/);
  return m ? Number(m[1]) : null;
};

// ---------- a largura do container, medida e não recalculada ----------
// Ela sai de `--pad-lat` (três faixas), `--max-conteudo` (um `clamp`
// de três termos), do teto maior acima de 1600 e da reserva do rail
// acima de 1200. Refazer essa cascata aqui seria escrever o CSS uma
// segunda vez em JavaScript — e um teste que reimplementa o que testa
// concorda consigo mesmo, não com o navegador.
//
// Então o container vem MEDIDO, no Chromium, com a estante real em modo
// grade. O que o teste calcula a partir do CSS é a única coisa que o
// item mexe: quantas colunas o template dá e que tile sobra.
//
// Se as regras de container mudarem, estes números envelhecem em
// silêncio — por isso a medição está datada e o harness que a produziu
// está no repositório (`docs/web/telas/varredura.mjs` é o vizinho dela).
const CONTAINER = [
  { janela: 320, container: 300 },
  { janela: 360, container: 340 },
  { janela: 412, container: 388 },
  { janela: 559, container: 535 },
  { janela: 560, container: 528 },
  { janela: 600, container: 568 },
  { janela: 640, container: 608 },
  { janela: 700, container: 668 },
  { janela: 768, container: 736 },
  { janela: 900, container: 836 },
  { janela: 1024, container: 900 },
  { janela: 1200, container: 968 },
  { janela: 1440, container: 1117 },
  { janela: 1920, container: 1384 },
  { janela: 2560, container: 1384 },
];

// `.tile` é `border-box` com 2.5px de borda e 7px de respiro de cada
// lado: a capa mede o tile menos 19px. A constante não entra nas contas
// abaixo (comparar tiles evita o arredondamento de meio pixel), e está
// aqui porque é ela que traduz "tile" em "capa" na hora de ler.
const CAPA_DENTRO_DO_TILE = 19;

const regraPara = (janela) => {
  // A última regra que casa vence, e é assim que a cascata resolve: a de
  // `min-width: 560px` vem depois da base.
  let escolhida = null;
  for (const r of regrasDaGrade) {
    const min = (r.contexto.match(/min-width:\s*(\d+)px/) || [])[1];
    const max = (r.contexto.match(/max-width:\s*(\d+)px/) || [])[1];
    if (min && janela < Number(min)) continue;
    if (max && janela > Number(max)) continue;
    escolhida = r;
  }
  return escolhida;
};

const medir = (janela, container) => {
  const r = regraPara(janela);
  const template = colunasDe(r.corpo);
  const vao = vaoDe(r.corpo) ?? vaoDe(regrasDaGrade[0].corpo);
  const fixas = template.match(/repeat\((\d+),/);
  const piso = template.match(/minmax\((\d+)px/);
  const colunas = fixas
    ? Number(fixas[1])
    : // `auto-fill` cabe o máximo de faixas de `piso` com `vao` entre elas
      Math.max(1, Math.floor((container + vao) / (Number(piso[1]) + vao)));
  const tile = (container - vao * (colunas - 1)) / colunas;
  return { janela, colunas, tile: Math.round(tile), capa: Math.round(tile) - CAPA_DENTRO_DO_TILE };
};

const TABELA = CONTAINER.map(({ janela, container }) => medir(janela, container));

// ---------- o degrau que este arquivo existe para prender ----------
// O piso do `auto-fill` era 160px, escolhido olhando 1024, 1440 e 1920 —
// e nunca olhado na largura em que ele ENTRA. Medido: a 559 são duas
// colunas de 263px de tile; a 560 eram três de 167. A janela crescia um
// pixel e a capa caía 40%.
describe("a grade não tem degrau na entrada da faixa de 560", () => {
  const em = (j) => TABELA.find((t) => t.janela === j);

  it("559 e 560 dão o mesmo número de colunas", () => {
    expect(em(559).colunas, "a 559 a grade deixou de ser de duas colunas").toBe(2);
    expect(
      em(560).colunas,
      "a 560 a grade voltou a acrescentar coluna, e a capa cai um terço num pixel"
    ).toBe(2);
  });

  // O que sobra de queda ali não é de coluna: é o `--pad-lat` (12 → 16) e
  // o vão (12 → 14) trocando na mesma fronteira, e os dois são tokens
  // globais que este item não mexe. Doze pixels de tile, ~3%.
  it("o que resta de queda em 560 é respiro, não coluna", () => {
    const queda = 1 - em(560).tile / em(559).tile;
    expect(queda).toBeLessThan(0.06);
  });
});

// ---------- por que NÃO existe aqui um "a capa nunca diminui" ----------
// Porque é impossível, e a medição prova. Toda troca de n para n+1
// colunas reparte a mesma largura por mais uma faixa: o tile cai pelo
// fator n/(n+1) — 33% na primeira troca, 20% na segunda, 17% na
// terceira. Nenhum piso muda isso; pisos diferentes só mudam ONDE a
// queda cai e quão grande é a capa dos dois lados dela.
//
// Medido nos quatro candidatos, com o mesmo harness:
//
//   piso   queda 559→560   pior queda   menor capa ≥560   colunas a 1920
//    160        −40%          −40%           143px             8
//    190         −3%          −32%           175px             6
//    220         −3%          −29%           214px             5
//    260      quebra: a 560 dá UMA coluna de 510px
//
// Um teste que exigisse monotonia falharia com qualquer um dos quatro, e
// falharia para sempre. O que dá para prender é o que a escolha promete:
// a entrada sem degrau (acima) e a capa nunca virando miniatura (abaixo).
describe("a capa não vira miniatura em nenhuma largura grande", () => {
  const grandes = TABELA.filter((t) => t.janela >= 560);
  const telefone = TABELA.find((t) => t.janela === 412);

  it("a menor capa do PC é maior que a de um telefone de 412px", () => {
    const menor = Math.min(...grandes.map((t) => t.capa));
    // Com o piso em 160 esta asserção era falsa por 30px: a capa a 1920
    // media 143 e a de um telefone de 412 media 173. O comentário do CSS
    // prometia o contrário do que o número dizia.
    expect(menor, `a menor capa da faixa grande caiu para ${menor}px`).toBeGreaterThan(
      telefone.capa
    );
  });

  it("e nenhuma largura grande fica abaixo de 200px de capa", () => {
    for (const t of grandes)
      expect(t.capa, `${t.janela}px devolveu capa de ${t.capa}px`).toBeGreaterThanOrEqual(200);
  });
});

// ---------- o modo grade continua com DUAS regras ----------
// Não é preciosismo: cada regra a mais é uma fronteira a mais, e cada
// fronteira é uma queda de capa. A consolidação da auditoria apagou dois
// usos de breakpoint aqui; um terceiro os traria de volta.
describe("o modo grade não ganhou uma terceira regra", () => {
  it("são duas declarações de coluna, e só duas", () => {
    expect(regrasDaGrade.length).toBe(2);
    expect(regrasDaGrade[0].contexto, "a regra base saiu de dentro de um @media").toBe("");
    expect(regrasDaGrade[1].contexto).toMatch(/min-width:\s*560px/);
  });

  // O piso do `auto-fill` é o número que este item mexeu. Se alguém o
  // baixar de volta, as asserções de cima caem — esta diz qual linha
  // olhar quando isso acontecer.
  it("o piso do `auto-fill` é o medido, e não o antigo", () => {
    expect(colunasDe(regrasDaGrade[1].corpo)).toMatch(/minmax\(220px,\s*1fr\)/);
  });

  // E o piso explícito da regra base continua: é ele que impede a capa
  // de 1200px de arrastar o documento (ver `capa-nao-arrasta-a-pagina`).
  it("a regra base continua com `minmax(0, 1fr)`", () => {
    expect(colunasDe(regrasDaGrade[0].corpo)).toMatch(/minmax\(0,\s*1fr\)/);
  });
});
