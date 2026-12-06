/**
 * @jest-environment jsdom
 */
import { htmlDaMoldura } from "@/recursos/molduras/desenho";

// ---------- as poses dos movimentos discretos (Passo 16v, ADR 0067) ----------
// No Android, a Kuromi da Soneca e as orelhas da Orelhas quebram quando o
// `transform` de um grupo já desenhado muda, com SMIL (16r) ou pelo script
// (16s). O que muda só de visibilidade (estrelas, "Zzz", a Tracejada)
// funciona. Então o movimento discreto não muda mais o `transform` de
// ninguém: cada pose é uma cópia do grupo, já na posição, e o script só
// mostra uma e esconde a outra. Aqui o script roda de verdade, num DOM.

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

function montar(): Element {
  document.body.innerHTML = `<svg xmlns="${SVG}" viewBox="0 0 100 100">
    <defs><filter id="adesivo"><feFlood flood-color="#fff"></feFlood></filter></defs>
    <g filter="url(#adesivo)">
      <path data-quem="fronha" d="M0 0h5v5z"></path>
      <g data-quem="balanco">
        <animateTransform attributeName="transform" type="translate" values="0 0;0 -1" keyTimes="0;0.5" calcMode="discrete" dur="2s" repeatCount="indefinite"></animateTransform>
        <g data-quem="cabeca">
          <animateTransform attributeName="transform" type="rotate" values="0 5 5;-3 5 5" keyTimes="0;0.5" calcMode="discrete" dur="2s" repeatCount="indefinite"></animateTransform>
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

const escondido = (e: Element | null): boolean =>
  !!e && (e.getAttribute("display") === "none" || escondido(e.parentElement));
const visiveis = (svg: Element, quem: string) =>
  [...svg.querySelectorAll(`[data-quem="${quem}"]`)].filter((e) => !escondido(e));
// a única cópia à mostra
function aMostra(svg: Element, quem: string): Element {
  const lista = visiveis(svg, quem);
  expect(lista).toHaveLength(1);
  return lista[0]!;
}

describe("as poses dos movimentos discretos", () => {
  it("cada pose é uma cópia já na posição; trocar de pose só mostra e esconde", () => {
    const svg = montar();
    const mover = prepararMovimentos()(svg);
    expect(svg.querySelectorAll("animateTransform")).toHaveLength(0);

    mover(0);
    const a = aMostra(svg, "balanco");
    expect(a.getAttribute("transform")).toBe("translate(0 0)");
    expect(a.querySelector('[data-quem="cabeca"]')!.getAttribute("transform")).toBe(
      "rotate(0 5 5)"
    );

    // meia volta: outra cópia aparece, e a primeira não se mexe
    mover(1.2);
    const b = aMostra(svg, "balanco");
    expect(b).not.toBe(a);
    expect(b.getAttribute("transform")).toBe("translate(0 -1)");
    expect(b.querySelector('[data-quem="cabeca"]')!.getAttribute("transform")).toBe(
      "rotate(-3 5 5)"
    );
    expect(a.getAttribute("display")).toBe("none");
    expect(a.getAttribute("transform")).toBe("translate(0 0)");

    // a volta seguinte reusa a primeira cópia: nada novo no desenho
    mover(2.2);
    expect(aMostra(svg, "balanco")).toBe(a);
    expect(b.getAttribute("display")).toBe("none");
    expect(svg.querySelectorAll('[data-quem="balanco"]')).toHaveLength(2);

    // o que não é do movimento fica onde estava
    expect(visiveis(svg, "fronha")).toHaveLength(1);
  });

  it("os ids de cada cópia são só dela, e o recorte aponta para o da cópia", () => {
    const svg = montar();
    const mover = prepararMovimentos()(svg);
    mover(0);
    mover(1.2);
    const ids = [...svg.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain("rosto");
    for (const kuromi of svg.querySelectorAll('[data-quem="kuromi"]')) {
      const id = /^url\(#(.+)\)$/.exec(kuromi.getAttribute("clip-path")!)![1];
      expect(kuromi.parentElement!.querySelector(`#${id}`)?.tagName).toBe("clipPath");
    }
    // o filtro de fora não é copiado nem renomeado
    expect(svg.querySelector("#adesivo")).not.toBeNull();
  });

  it("o movimento contínuo segue escrito pelo script, no mesmo grupo (Passo 16s)", () => {
    const svg = montar();
    const mover = prepararMovimentos()(svg);
    mover(0);
    const suave = svg.querySelector('[data-quem="suave"]')!;
    mover(1);
    expect(svg.querySelectorAll('[data-quem="suave"]')).toHaveLength(1);
    expect(suave.getAttribute("transform")).toBe("translate(5 0)");
  });
});
