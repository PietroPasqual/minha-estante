import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const regras = analisarCss(css);
const de = (seletor) => regras.filter((r) => r.sel === seletor);

// ---------- o PC tinha MENOS navegação permanente que o celular ----------
// No celular há duas: o `.bottom-nav` fixo e o cabeçalho que gruda. No PC
// não havia nenhuma — os caminhos para Estante, Social e Perfil moram no
// `.masthead`, e ele rolava para fora da tela.
//
// O conserto é `position: sticky` com `top` negativo: o título sobe e
// sai, a linha do usuário para. Medido no Chromium, rolando 1200px:
//
//   nome curto        900px..2000px   faixa presa  64px   linha inteira
//   nome de 47 letras 1024px          faixa presa 104px   linha inteira
//   nome de 47 letras 1440px          faixa presa 109px   linha inteira
//   nome de 47 letras  560px          faixa presa 121px   linha inteira
//
// A faixa varia porque a linha do usuário quebra em duas com nome
// comprido. O que NÃO varia é o que fica acima dela, e é por isso que é
// esse o número escrito no CSS.
//
// ---------- e depois o corte subiu 12px ----------
// Pedido do dono, com foto: a faixa ficava "colada" no alto. Remedido a
// 1440px nos dois temas, com a página rolada: a linha do usuário parava
// em y=0 e o selo em y=-1 — encostado no topo da janela e cortado em um
// pixel —, enquanto abaixo dela sobravam 29px.
//
// O corte passou de 122px para 110px, e agora cai DENTRO da margem de
// 14px que a `.user-row` já tinha: 12px viram ar, 2px ficam de folga
// para a régua vermelha do título não aparecer como um toco. Medido
// depois: ar de 12px acima da linha, selo em y=11, faixa de 76px.
// Revelar 24px em vez de 12 traz a régua junto — foi o que a captura
// mostrou na primeira tentativa.
//
// Os casos de nome comprido crescem os mesmos 12px, porque só o corte
// mudou: 116, 121 e 133px. O cabeçalho em repouso continua com 186px —
// o ar saiu de uma margem que já existia, não de altura nova.
//
// Na conversa em tela cheia a janela não rola, então o `sticky` fica
// inerte e nada muda: conferido a 390, 1024 e 1440px — rolagem da janela
// 0px, painel de mensagens rolando por dentro, conversa não cortada.

const PRESO = "#app-view > .masthead";

describe("o cabeçalho fica preso no PC", () => {
  it("a regra que prende está sob um piso de largura", () => {
    const presas = de(PRESO).filter((r) => /position:\s*sticky/.test(r.corpo));
    const noPc = presas.filter((r) => /min-width/.test(r.contexto));
    expect(noPc.length, "sumiu o cabeçalho preso do PC").toBeGreaterThan(0);
  });

  // ---------- e não prende os cabeçalhos que não têm linha de usuário ----------
  // Cinco telas desenham um `.masthead`. Três têm a linha do usuário (o
  // app, a estante pública e a lista pública, todas dentro de
  // `#app-view`); a entrada e a apresentação têm só o título, e medem
  // 137px. Com a regra solta, o `top: -122px` deixava uma tira preta de
  // 15px grudada no alto da tela de login — medido a 1024 e a 1440px.
  it("a regra é escopada ao `#app-view`, e não a todo `.masthead`", () => {
    const soltas = de(".masthead").filter(
      (r) => /position:\s*sticky/.test(r.corpo) && /min-width/.test(r.contexto)
    );
    expect(
      soltas,
      "a entrada e a apresentação não têm linha de usuário: prendê-las deixa uma tira preta"
    ).toHaveLength(0);
  });

  it("ela prende pela faixa de baixo, e não pelo cabeçalho inteiro", () => {
    // `top: 0` grudaria os 186px inteiros — 21% de uma janela de 900px,
    // para sempre, em toda tela do app.
    const noPc = de(PRESO).filter(
      (r) => /position:\s*sticky/.test(r.corpo) && /min-width/.test(r.contexto)
    );
    for (const r of noPc) {
      const top = r.corpo.match(/top:\s*([^;]+)/);
      expect(top, "a regra do PC precisa dizer onde o cabeçalho para").toBeTruthy();
      expect(top[1]).toMatch(/-|calc/);
      expect(top[1].trim()).not.toBe("0");
    }
  });

  it("a regra base continua sem prender nada", () => {
    // Ela alcança o celular, que tem a sua própria (no bloco de 559px).
    const base = de(".masthead").filter((r) => !r.contexto && /position:/.test(r.corpo));
    expect(base).toHaveLength(1);
    expect(base[0].corpo).toMatch(/position:\s*relative/);
  });

  it("o celular continua com o cabeçalho que recolhe ao rolar", () => {
    const noCelular = de(".masthead").filter((r) => /max-width:\s*559px/.test(r.contexto));
    expect(noCelular.length, "sumiu o cabeçalho grudado do celular").toBeGreaterThan(0);
    expect(noCelular.some((r) => /position:\s*sticky/.test(r.corpo))).toBe(true);
    expect(de(".masthead.recolhido").length).toBeGreaterThan(0);
  });
});

// ---------- duas coisas grudadas brigam pelo mesmo topo ----------
// A `.tabs` era `sticky` em `top: 0` no PC. Com o cabeçalho preso por
// cima, ela teria de descer exatamente a altura da faixa — e a altura da
// faixa depende do tamanho do nome da pessoa. Medido: com nome comprido,
// as abas presas em 64px ficam POR BAIXO do cabeçalho, a 1024 e a 1440.
//
// A resposta é a mesma que o celular já dava para o mesmo conflito.
describe("com o cabeçalho preso, as abas rolam junto com a página", () => {
  it("no PC a `.tabs` deixa de grudar", () => {
    const soltas = de(".tabs").filter(
      (r) => /min-width/.test(r.contexto) && /position:\s*static/.test(r.corpo)
    );
    expect(soltas.length, "as abas voltaram a grudar no PC — elas brigam com o cabeçalho").toBe(1);
  });

  it("no celular ela já era solta, pelo mesmo motivo", () => {
    const noCelular = de(".tabs").filter((r) => /max-width:\s*559px/.test(r.contexto));
    expect(noCelular.some((r) => /position:\s*static/.test(r.corpo))).toBe(true);
  });

  // O cabeçalho vem ANTES da `.tabs` no DOM: empatando no `z-index`, a
  // `.tabs` ganharia e passaria por cima da faixa.
  it("o cabeçalho pinta por cima do que gruda depois dele", () => {
    const noPc = de("#app-view > .masthead").filter(
      (r) => /position:\s*sticky/.test(r.corpo) && /min-width/.test(r.contexto)
    );
    for (const r of noPc) expect(r.corpo).toMatch(/z-index:[^;]*--z-tabs/);
  });
});
