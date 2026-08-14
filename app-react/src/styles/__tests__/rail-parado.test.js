import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
const corpoDe = (sel, filtro = () => true) => {
  const r = REGRAS.filter((x) => x.sel === sel).find(filtro);
  return r ? r.corpo : null;
};

// ---------- recolher a tira não pode mexer na página ----------
// A largura da tira e o espaço que o layout guarda para ela eram a MESMA
// variável, e recolher mudava o recuo do `#app-view` junto — o que movia
// o cabeçalho e a coluna de cards. Medido no Chromium, com o DOM real da
// casca, nos dois estados:
//
//   janela 1200px → a coluna ia de 1000px para 1080px, e o cabeçalho
//                   andava 108px para a esquerda;
//   janela 1240px → esticava 40px, andava 88px;
//   1280px para cima → não esticava, mas ainda andava 68px.
//
// São duas causas. O esticão só existe abaixo de 1280px, porque com a
// tira aberta a coluna nem alcança o `max-width` de 1080px. O escorregão
// existe em toda largura, porque a coluna é `margin: 0 auto` dentro de
// uma caixa cujo recuo mudava.
//
// A separação em `--rail-largura` (o tamanho da tira) e `--rail-reserva`
// (o espaço guardado, constante) zera os dois. Este arquivo existe
// porque a volta do defeito é uma linha: basta alguém redefinir a
// reserva junto com a largura, achando que são a mesma coisa — e nada
// quebra, nenhum teste de render cai, a página só volta a pular.
describe("a reserva do rail é constante", () => {
  const DENTRO = "@media (min-width: 1200px)";

  it("o layout guarda espaço pela reserva, não pela largura da tira", () => {
    const app = corpoDe("#app-view.com-rail", (r) => r.contexto.includes(DENTRO));
    expect(app, "a regra do recuo sumiu").toBeTruthy();
    expect(app).toContain("var(--rail-reserva)");
    expect(app, "o recuo voltou a seguir a tira").not.toContain("var(--rail-largura)");
  });

  // ---------- o cabeçalho não tem regra própria de recuo ----------
  // Ele tinha: uma sangria que o levava à borda da janela para atravessar
  // por cima do rail, mais um recuo igual que devolvia o conteúdo ao
  // lugar. Saiu quando as duas regiões passaram a ficar lado a lado (ver
  // rail-no-pc.test.js).
  //
  // O que este teste guarda é a consequência para ESTE arquivo: com a
  // regra fora, o cabeçalho herda o recuo do `#app-view.com-rail` — que
  // o teste acima já prende na reserva. Uma regra nova aqui, lendo a
  // LARGURA, traria o escorregão de volta só para o cabeçalho, e a
  // página voltaria a se mexer ao recolher a tira.
  it("o cabeçalho segue o recuo do ancestral, sem regra própria", () => {
    // `\.masthead$` e não `\.masthead` solto: a regra é sobre a CAIXA do
    // cabeçalho. `#auth-view .masthead h1 .bar` centraliza a régua do
    // título da tela de login com `margin-left: auto`, e não tem nada a
    // ver com o recuo da coluna.
    const proprias = REGRAS.filter(
      (r) => /\.masthead\s*$/.test(r.sel) && /(margin|padding)-left:/.test(r.corpo)
    ).map((r) => r.sel);
    expect(proprias, "o cabeçalho voltou a ter recuo próprio").toEqual([]);
  });

  it("só a tira usa a largura da tira", () => {
    const rail = corpoDe(".rail", (r) => r.contexto.includes(DENTRO));
    expect(rail, "a regra da tira sumiu").toBeTruthy();
    expect(rail).toContain("width: var(--rail-largura)");
  });

  // ---------- o guarda que importa ----------
  // Recolher pode redefinir a LARGURA à vontade. Redefinir a RESERVA é o
  // que traz o defeito de volta, e é o erro natural de quem olhar as
  // duas variáveis e achar que são sinônimo.
  it("nada redefine a reserva fora do valor único", () => {
    const definem = REGRAS.filter((r) => /--rail-reserva:/.test(r.corpo)).map((r) => r.sel);
    expect(
      definem.length,
      "a varredura não achou a reserva: o teste passaria vazio"
    ).toBeGreaterThan(0);
    expect(definem, "a reserva é constante: só o `:root` pode defini-la").toEqual([":root"]);
  });

  // Os dois flutuantes são `position: fixed` e se posicionam pela
  // janela: se seguirem a tira, eles viram a única coisa que se mexe na
  // tela — o oposto do que se quis.
  it("os flutuantes não seguem a tira", () => {
    const seguem = REGRAS.filter(
      (r) => /\.(to-top|toast)\b/.test(r.sel) && r.corpo.includes("var(--rail-largura)")
    ).map((r) => r.sel);
    expect(seguem).toEqual([]);
  });
});
