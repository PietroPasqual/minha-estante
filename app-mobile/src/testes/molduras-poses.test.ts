/**
 * @jest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { htmlDaMoldura } from "@/recursos/molduras/desenho";
import { FONTE_DO_LZMA } from "@/recursos/molduras/lzma";

// ---------- as poses dos movimentos discretos (Passos 16v e 16w, ADR 0067) ----------
// Na WebView do Android do dono, a Kuromi da Soneca e as orelhas da
// Orelhas quebram quando o desenho muda depois de aberto: um `transform`
// que anda (16r, 16s), uma cópia que entra ou um `display` que troca
// (16v). O que muda só de visibilidade, com tudo já no desenho desde o
// primeiro quadro (estrelas, "Zzz", a Tracejada), funciona. Então cada
// pose da volta é uma cópia feita antes do primeiro quadro, e o script
// só troca a visibilidade. Aqui o script roda de verdade, num DOM.

const SVG = "http://www.w3.org/2000/svg";

// o trecho do script da página que prepara os movimentos
function prepararMovimentos(): (svg: Element) => (t: number) => void {
  const html = htmlDaMoldura({ arte: "QUJD", id: "soneca", variaveis: {}, animar: true });
  const inicio = html.indexOf("var segundos = function");
  const fim = html.indexOf("if (svg && svg.pauseAnimations)");
  expect(inicio).toBeGreaterThan(0);
  expect(fim).toBeGreaterThan(inicio);
  return new Function(`${html.slice(inicio, fim)}; return prepararMovimentos;`)() as (
    svg: Element
  ) => (t: number) => void;
}

const ANIMA_TRANSLADO = `<animateTransform attributeName="transform" type="translate" values="0 0;0 -1" keyTimes="0;0.5" calcMode="discrete" dur="2s" repeatCount="indefinite"></animateTransform>`;
const ANIMA_GIRO = `<animateTransform attributeName="transform" type="rotate" values="0 5 5;-3 5 5" keyTimes="0;0.5" calcMode="discrete" dur="2s" repeatCount="indefinite"></animateTransform>`;
const PISCA = (valores: string) =>
  `<animate attributeName="visibility" values="${valores}" keyTimes="0;0.5" calcMode="discrete" dur="2s" repeatCount="indefinite"></animate>`;

// o adesivo com uma coisa contínua dentro: a pose fica no grupo que mexe
function montarComContinuo(): Element {
  document.body.innerHTML = `<svg xmlns="${SVG}" viewBox="0 0 100 100">
    <defs><filter id="adesivo"><feFlood flood-color="#fff"></feFlood></filter></defs>
    <g filter="url(#adesivo)">
      <path data-quem="fronha" d="M0 0h5v5z"></path>
      <g data-quem="balanco">${ANIMA_TRANSLADO}
        <g data-quem="cabeca">${ANIMA_GIRO}
          <clipPath id="rosto"><rect width="4" height="4"></rect></clipPath>
          <path data-quem="kuromi" clip-path="url(#rosto)" d="M0 0h9v9z"></path>
        </g>
      </g>
      <g data-quem="suave">
        <animateTransform attributeName="transform" type="translate" values="0 0;10 0" dur="2s" repeatCount="indefinite"></animateTransform>
      </g>
    </g>
  </svg>`;
  return document.querySelector("svg")!;
}

// o adesivo só com coisa discreta dentro, como na Soneca: a pose é ele todo
function montarSoneca(): Element {
  document.body.innerHTML = `<svg xmlns="${SVG}" viewBox="0 0 100 100">
    <defs><filter id="adesivo"><feFlood flood-color="#fff"></feFlood></filter></defs>
    <g data-quem="estrelas">${PISCA("visible;hidden")}</g>
    <g transform="translate(1 2)">
      <g data-quem="adesivo" filter="url(#adesivo)">
        <path data-quem="fronha" d="M0 0h5v5z"></path>
        <g data-quem="balanco">${ANIMA_TRANSLADO}
          <g data-quem="kuromi">
            <g data-quem="olho-aberto" visibility="visible">${PISCA("visible;hidden")}</g>
            <g data-quem="olho-fechado" visibility="hidden">${PISCA("hidden;visible")}</g>
          </g>
        </g>
      </g>
    </g>
  </svg>`;
  return document.querySelector("svg")!;
}

// escondido por ele ou por quem está em volta
const escondido = (e: Element | null): boolean =>
  !!e && (e.getAttribute("visibility") === "hidden" || escondido(e.parentElement));
const todos = (svg: Element, quem: string) => [...svg.querySelectorAll(`[data-quem="${quem}"]`)];
const visiveis = (svg: Element, quem: string) => todos(svg, quem).filter((e) => !escondido(e));
// a única cópia à mostra
function aMostra(svg: Element, quem: string): Element {
  const lista = visiveis(svg, quem);
  expect(lista).toHaveLength(1);
  return lista[0]!;
}

// o que o script muda no desenho depois de aberto
function vigiar(svg: Element) {
  const vigia = new MutationObserver(() => {});
  vigia.observe(svg, { subtree: true, childList: true, attributes: true });
  return () => {
    const mudancas = vigia.takeRecords();
    vigia.disconnect();
    return {
      entradas: mudancas.filter((m) => m.type === "childList").length,
      atributos: [
        ...new Set(mudancas.filter((m) => m.type === "attributes").map((m) => m.attributeName)),
      ],
    };
  };
}

describe("as poses dos movimentos discretos", () => {
  it("toda pose da volta já está no desenho antes do primeiro quadro", () => {
    const svg = montarComContinuo();
    const mover = prepararMovimentos()(svg);
    expect(svg.querySelectorAll("animateTransform")).toHaveLength(0);
    // as duas poses da volta, as duas escondidas até o primeiro passo
    expect(todos(svg, "balanco")).toHaveLength(2);
    expect(visiveis(svg, "balanco")).toHaveLength(0);

    const fim = vigiar(svg);
    mover(0);
    const a = aMostra(svg, "balanco");
    expect(a.getAttribute("transform")).toBe("translate(0 0)");
    expect(a.querySelector('[data-quem="cabeca"]')!.getAttribute("transform")).toBe(
      "rotate(0 5 5)"
    );

    // meia volta: a outra cópia aparece, e a primeira não se mexe
    mover(1.2);
    const b = aMostra(svg, "balanco");
    expect(b).not.toBe(a);
    expect(b.getAttribute("transform")).toBe("translate(0 -1)");
    expect(b.querySelector('[data-quem="cabeca"]')!.getAttribute("transform")).toBe(
      "rotate(-3 5 5)"
    );
    expect(a.getAttribute("visibility")).toBe("hidden");
    expect(a.getAttribute("transform")).toBe("translate(0 0)");

    // a volta seguinte reusa a primeira cópia
    mover(2.2);
    expect(aMostra(svg, "balanco")).toBe(a);
    expect(b.getAttribute("visibility")).toBe("hidden");

    // depois de aberto, nada entra nem sai; das poses, só a visibilidade muda
    // (o `transform` é o do movimento contínuo, que é outro grupo)
    const { entradas, atributos } = fim();
    expect(entradas).toBe(0);
    expect(atributos.sort()).toEqual(["transform", "visibility"]);
    expect(todos(svg, "balanco")).toHaveLength(2);
    // o que não é do movimento fica onde estava
    expect(visiveis(svg, "fronha")).toHaveLength(1);
  });

  it("os ids de cada cópia são só dela, e o recorte aponta para o da cópia", () => {
    const svg = montarComContinuo();
    prepararMovimentos()(svg)(0);
    const ids = [...svg.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("rosto");
    for (const kuromi of todos(svg, "kuromi")) {
      const id = /^url\(#(.+)\)$/.exec(kuromi.getAttribute("clip-path")!)![1];
      expect(kuromi.parentElement!.querySelector(`#${id}`)?.tagName).toBe("clipPath");
    }
    // o filtro de fora não é copiado nem renomeado
    expect(svg.querySelector("#adesivo")).not.toBeNull();
  });

  it("o movimento contínuo segue escrito pelo script, no mesmo grupo (Passo 16s)", () => {
    const svg = montarComContinuo();
    const mover = prepararMovimentos()(svg);
    mover(0);
    const suave = svg.querySelector('[data-quem="suave"]')!;
    mover(1);
    expect(todos(svg, "suave")).toHaveLength(1);
    expect(suave.getAttribute("transform")).toBe("translate(5 0)");
    // com ele dentro, o adesivo não vira pose: só o grupo que mexe
    expect(todos(svg, "fronha")).toHaveLength(1);
  });

  it("com só coisa discreta dentro, a pose é o grupo do filtro inteiro", () => {
    const svg = montarSoneca();
    const mover = prepararMovimentos()(svg);
    // duas cópias do adesivo, cada uma com o seu filtro: nada muda dentro dele
    const adesivos = todos(svg, "adesivo");
    expect(adesivos).toHaveLength(2);
    for (const a of adesivos) expect(a.getAttribute("filter")).toBe("url(#adesivo)");

    mover(0);
    const a = aMostra(svg, "adesivo");
    // o olho vira parte da pose: a cópia já vem com ele aberto ou fechado
    expect(a.querySelectorAll("animate")).toHaveLength(0);
    expect(visiveis(a, "olho-aberto")).toHaveLength(1);
    expect(visiveis(a, "olho-fechado")).toHaveLength(0);

    const fim = vigiar(svg);
    mover(1.2);
    const b = aMostra(svg, "adesivo");
    expect(b).not.toBe(a);
    expect(visiveis(b, "olho-aberto")).toHaveLength(0);
    expect(visiveis(b, "olho-fechado")).toHaveLength(1);
    expect(fim()).toEqual({ entradas: 0, atributos: ["visibility"] });

    // nenhum "visível" explícito numa cópia: escondida, ela esconde tudo
    for (const c of adesivos) expect(c.querySelector('[visibility="visible"]')).toBeNull();
    expect(visiveis(svg, "kuromi")).toHaveLength(1);
    expect(visiveis(svg, "fronha")).toHaveLength(1);
    // o que pisca fora das poses segue no SMIL
    expect(svg.querySelector('[data-quem="estrelas"] > animate')).not.toBeNull();
  });
});

// ---------- a arte de verdade ----------
const abrirLzma = new Function(`${FONTE_DO_LZMA}; return abrirLzma;`)() as (
  e: Uint8Array
) => Uint8Array;
const arte = (nome: string) =>
  new TextDecoder().decode(
    abrirLzma(new Uint8Array(readFileSync(join(__dirname, "../../assets/molduras", nome))))
  );

// quem aponta para o filtro ou recorte (o seletor `^=` do jsdom não lê o "#")
const com = (raiz: Element, atributo: string, valor: string) =>
  [...raiz.querySelectorAll("*")].filter((e) => e.getAttribute(atributo) === valor);

describe("as poses na arte do site", () => {
  it.each(["soneca", "orelhas"])("%s: depois de aberta, só a visibilidade muda", (nome) => {
    document.body.innerHTML = arte(`${nome}.svg.lzma`);
    const svg = document.querySelector("svg")!;
    const mover = prepararMovimentos()(svg);
    mover(0);
    const fim = vigiar(svg);
    // um minuto de animação, nos passos de 12 por segundo
    for (let q = 1; q <= 720; q++) mover(q / 12);
    expect(fim()).toEqual({ entradas: 0, atributos: ["visibility"] });
  });

  it("soneca: a Kuromi e a cama estão sempre à mostra, uma cópia de cada vez", () => {
    document.body.innerHTML = arte("soneca.svg.lzma");
    const svg = document.querySelector("svg")!;
    const mover = prepararMovimentos()(svg);
    mover(0);
    const antes = aMostra(svg, "kuromi");
    mover(1.3);
    const depois = aMostra(svg, "kuromi");
    expect(depois).not.toBe(antes);
    // as cópias são do adesivo inteiro, com a fronha e a cama dentro
    const copia = depois.closest('[filter="url(#R0-adesivo)"]');
    expect(copia).not.toBeNull();
    expect(com(copia!, "clip-path", "url(#R0-pufe)")).toHaveLength(1);
    expect(svg.querySelectorAll('[filter="url(#R0-adesivo)"]')).toHaveLength(2);
  });

  it("orelhas: cada orelha tem uma cópia por ângulo, e uma só à mostra", () => {
    document.body.innerHTML = arte("orelhas.svg.lzma");
    const svg = document.querySelector("svg")!;
    const contar = () => com(svg, "filter", "url(#R0-spray-0)").length;
    const antes = contar();
    const mover = prepararMovimentos()(svg);
    // 4 orelhas, com 3, 3, 4 e 4 ângulos, no primeiro dos 4 quadros
    expect(contar()).toBe(antes - 4 + 3 + 3 + 4 + 4);
    for (const t of [0, 1.1, 2.7, 3.3]) {
      mover(t);
      const quadro = svg.querySelector("svg > g")!;
      const orelhas = com(quadro, "filter", "url(#R0-spray-0)").filter((e) => !escondido(e));
      expect(orelhas).toHaveLength(5);
    }
  });
});
