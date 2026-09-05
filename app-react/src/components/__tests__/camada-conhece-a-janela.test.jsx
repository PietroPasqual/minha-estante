import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import Camada from "../Camada";

afterEach(cleanup);

// ---------- o defeito que uma foto do telefone mostrou ----------
// A folha da busca aparecia espremida numa tira no alto da tela, cortada
// ao meio, com a página inteira visível e sem escurecer por baixo.
//
// A causa: `position: fixed` NÃO é sempre relativo à janela. Qualquer
// ancestral com `transform`, `filter`, `perspective`, `contain: paint`
// ou `will-change: transform` vira o bloco de contenção dele. A camada
// da busca é escrita dentro do `<header class="masthead">` — é a lupa de
// lá que a abre — e o cabeçalho do celular tem `will-change: transform`
// para a animação de recolher. Medido a 412x900, antes do conserto:
//
//   .camada-fundo   esperado 412x900 em (0,0)
//                   medido   412x63  em (0,-32)
//   .camada         topo em -130px, cortada pelo `overflow: hidden`
//
// ---------- por que o teste olha o PAI, e não o pixel ----------
// O jsdom não tem layout: ele não sabe o que é um bloco de contenção e
// não mediria nada disso. O que dá para guardar é a decisão que torna a
// pergunta irrelevante — a camada não mora onde foi escrita, mora no
// `<body>`. Um `createPortal` que suma daqui volta a expor a camada a
// qualquer ancestral transformado, hoje ou daqui a um ano.
const ancoraFalsa = (r) => ({
  current: { getBoundingClientRect: () => ({ width: 0, height: 0, ...r }) },
});

describe("a camada nasce no corpo, não onde foi escrita", () => {
  it("o fundo é filho do <body> mesmo escrito fundo dentro da página", () => {
    render(
      <div className="finge-ser-o-masthead">
        <div>
          <Camada onFechar={() => {}} rotulo="Teste">
            <p>conteúdo</p>
          </Camada>
        </div>
      </div>
    );
    const fundo = document.querySelector(".camada-fundo");
    expect(fundo, "a camada não foi desenhada").toBeTruthy();
    expect(
      fundo.parentElement,
      "a camada voltou a morar dentro de quem a chamou — um ancestral com " +
        "`transform` ou `will-change` volta a ser o bloco de contenção do `fixed`"
    ).toBe(document.body);
  });

  it("o conteúdo continua chegando, e a camada continua sendo um diálogo", () => {
    render(
      <Camada onFechar={() => {}} rotulo="Filtros da estante">
        <p>conteúdo</p>
      </Camada>
    );
    const caixa = document.querySelector(".camada");
    expect(caixa.getAttribute("role")).toBe("dialog");
    expect(caixa.getAttribute("aria-modal")).toBe("true");
    expect(caixa.getAttribute("aria-label")).toBe("Filtros da estante");
    expect(caixa.textContent).toContain("conteúdo");
  });
});

// ---------- e o popover, que também não sabia onde a janela acabava ----------
// `left: r.left` sozinho joga o popover para fora sempre que o botão está
// à direita. Medido a 1440x900 com o botão "Filtros": nascia em x=1272
// com 360px de largura, terminando em 1632 — 192px além da borda, com
// "ATRASADOS", "Mangá/Manhwa" e o botão de aplicar cortados e sem como
// rolar até eles (o popover é `fixed`).
//
// O jsdom não tem `matchMedia`, e o `consultar()` do `lib/media.js` cai
// no padrão `false` — então `ehCelular()` é falso aqui e a camada nasce
// popover, que é justamente o ramo que estes casos precisam.
describe("o popover do PC cabe na janela", () => {
  const JANELA = { w: window.innerWidth, h: window.innerHeight };

  it("botão na metade direita: o popover ancora pela DIREITA", () => {
    render(
      <Camada
        onFechar={() => {}}
        rotulo="Teste"
        ancora={ancoraFalsa({ left: JANELA.w - 140, right: JANELA.w - 20, bottom: 100 })}
      >
        <p>conteúdo</p>
      </Camada>
    );
    const estilo = document.querySelector(".camada").style;
    expect(estilo.right, "sem isto o popover cresce para fora da janela").toBe("20px");
    expect(estilo.left).toBe("");
  });

  it("botão na metade esquerda: continua ancorando pela ESQUERDA", () => {
    render(
      <Camada
        onFechar={() => {}}
        rotulo="Teste"
        ancora={ancoraFalsa({ left: 40, right: 160, bottom: 100 })}
      >
        <p>conteúdo</p>
      </Camada>
    );
    const estilo = document.querySelector(".camada").style;
    expect(estilo.left).toBe("40px");
    expect(estilo.right).toBe("");
  });

  // O CSS traz `max-height: 70vh`, que numa janela de 900px dá 630 — e um
  // popover que nasce em y=357 com 630 de altura termina em 987. A medida
  // inline é a que sobra DE VERDADE abaixo do botão.
  it("a altura é o que sobra abaixo do botão, e não uma fração da tela", () => {
    render(
      <Camada
        onFechar={() => {}}
        rotulo="Teste"
        ancora={ancoraFalsa({ left: 40, right: 160, bottom: JANELA.h - 300 })}
      >
        <p>conteúdo</p>
      </Camada>
    );
    const estilo = document.querySelector(".camada").style;
    expect(estilo.maxHeight).toBe(`${JANELA.h - (JANELA.h - 300 + 8) - 12}px`);
  });

  // Botão quase no rodapé: a conta daria altura negativa, e um popover de
  // altura zero é um popover que não existe. O piso é o que impede isso.
  it("botão colado no rodapé ainda deixa uma camada visível", () => {
    render(
      <Camada
        onFechar={() => {}}
        rotulo="Teste"
        ancora={ancoraFalsa({ left: 40, right: 160, bottom: JANELA.h - 4 })}
      >
        <p>conteúdo</p>
      </Camada>
    );
    expect(parseInt(document.querySelector(".camada").style.maxHeight, 10)).toBeGreaterThanOrEqual(
      220
    );
  });

  it("sem âncora nenhuma o popover não inventa posição", () => {
    render(
      <Camada onFechar={() => {}} rotulo="Teste">
        <p>conteúdo</p>
      </Camada>
    );
    const estilo = document.querySelector(".camada").style;
    expect([estilo.left, estilo.right, estilo.top, estilo.maxHeight]).toEqual(["", "", "", ""]);
  });
});
