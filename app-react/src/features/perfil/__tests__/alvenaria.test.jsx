import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { fileiras, ligarAlvenaria, useAlvenaria } from "../alvenaria";

// ---------- o painel do Perfil sem buracos ----------
// A grade de duas colunas tinha fileiras compartilhadas: o Diário ao
// lado de Favoritos deixava ~280px de branco debaixo de Favoritos, e o
// No ar repartia a sobra dele entre as três fileiras vizinhas. A
// alvenaria dá a cada cartão as fileiras da altura dele.
//
// O jsdom não mede nada (todo `offsetHeight` é 0) e não tem
// `ResizeObserver` nem `matchMedia`. Então a janela é de mentira, e cada
// peça diz quanto mede — o que interessa aqui é a conta e quem é item,
// não o leiaute, que as fotos do `docs/web/telas` conferem.

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  delete window.ResizeObserver;
  delete window.matchMedia;
});

class ObservadorFalso {
  static ultimo = null;
  constructor(responder) {
    this.responder = responder;
    this.alvos = new Set();
    this.desligado = false;
    ObservadorFalso.ultimo = this;
  }
  observe(el) {
    this.alvos.add(el);
  }
  unobserve(el) {
    this.alvos.delete(el);
  }
  disconnect() {
    this.alvos.clear();
    this.desligado = true;
  }
  // o navegador chamaria isto quando um cartão muda de tamanho
  disparar() {
    this.responder([], this);
  }
}

function midiaFalsa(casa) {
  const ouvintes = new Set();
  return {
    matches: casa,
    ouvintes,
    addEventListener: (_tipo, f) => ouvintes.add(f),
    removeEventListener: (_tipo, f) => ouvintes.delete(f),
    mudar(valor) {
      this.matches = valor;
      ouvintes.forEach((f) => f());
    },
  };
}

// O estilo "computado" vem do `data-` de cada peça: o do jsdom não
// guarda `display: contents` de forma confiável, e não precisa.
function janelaFalsa({ casa = true, vao = "36px" } = {}) {
  const midia = midiaFalsa(casa);
  const janela = {
    ResizeObserver: ObservadorFalso,
    MutationObserver: window.MutationObserver,
    matchMedia: () => midia,
    getComputedStyle: (el) => ({
      display: el.dataset.display || "block",
      marginTop: el.dataset.margemCima || "",
      marginBottom: el.dataset.margemBaixo || "",
      getPropertyValue: (nome) => (nome === "--vao-alvenaria" ? vao : ""),
    }),
  };
  return { janela, midia };
}

function peca(altura, dados = {}) {
  const el = document.createElement("section");
  Object.defineProperty(el, "offsetHeight", { configurable: true, value: altura });
  Object.assign(el.dataset, dados);
  return el;
}

// a grade do Perfil: dois cartões soltos e uma zona que se desfaz
function montarGrade() {
  const grade = document.createElement("div");
  const hero = peca(300);
  const cabecalho = peca(52, { margemCima: "22px", margemBaixo: "-6px" });
  const diario = peca(520);
  const corpo = peca(0, { display: "contents" });
  corpo.append(diario);
  const zona = peca(0, { display: "contents" });
  zona.append(cabecalho, corpo);
  grade.append(hero, zona);
  document.body.append(grade);
  return { grade, hero, cabecalho, diario, corpo, zona };
}

const fileirasDe = (el) => el.style.getPropertyValue("grid-row");
const esperarMutacoes = () => new Promise((r) => setTimeout(r, 0));

describe("a conta das fileiras", () => {
  it("cabe a altura do item mais o vão, arredondando para cima", () => {
    expect(fileiras(100, 36, 2)).toBe(68);
    expect(fileiras(101, 36, 2)).toBe(69);
  });

  it("nunca dá menos de uma fileira", () => {
    expect(fileiras(0, 0, 2)).toBe(1);
  });
});

describe("a alvenaria no painel", () => {
  it("dá a cada item as fileiras da altura dele, margens incluídas", () => {
    const { janela } = janelaFalsa();
    const { grade, hero, cabecalho, diario } = montarGrade();
    ligarAlvenaria(grade, janela);

    expect(grade.hasAttribute("data-alvenaria")).toBe(true);
    expect(grade.style.getPropertyValue("--passo-alvenaria")).toBe("2px");
    expect(fileirasDe(hero)).toBe("span 168"); // (300 + 36) / 2
    // 22 em cima e -6 embaixo: os 30px entre o "Acervo" e os módulos
    expect(fileirasDe(cabecalho)).toBe("span 52"); // (52 + 22 - 6 + 36) / 2
    expect(fileirasDe(diario)).toBe("span 278"); // (520 + 36) / 2
  });

  it("a zona com `display: contents` não é item: os filhos dela é que são", () => {
    const { janela } = janelaFalsa();
    const { grade, zona, corpo, diario } = montarGrade();
    ligarAlvenaria(grade, janela);

    expect(fileirasDe(zona)).toBe("");
    expect(fileirasDe(corpo)).toBe("");
    expect(ObservadorFalso.ultimo.alvos.has(diario)).toBe(true);
    expect(ObservadorFalso.ultimo.alvos.has(zona)).toBe(false);
  });

  it("sem o vão no CSS, o vão é zero e a conta continua de pé", () => {
    const { janela } = janelaFalsa({ vao: "" });
    const { grade, hero } = montarGrade();
    ligarAlvenaria(grade, janela);
    expect(fileirasDe(hero)).toBe("span 150");
  });

  it("numa página gigante o passo cresce, em vez de a grade estourar", () => {
    // o Firefox não cria mais de 10.000 linhas de grade
    const { janela } = janelaFalsa();
    const grade = document.createElement("div");
    const a = peca(20000);
    const b = peca(20000);
    grade.append(a, b);
    document.body.append(grade);
    ligarAlvenaria(grade, janela);

    const passo = parseFloat(grade.style.getPropertyValue("--passo-alvenaria"));
    expect(passo).toBeGreaterThan(2);
    const n = Number(fileirasDe(a).replace("span ", ""));
    expect(n * passo).toBeGreaterThanOrEqual(20036);
    expect(n + Number(fileirasDe(b).replace("span ", ""))).toBeLessThan(10000);
  });

  it("refaz a conta quando um cartão muda de tamanho", () => {
    const { janela } = janelaFalsa();
    const { grade, hero } = montarGrade();
    ligarAlvenaria(grade, janela);

    Object.defineProperty(hero, "offsetHeight", { configurable: true, value: 100 });
    ObservadorFalso.ultimo.disparar();
    expect(fileirasDe(hero)).toBe("span 68");
  });

  it("um cartão que chega depois ganha fileiras e passa a ser observado", async () => {
    const { janela } = janelaFalsa();
    const { grade, corpo } = montarGrade();
    ligarAlvenaria(grade, janela);

    const solto = peca(200);
    grade.append(solto);
    const doAcervo = peca(100);
    corpo.append(doAcervo); // dentro de quem tem `display: contents`
    await esperarMutacoes();

    expect(fileirasDe(solto)).toBe("span 118");
    expect(fileirasDe(doAcervo)).toBe("span 68");
    expect(ObservadorFalso.ultimo.alvos.has(doAcervo)).toBe(true);
  });

  it("um cartão que sai é largado", async () => {
    const { janela } = janelaFalsa();
    const { grade, hero } = montarGrade();
    ligarAlvenaria(grade, janela);

    hero.remove();
    await esperarMutacoes();
    expect(fileirasDe(hero)).toBe("");
    expect(ObservadorFalso.ultimo.alvos.has(hero)).toBe(false);
  });

  it("mudança DENTRO de um cartão não refaz a conta: o tamanho já avisa", async () => {
    const { janela } = janelaFalsa();
    const { grade, hero } = montarGrade();
    ligarAlvenaria(grade, janela);

    Object.defineProperty(hero, "offsetHeight", { configurable: true, value: 100 });
    hero.append(document.createElement("p"));
    await esperarMutacoes();
    expect(fileirasDe(hero)).toBe("span 168");
  });
});

describe("fora do painel", () => {
  it("abaixo de 1200px não mexe em nada", () => {
    const { janela } = janelaFalsa({ casa: false });
    const { grade, hero } = montarGrade();
    ligarAlvenaria(grade, janela);

    expect(grade.hasAttribute("data-alvenaria")).toBe(false);
    expect(fileirasDe(hero)).toBe("");
    expect(ObservadorFalso.ultimo.alvos.size).toBe(0);
  });

  it("estreitando a janela, solta tudo; alargando, assenta de novo", () => {
    const { janela, midia } = janelaFalsa();
    const { grade, hero } = montarGrade();
    ligarAlvenaria(grade, janela);

    midia.mudar(false);
    expect(grade.hasAttribute("data-alvenaria")).toBe(false);
    expect(grade.style.getPropertyValue("--passo-alvenaria")).toBe("");
    expect(fileirasDe(hero)).toBe("");
    expect(ObservadorFalso.ultimo.alvos.size).toBe(0);

    midia.mudar(true);
    expect(fileirasDe(hero)).toBe("span 168");
  });

  it("sem ResizeObserver ou sem matchMedia, não liga", () => {
    const { janela } = janelaFalsa();
    const { grade, hero } = montarGrade();

    ligarAlvenaria(grade, { ...janela, ResizeObserver: undefined })();
    ligarAlvenaria(grade, { ...janela, matchMedia: undefined })();
    expect(grade.hasAttribute("data-alvenaria")).toBe(false);
    expect(fileirasDe(hero)).toBe("");
  });

  it("desligar devolve a grade como era e para de ouvir", () => {
    const { janela, midia } = janelaFalsa();
    const { grade, hero, diario } = montarGrade();
    const desligar = ligarAlvenaria(grade, janela);
    const observador = ObservadorFalso.ultimo;

    desligar();
    expect(grade.hasAttribute("data-alvenaria")).toBe(false);
    expect(fileirasDe(hero)).toBe("");
    expect(fileirasDe(diario)).toBe("");
    expect(midia.ouvintes.size).toBe(0);
    expect(observador.desligado).toBe(true);
  });
});

describe("useAlvenaria", () => {
  function Painel() {
    const alvenaria = useAlvenaria();
    return (
      <div ref={alvenaria} data-testid="grade">
        <section>um cartão</section>
      </div>
    );
  }

  it("sem ResizeObserver (o jsdom de sempre), a grade fica como está", () => {
    const { getByTestId } = render(<Painel />);
    expect(getByTestId("grade").hasAttribute("data-alvenaria")).toBe(false);
  });

  it("liga quando a grade monta e desliga quando ela sai", () => {
    window.ResizeObserver = ObservadorFalso;
    const midia = midiaFalsa(true);
    window.matchMedia = () => midia;

    const { getByTestId, unmount } = render(<Painel />);
    const grade = getByTestId("grade");
    expect(grade.hasAttribute("data-alvenaria")).toBe(true);
    expect(grade.firstElementChild.style.getPropertyValue("grid-row")).toMatch(/^span \d+$/);

    unmount();
    expect(grade.hasAttribute("data-alvenaria")).toBe(false);
    expect(midia.ouvintes.size).toBe(0);
  });
});
