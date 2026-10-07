import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";
import { cssDaEstante } from "./folhas.js";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
// A barra de seleção mora na folha da estante, e ela é o quinto lugar
// que lê a altura da navegação de baixo. Ler as duas folhas é o que
// permite conferir os cinco no mesmo teste.
const REGRAS_COM_ESTANTE = analisarCss(cssDaEstante());
const de = (sel) => REGRAS.filter((r) => r.sel === sel);
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");
const CELULAR = /max-width:\s*559px/;

// ---------- a casca do celular ----------
// O cabeçalho era um bloco de marca de 148px numa janela de 844 (medido
// no Chromium a 390px, com o DOM real): 17,5% da tela ocupados por uma
// coisa que não diz onde a pessoa está nem o que tem na lista. E a
// navegação de baixo eram quatro ícones sem nome, um deles um globo.
//
// Este arquivo guarda as duas correções e, principalmente, a relação
// entre elas e os quatro números que a altura da barra empurra — que é o
// tipo de coisa que se ajusta num lugar e se esquece nos outros três.

describe("o cabeçalho do celular é uma faixa, não um bloco de marca", () => {
  // ---------- e a faixa é do `#app-view`, e só dele ----------
  // Cinco telas desenham um `.masthead`, e só três são o app. A entrada
  // (`#auth-view`) e a apresentação (`#apresentacao-view`) têm só o
  // título, e nelas a marca É o conteúdo — não um enfeite pago em pixels.
  // Sem o escopo, a compactação as alcançava: a marca caía para 1.4rem, a
  // régua vermelha sumia e o `display: flex` desfazia o `text-align:
  // center` da tela de login, jogando o título para a esquerda.
  //
  // Por isso os seletores aqui carregam o `#app-view`: um teste que
  // procurasse `.masthead` solto passaria com a regra global de volta.
  const noCelular = (sel) => de(sel).filter((r) => CELULAR.test(r.contexto || ""));

  it("ele vira uma linha só, e só dentro do app", () => {
    const inner = noCelular("#app-view .masthead-inner").find((r) =>
      /display:\s*flex/.test(r.corpo)
    );
    expect(inner, "o cabeçalho do celular voltou a empilhar marca e linha do usuário").toBeTruthy();

    const solto = noCelular(".masthead-inner").find((r) => /display:\s*flex/.test(r.corpo));
    expect(solto, "a faixa vazou para a tela de entrada, onde a marca é o conteúdo").toBeFalsy();
  });

  it("e é baixo: o respiro de cima cabe numa faixa", () => {
    const regra = noCelular("#app-view > .masthead").find((r) => /padding:/.test(r.corpo));
    expect(regra, "sumiu o respiro do cabeçalho no celular").toBeTruthy();
    const topo = Number(semComentario(regra.corpo).match(/padding:\s*(\d+)px/)[1]);
    expect(topo, `o cabeçalho voltou a crescer (${topo}px de respiro)`).toBeLessThanOrEqual(12);
  });

  it("o respiro lateral continua sendo do `.masthead-inner`", () => {
    // A mesma trava do `coluna-unica.test.js`, repetida aqui porque a
    // regra do celular é nova: um `padding` lateral no `.masthead`
    // desalinharia o título da primeira coluna de cards.
    for (const r of de(".masthead")) {
      const p = semComentario(r.corpo).match(/padding:\s*([^;]+);/);
      if (!p) continue;
      const partes = p[1].trim().split(/\s+/);
      if (partes.length >= 2) expect(partes[1]).toBe("0");
    }
  });

  it("a marca não usa o token de título de impacto", () => {
    // `--txt-display` descreve o título que PARA o olho, e promover a
    // marca a ele aqui traria de volta os 148px de cabeçalho.
    const h1 = noCelular("#app-view .masthead h1").find((r) => /font-size/.test(r.corpo));
    expect(h1, "sumiu o tamanho da marca no celular").toBeTruthy();
    expect(semComentario(h1.corpo)).not.toMatch(/font-size:\s*var\(--txt-display\)/);
  });
});

describe("a lupa do cabeçalho é do celular, e alcançável com o dedo", () => {
  it("ela nasce escondida na base", () => {
    const base = de(".mast-busca").filter((r) => !r.contexto);
    expect(base.length, "sumiu a regra que esconde a lupa fora do celular").toBeGreaterThan(0);
    expect(base.some((r) => /display:\s*none/.test(r.corpo))).toBe(true);
  });

  it("e só aparece dentro do bloco de celular", () => {
    const mostra = de(".mast-busca").filter((r) => /display:\s*(inline-)?flex/.test(r.corpo));
    expect(mostra.length, "a lupa não é mostrada em lugar nenhum").toBeGreaterThan(0);
    for (const r of mostra) expect(r.contexto).toMatch(CELULAR);
  });

  // ---------- e ela precisa vir DEPOIS da base ----------
  // `@media` não acrescenta especificidade: uma regra de celular escrita
  // ANTES da base que a esconde nasce morta. Aconteceu nesta mesma
  // edição, e o `declaracao-morta.test.js` pegou — esta asserção é a
  // versão nomeada do mesmo defeito, para quem for mexer aqui entender
  // por que a regra mora onde mora.
  it("a regra do celular é escrita depois da base que a esconde", () => {
    const base = de(".mast-busca").find((r) => !r.contexto);
    const mostra = de(".mast-busca").find((r) => /display:\s*(inline-)?flex/.test(r.corpo));
    expect(mostra.linha, "a regra do celular voltou a nascer morta").toBeGreaterThan(base.linha);
  });

  it("o alvo tem largura, e não só a altura que o bloco de toque dá", () => {
    const mostra = de(".mast-busca").find((r) => /min-width/.test(r.corpo));
    expect(mostra, "a lupa é o único caminho para a busca: ela precisa de alvo").toBeTruthy();
    const largura = Number(semComentario(mostra.corpo).match(/min-width:\s*(\d+)px/)[1]);
    expect(largura).toBeGreaterThanOrEqual(44);
  });
});

describe("a navegação de baixo diz o nome de cada destino", () => {
  it("o rótulo tem tamanho próprio, e não a receita do `.sr-only`", () => {
    const txt = de(".bnav-txt").find((r) => /font-size/.test(r.corpo));
    expect(txt, "o rótulo da BottomNav voltou a não ser desenhado").toBeTruthy();
    expect(
      semComentario(txt.corpo),
      "o rótulo saiu da tela de novo: o ícone do globo fica sem significado"
    ).not.toMatch(/clip:\s*rect\(0,\s*0,\s*0,\s*0\)/);
  });

  it("o rótulo não quebra em duas linhas", () => {
    // Um rótulo quebrado muda a altura de UM item e desalinha a fileira
    // inteira — pior que não ter rótulo.
    const txt = de(".bnav-txt").find((r) => /white-space/.test(r.corpo));
    expect(txt).toBeTruthy();
    expect(txt.corpo).toMatch(/white-space:\s*nowrap/);
  });

  it("o alvo tem os 44px do mínimo, com folga para as duas linhas", () => {
    const item = de(".bnav-item").find((r) => /min-height/.test(r.corpo));
    expect(item, "sumiu a altura mínima do alvo da BottomNav").toBeTruthy();
    const alto = Number(semComentario(item.corpo).match(/min-height:\s*(\d+)px/)[1]);
    expect(alto, `o alvo caiu para ${alto}px`).toBeGreaterThanOrEqual(44);
  });

  it("a marca de posição é um elemento, e o `::before` antigo não voltou", () => {
    expect(de(".bnav-marca").length, "sumiu a marca da seção atual").toBeGreaterThan(0);
    expect(
      de(".bnav-item.ativo::before"),
      "o risco antigo voltou: durante a transição haveria dois na tela"
    ).toHaveLength(0);
  });
});

// ---------- os quatro números que a altura da barra empurra ----------
// Eles não são independentes: são a MESMA medida vista de quatro
// lugares. Mexer na altura da fileira e esquecer um põe o toast, o `+`
// ou o fim da lista por baixo da navegação — que foi exatamente o que
// aconteceu quando o rótulo voltou.
describe("nada fica por baixo da barra de navegação", () => {
  const noCelular = (sel, prop) =>
    de(sel)
      .filter((r) => CELULAR.test(r.contexto || "") && new RegExp(`${prop}:`).test(r.corpo))
      .map((r) =>
        Number(semComentario(r.corpo).match(new RegExp(`${prop}:\\s*calc\\((\\d+)px`))?.[1])
      )
      .filter((n) => !Number.isNaN(n));

  // A fileira: respiro de cima + a altura mínima do item + respiro de
  // baixo. Lida do CSS em vez de escrita à mão, para o teste continuar
  // valendo quando a altura mudar.
  const alturaDaBarra = () => {
    const item = de(".bnav-item").find((r) => /min-height/.test(r.corpo));
    const nav = de(".bottom-nav").find((r) => /padding:/.test(r.corpo));
    const alto = Number(semComentario(item.corpo).match(/min-height:\s*(\d+)px/)[1]);
    const respiros = semComentario(nav.corpo)
      .match(/padding:\s*(\d+)px\s+\d+px\s+calc\((\d+)px/)
      .slice(1, 3)
      .map(Number);
    return alto + respiros[0] + respiros[1];
  };

  for (const [sel, prop] of [
    ["body", "padding-bottom"],
    ["body:has(.bottom-nav) .toast", "bottom"],
    [".fab", "bottom"],
    [".to-top", "bottom"],
  ]) {
    it(`${sel} limpa a barra inteira`, () => {
      const valores = noCelular(sel, prop);
      expect(valores.length, `sumiu o desvio de ${sel} no celular`).toBeGreaterThan(0);
      for (const v of valores)
        expect(
          v,
          `${sel} reserva ${v}px para uma barra de ${alturaDaBarra()}px`
        ).toBeGreaterThanOrEqual(alturaDaBarra());
    });
  }

  // ---------- os dois que não estão nesta folha nem nesta forma ----------
  // A barra de seleção da estante mora na folha da estante, e a conversa
  // em tela cheia SUBTRAI a altura da barra em vez de somá-la. Os dois
  // leem a mesma medida que os quatro acima, e os dois já ficaram para
  // trás uma vez cada — com 76px, que era a altura da fileira antes de o
  // rótulo voltar a aparecer sob os ícones. Com 76, o campo de escrever
  // da conversa terminava 8px POR BAIXO da navegação: o dedo que mira
  // "enviar" acerta "Perfil".
  it("a barra de seleção da estante também limpa a barra", () => {
    const r = REGRAS_COM_ESTANTE.filter(
      (x) => x.sel === ".barra-selecao" && CELULAR.test(x.contexto || "")
    ).find((x) => /bottom:/.test(x.corpo));
    expect(r, "sumiu o desvio da barra de seleção no celular").toBeTruthy();
    const v = Number(semComentario(r.corpo).match(/bottom:\s*calc\((\d+)px/)[1]);
    expect(v, `reserva ${v}px para uma barra de ${alturaDaBarra()}px`).toBeGreaterThanOrEqual(
      alturaDaBarra()
    );
  });

  it("a conversa em tela cheia desconta a barra da altura da janela", () => {
    const r = de("#app-view.tela-cheia").find((x) => /height:/.test(x.corpo));
    expect(r, "sumiu a altura da conversa em tela cheia").toBeTruthy();
    const corpo = semComentario(r.corpo);
    expect(corpo, "`100vh` ignora a barra do navegador que recolhe ao rolar").toContain("100dvh");
    const v = Number(corpo.match(/-\s*(\d+)px/)[1]);
    expect(
      v,
      `desconta ${v}px para uma barra de ${alturaDaBarra()}px: o campo de escrever fica por baixo dela`
    ).toBeGreaterThanOrEqual(alturaDaBarra());
  });

  // O campo de escrever é a última coisa que pode sumir. Sem o respiro
  // da faixa de gestos, num iPhone ele termina por baixo da barra do
  // sistema, e o toque para enviar vira o gesto de voltar à tela inicial.
  it("o campo de escrever da conversa respeita a faixa de gestos", () => {
    const r = de(".conversa-barra").find((x) => /padding-bottom:/.test(x.corpo));
    expect(r, "sumiu o respiro do campo de escrever").toBeTruthy();
    expect(r.corpo).toMatch(/padding-bottom:\s*calc\([^)]*--altura-segura-baixo/);
  });
});
