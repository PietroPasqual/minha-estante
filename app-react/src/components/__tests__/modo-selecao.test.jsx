import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Card from "../Card";
import GuiaModal from "../../features/guia/GuiaModal";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

const obra = {
  id: "1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: 20,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
};

beforeEach(() =>
  useStore.setState({ obras: [obra], selecionadas: [], user: { id: "u1" }, toast: null })
);
afterEach(cleanup);

// ---------- o card promete o que já não faz ----------
// O `onClickCapture` intercepta o clique antes de ele chegar em qualquer
// botão de dentro, então no modo de seleção o +, o ★, o lápis e a
// lixeira já não faziam nada. O CSS não sabia disso: eles continuavam
// acendendo no hover, com o cursor de botão.
describe("no modo de seleção o card é um alvo só", () => {
  it("sem seleção, a marca não existe", () => {
    render(<Card obra={obra} />);
    expect(document.querySelector(".card.modo-selecao")).toBe(null);
  });

  it("com alguma obra marcada, todo card ganha a marca", () => {
    useStore.setState({ selecionadas: ["outra"] });
    render(<Card obra={obra} />);
    expect(document.querySelector(".card.modo-selecao")).toBeTruthy();
  });

  // ---------- por que este teste lê o CSS ----------
  // O efeito é `pointer-events: none`, e o jsdom não aplica CSS: um
  // `fireEvent.click` no botão continua chegando lá, com ou sem a regra.
  // Testar por clique daria verde nos dois casos — passaria vazio.
  //
  // Então a conferência é a mesma do status-css: ler o arquivo e exigir
  // que a regra cubra as famílias que existem dentro do card. O que ela
  // NÃO prova é a aparência; isso foi medido no Chromium a 360px.
  it("a regra desliga o ponteiro nas quatro famílias de controle", () => {
    for (const alvo of ["button", "select", "a", "input"]) {
      expect(css, `faltou .card.modo-selecao ${alvo}`).toContain(`.card.modo-selecao ${alvo}`);
    }
    const bloco = css.slice(css.indexOf(".card.modo-selecao button"));
    expect(bloco.slice(0, bloco.indexOf("}"))).toContain("pointer-events: none");
  });

  it("o card inteiro vira alvo de clique", () => {
    expect(css).toMatch(/\.card\.modo-selecao \{[^}]*cursor: pointer/);
  });
});

// ---------- o guia tem 25 verbetes ----------
// A 360px a saída ficava no fim de uma rolagem longa, e o "Entendi" é o
// que a pessoa procura (o arrastar-para-baixo existe, mas não se anuncia).
describe("o guia prende a saída no rodapé", () => {
  it("as ações do guia pedem o rodapé preso", () => {
    render(<GuiaModal />);
    const acoes = document.querySelector(".modal-actions");
    expect(acoes.className).toContain("fixa");
    expect(acoes.textContent).toMatch(/entendi/i);
  });

  it("o rodapé preso é sticky, e não fixed", () => {
    const bloco = css.slice(css.indexOf(".modal-actions.fixa"));
    const corpo = bloco.slice(0, bloco.indexOf("}"));
    // `fixed` sairia do modal e ficaria colado na janela, atravessando o
    // sheet no celular — o contêiner de rolagem é o próprio `.modal`
    expect(corpo).toContain("position: sticky");
    expect(corpo).toContain("bottom: 0");
  });
});

// ---------- o padding lateral do modal tem três valores ----------
// 26 / 16 / 14, em três blocos. Quem precisa sangrar até a borda (a alça
// do topo, o rodapé preso) precisa do negativo desse número — e eram
// três cópias escritas à mão, que precisavam ser mantidas em sincronia.
// Este teste existe para não nascer a quarta.
//
// Eram QUATRO, e um deles era mentira: o bloco `@media (max-width:559px)`
// tinha dois `.modal` declarando padding, e o de baixo (`16px`) vencia o
// de cima (`20px`) por ordem. Medido a 430px: saía 20px de respiro, o que
// só a regra de baixo explica. Este comentário e o número abaixo
// descreviam um valor que nunca chegou à tela.
//
// Quem acusou foi o src/styles/__tests__/declaracao-morta.test.js, que
// varre o arquivo inteiro atrás desse padrão.
describe("quem sangra até a borda pede a variável", () => {
  // Cada `.modal { ... }` que define `padding` precisa definir também o
  // `--modal-pad`, senão a variável fica com o valor do bloco anterior e
  // a sangria passa do ponto — que é exatamente o defeito silencioso.
  const blocosDoModal = [...css.matchAll(/\.modal \{([^}]*)\}/g)].map((m) => m[1]);

  it("todo bloco do modal que muda o padding também declara --modal-pad", () => {
    const semVariavel = blocosDoModal.filter(
      (b) => /(^|[\s;])padding:/.test(b) && !b.includes("--modal-pad:")
    );
    expect(semVariavel).toEqual([]);
  });

  it("são 3 blocos declarando o padding do modal", () => {
    expect(blocosDoModal.filter((b) => b.includes("--modal-pad:"))).toHaveLength(3);
  });

  for (const [nome, seletor] of [
    ["a alça do topo", ".modal-alca {"],
    ["o rodapé preso", ".modal-actions.fixa {"],
  ]) {
    it(`${nome} sangra pela variável, não por um número`, () => {
      const bloco = css.slice(css.indexOf(seletor));
      const corpo = bloco.slice(0, bloco.indexOf("}"));
      const margem = corpo.match(/margin:([^;]*);/)[1];
      expect(margem).toContain("var(--modal-pad)");
      expect(margem, `${nome} voltou a escrever o número à mão`).not.toMatch(/-\d+px/);
    });
  }
});
