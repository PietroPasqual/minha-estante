import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const regras = analisarCss(css);
const de = (seletor) => regras.filter((r) => r.sel === seletor);

// ---------- o rail é o maior risco de vazamento do documento ----------
// Ele é um elemento novo no JSX, dentro do `HomePage.jsx`, que é a
// moldura de TODAS as telas — a do celular inclusive. O que o segura
// fora de lá é uma declaração de `display` na regra base, e nada mais.
//
// Os testes de componente não alcançam isto: em jsdom não existe layout,
// então o rail-nav.test.jsx enxerga o rail em qualquer largura.
//
// Medido no Chromium, com o DOM real do RailNav + Masthead:
//
//    390px  rail escondido   container 0..390     3 botões de nav no cabeçalho
//    800px  rail escondido   container 20..780    3 botões
//   1024px  rail escondido   container 102..922   3 botões
//   1199px  rail escondido   container 190..1010  3 botões
//   1200px  rail 200px       container 200..1200  0 botões
//   1440px  rail 200px       container 280..1360  0 botões
//   2000px  rail 200px       container 440..1760  0 botões
//
// Sem rolagem lateral em nenhuma delas, e sem canaleta vazia nas páginas
// públicas (que são `#app-view` sem `.com-rail`): padding-left 0px a
// 1440 e a 2000px.

describe("o rail não alcança o celular", () => {
  it("a regra base esconde o rail", () => {
    const base = de(".rail").filter((r) => !r.contexto);
    expect(base.length, "sumiu a regra que esconde o rail").toBe(1);
    expect(base[0].corpo).toMatch(/display:\s*none/);
  });

  it("ele só aparece dentro de um piso de largura", () => {
    const mostra = de(".rail").filter((r) => /display:\s*(block|flex|grid)/.test(r.corpo));
    expect(mostra.length, "o rail não é mostrado em lugar nenhum").toBeGreaterThan(0);
    for (const r of mostra) expect(r.contexto).toMatch(/min-width/);
  });

  it("o recuo que abre espaço para ele também", () => {
    const recuo = de("#app-view.com-rail");
    expect(recuo.length, "sumiu o recuo do conteúdo").toBeGreaterThan(0);
    for (const r of recuo) {
      expect(r.contexto).toMatch(/min-width/);
      expect(r.corpo).toMatch(/padding-left/);
    }
  });

  // ---------- e não alcança as páginas públicas ----------
  // A estante pública e a lista pública também são `#app-view`, e não
  // desenham rail nenhum. Se o recuo escapasse para o `#app-view` solto,
  // as duas ganhariam uma canaleta vazia de 200px — o mesmo defeito da
  // tira preta que o `.masthead` solto causou na tela de login.
  it("o recuo é da classe `.com-rail`, e não de todo `#app-view`", () => {
    const soltos = de("#app-view").filter((r) => /padding-left/.test(r.corpo));
    expect(
      soltos,
      "a estante e a lista públicas não têm rail: recuá-las abre uma canaleta vazia"
    ).toHaveLength(0);
  });
});

// ---------- o cabeçalho atravessa, o rail passa por baixo ----------
// O primeiro desenho tinha o rail como laje escura de altura inteira ao
// LADO do cabeçalho. A régua vermelha — que é o fim da faixa escura —
// era cortada na borda do rail, e a coluna não pertencia a faixa
// nenhuma: era o que fazia a tela parecer duas coisas coladas.
//
// A margem negativa devolve a caixa do cabeçalho à borda da janela, e o
// recuo de mesmo tamanho põe o CONTEÚDO de volta no lugar. O par é o que
// mantém o título alinhado com a primeira coluna de cards.
//
// Medido no Chromium, `.masthead-inner` contra `.container`:
//
//   1200px aberto      0..1200   os dois em x=200
//   1440px aberto      0..1440   os dois em x=280
//   2000px aberto      0..2000   os dois em x=440
//
// O par lê `--rail-reserva`, e não `--rail-largura`: a reserva é
// constante, então recolher a tira não move mais o cabeçalho nem a
// coluna. Remedido nos dois estados, o deslocamento é 0 em todas as
// larguras acima — ver rail-parado.test.js, que guarda essa separação.
describe("o cabeçalho não é cortado pelo rail", () => {
  const sangria = de("#app-view.com-rail > .masthead");

  it("ele sangra para a borda da janela", () => {
    expect(sangria.length, "sumiu a sangria do cabeçalho").toBe(1);
    expect(sangria[0].corpo).toMatch(/margin-left:\s*calc\(-1 \* var\(--rail-reserva\)\)/);
  });

  // Sem o recuo do mesmo tamanho, a sangria levaria o TÍTULO junto e ele
  // deixaria de bater com a coluna de cards — o defeito que o
  // coluna-unica.test.js existe para pegar.
  it("e devolve o conteúdo para o lugar com um recuo igual", () => {
    expect(sangria[0].corpo).toMatch(/padding-left:\s*var\(--rail-reserva\)/);
  });

  it("os dois só valem acima do piso do rail", () => {
    expect(sangria[0].contexto).toMatch(/min-width/);
  });

  // O rail precisa ficar ABAIXO do cabeçalho no empilhamento: é isso que
  // faz a faixa escura cobrir o topo dele em vez de ser cortada.
  it("o rail fica abaixo do cabeçalho preso", () => {
    const rail = de(".rail").find((r) => /z-index/.test(r.corpo));
    const valor = rail.corpo.replace(/\/\*[\s\S]*?\*\//g, " ").match(/z-index:\s*([^;]+)/)[1];
    // o cabeçalho é `--z-tabs + 1`; o rail é `--z-tabs` puro, sem soma
    expect(valor.trim()).toBe("var(--z-tabs)");
  });
});

// ---------- recolher é uma largura, não um `display: none` ----------
describe("o rail recolhido continua sendo navegação", () => {
  it("recolher só troca a MEDIDA, e no ancestral", () => {
    // A variável é redefinida no `#app-view` porque quem a lê são os
    // filhos da tira. O recuo do conteúdo e a sangria do cabeçalho NÃO
    // leem mais essa medida: eles leem `--rail-reserva`, que é constante
    // — é o que faz a página ficar parada ao recolher.
    const rec = de("#app-view.com-rail.rail-recolhido");
    expect(rec.length, "sumiu o estado recolhido").toBe(1);
    expect(rec[0].corpo).toMatch(/--rail-largura:\s*\d+px/);
    expect(rec[0].contexto).toMatch(/min-width/);
  });

  it("nada esconde o rail inteiro no estado recolhido", () => {
    // `display: none` no rail recolhido deixaria o PC sem caminho nenhum
    // à vista — o defeito que o rail existe para consertar.
    const recolhidas = regras.filter((r) => /\.rail-recolhido/.test(r.sel));
    for (const r of recolhidas) {
      if (/^\.rail-recolhido\s*$|\.rail-recolhido \.rail$/.test(r.sel)) {
        expect(r.corpo).not.toMatch(/display:\s*none/);
      }
    }
    // e o que some é só o RÓTULO, não o botão
    const some = regras.filter((r) => /rail-recolhido .rail-txt/.test(r.sel));
    expect(some.length).toBeGreaterThan(0);
  });

  it("o estado recolhido é todo do PC", () => {
    for (const r of regras.filter((x) => /rail-recolhido/.test(x.sel))) {
      expect(r.contexto).toMatch(/min-width/);
    }
  });
});

// ---------- a faixa de 560 a 1200px ----------
// O documento avisava que é "a que mais provavelmente quebra": ali o
// `.bottom-nav` já sumiu (só existe até 559px) e o rail ainda não
// apareceu. Quem serve essa faixa são os botões do cabeçalho, e eles
// PRECISAM continuar existindo lá.
describe("entre o BottomNav e o rail, o cabeçalho continua sendo o caminho", () => {
  it("os botões do cabeçalho só somem a partir do piso do rail", () => {
    const some = de(".masthead .logout-btn.desktop-only");
    expect(some.length, "sumiu a regra que tira os botões do cabeçalho no PC").toBe(1);
    const piso = some[0].contexto.match(/min-width:\s*(\d+)px/);
    expect(piso, "a regra precisa ter piso de largura").toBeTruthy();

    // o mesmo piso em que o rail aparece: um pixel de diferença deixaria
    // uma faixa sem navegação nenhuma, ou com as duas ao mesmo tempo
    const mostraRail = de(".rail").find((r) => /display:\s*block/.test(r.corpo));
    const pisoRail = mostraRail.contexto.match(/min-width:\s*(\d+)px/);
    expect(piso[1]).toBe(pisoRail[1]);
  });

  it("o `.bottom-nav` continua sendo só do celular", () => {
    const base = de(".bottom-nav").filter((r) => !r.contexto);
    expect(base.some((r) => /display:\s*none/.test(r.corpo))).toBe(true);
  });
});

// ---------- os flutuantes não pousam sobre a navegação ----------
// `.to-top` e `.toast` são `position: fixed`: nenhum enxerga o recuo do
// `#app-view`, porque os dois se posicionam pela JANELA. E o `.to-top`
// tem `--z-fab`, acima do rail — sem o desvio, ele fica pousado em cima
// da coluna de navegação.
//
// Desviam da RESERVA, não da largura da tira: seguindo a tira, eles
// seriam a única coisa a se mexer quando ela recolhe.
describe("os flutuantes saem de cima do rail", () => {
  for (const classe of [".to-top", ".toast"]) {
    it(`${classe} desvia do espaço do rail, e só acima do piso`, () => {
      const desvio = regras.filter((r) => r.sel === classe && /--rail-reserva/.test(r.corpo));
      expect(desvio.length, `${classe} não desvia do rail`).toBeGreaterThan(0);
      for (const r of desvio) expect(r.contexto).toMatch(/min-width/);
    });
  }

  // Um modal aberto precisa cobrir o rail, senão a navegação continua
  // clicável por baixo do fundo escurecido.
  it("o rail fica abaixo do overlay dos modais", () => {
    const noPc = de(".rail").find((r) => /z-index/.test(r.corpo));
    expect(noPc, "o rail precisa dizer onde fica no empilhamento").toBeTruthy();
    // só a DECLARAÇÃO: o comentário desta regra cita `--z-overlay` para
    // explicar por que o rail fica abaixo dele, e casaria por engano
    const valor = noPc.corpo.replace(/\/\*[\s\S]*?\*\//g, " ").match(/z-index:\s*([^;]+)/)[1];
    expect(valor).toMatch(/--z-tabs/);
    expect(valor).not.toMatch(/--z-overlay|--z-toast|--z-fab/);
  });
});
