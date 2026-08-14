import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const regras = analisarCss(css);
const de = (seletor) => regras.filter((r) => r.sel === seletor);

// ---------- o modo compacto virou tabela, e só no PC ----------
// A linha ganhou DUAS colunas novas no JSX (nota e "atualizado em") e um
// cabeçalho ordenável. Elementos novos no JSX existem no DOM em toda
// largura — no celular inclusive. O que os segura fora de lá é uma
// declaração de `display` na regra base do CSS, e nada mais.
//
// É exatamente o risco que o documento chama de "elemento novo solto no
// DOM aparece no celular no dia em que uma regra de CSS mudar de lugar".
// Este arquivo é o que faz esse dia dar teste vermelho.
//
// Os testes de componente não pegam isto: em jsdom não existe layout,
// então lá as colunas aparecem sempre. Ver compacto-tabela.test.jsx.
//
// Medido no Chromium, com o DOM real da estante:
//
//    390px  cabeçalho não · nota não · quando não
//    800px  cabeçalho não · nota não · quando não
//   1024px  cabeçalho não · nota não · quando não
//   1200px  cabeçalho sim · nota sim · quando sim · colunas alinhadas
//   1440px  cabeçalho sim · nota sim · quando sim · colunas alinhadas
//   2000px  cabeçalho sim · nota sim · quando sim · colunas alinhadas

describe("as colunas novas do compacto não alcançam o celular", () => {
  for (const classe of [".lc-head", ".lc-nota", ".lc-quando"]) {
    it(`${classe} nasce escondida na regra base`, () => {
      const base = de(classe).filter((r) => !r.contexto);
      expect(base.length, `${classe} perdeu a regra base que a esconde`).toBeGreaterThan(0);
      // alguma das regras base precisa dizer display: none
      expect(base.some((r) => /display:\s*none/.test(r.corpo))).toBe(true);
    });

    it(`${classe} só é mostrada dentro de um piso de largura`, () => {
      const mostra = de(classe).filter((r) => /display:\s*(block|grid|flex)/.test(r.corpo));
      for (const r of mostra) expect(r.contexto).toMatch(/min-width/);
    });
  }

  // A grade só pode existir acima do piso: no celular a linha é o flex
  // de sempre, e virar grade lá estouraria a largura da tela com seis
  // colunas de tamanho fixo.
  it("a `.lc-row` só vira grade acima de um piso de largura", () => {
    const grades = de(".lc-row").filter((r) => /display:\s*grid/.test(r.corpo));
    expect(grades.length, "sumiu a grade da tabela do PC").toBeGreaterThan(0);
    for (const r of grades) expect(r.contexto).toMatch(/min-width/);
  });

  it("a regra base da `.lc-row` continua sendo flex", () => {
    const base = de(".lc-row").filter((r) => !r.contexto);
    expect(base).toHaveLength(1);
    expect(base[0].corpo).toMatch(/display:\s*flex/);
  });
});

// ---------- e as colunas precisam bater ----------
// O cabeçalho e as linhas são grades INDEPENDENTES: o que as alinha é
// terem o mesmo `grid-template-columns`. Se alguém mexer numa e esquecer
// a outra, a tabela desalinha e nada mais acusa — é o mesmo defeito do
// `.container` com o `.masthead-inner` (ver coluna-unica.test.js), e a
// trava aqui é a mesma: os dois seletores têm de aparecer JUNTOS.
describe("o cabeçalho e as linhas usam a mesma lista de colunas", () => {
  it("`.lc-head` e `.lc-row` declaram as colunas na mesma regra", () => {
    expect(css).toMatch(/\.lc-head,\s*\.lc-row\s*\{[^}]*grid-template-columns:/);
  });

  it("nenhuma das duas ganha colunas próprias por fora", () => {
    const sozinhas = regras.filter(
      (r) => (r.sel === ".lc-head" || r.sel === ".lc-row") && /grid-template-columns/.test(r.corpo)
    );
    // as duas entradas são o MESMO bloco `.lc-head, .lc-row { }`, que o
    // analisador registra uma vez por seletor
    expect(sozinhas).toHaveLength(2);
    expect(new Set(sozinhas.map((r) => r.corpo)).size).toBe(1);
  });
});

// ---------- o par mapa/colunas não encosta no gráfico ----------
// O espaço abaixo do título vinha do `margin-bottom: 6px` do próprio
// `.chart-title`. Mas o par de botões é MAIS ALTO que o título mais essa
// margem, então quem definia a base da linha era ele — e ele não tem
// margem nenhuma.
//
// Medido no Chromium, nos dois temas, a 390, 900 e 1440px, nas duas
// vistas — doze casos, todos iguais:
//
//   antes   6px abaixo do título,  0px abaixo dos botões
//   depois  16px abaixo do título, 10px abaixo dos botões
//
// Fotografado pelo dono: os botões encostados no mapa e no gráfico.
describe("o cabeçalho do gráfico de 6 meses tem respiro embaixo", () => {
  it("o respiro mora no `.chart-head`", () => {
    const head = de(".chart-head");
    expect(head.length, "sumiu a regra do cabeçalho do gráfico").toBeGreaterThan(0);
    const corpo = head[0].corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
    expect(corpo, "os botões voltam a encostar no gráfico").toMatch(/margin-bottom:\s*[1-9]/);
  });

  // ---------- e NÃO no `.chart-title` ----------
  // O título é usado em catorze lugares (Ano a ano, Seus gêneros, Sua
  // resenha, Por mês…) e só um deles tem o par de botões ao lado. Pôr o
  // respiro nele empurraria todos os outros gráficos do app para
  // resolver um caso.
  it("o título continua com a margem que sempre teve", () => {
    const titulo = de(".chart-title")[0];
    expect(titulo, "sumiu a regra do título").toBeTruthy();
    const corpo = titulo.corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
    expect(corpo, "o respiro foi parar no título e mexeu nos outros gráficos").toMatch(
      /margin:\s*16px 0 6px/
    );
  });
});
