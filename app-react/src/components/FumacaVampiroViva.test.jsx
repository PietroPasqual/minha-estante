import { StrictMode } from "react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FumacaVampiroViva from "./FumacaVampiroViva";
import { criarFumacaVampiro } from "../lib/fumacaVampiro";

vi.mock("../lib/fumacaVampiro", () => ({ criarFumacaVampiro: vi.fn() }));

let imagens;
let observar;
let desconectar;
let quadros;
let proximoQuadro;
let oculto;
let motor;

const amostra = () => (
  <svg>
    <FumacaVampiroViva>
      <path data-fumaca-estatica="" d="M0 0L1 1" />
    </FumacaVampiroViva>
  </svg>
);

function carregar() {
  act(() => imagens.at(-1).onload());
}

function visibilidade(visivel) {
  act(() => observar([{ isIntersecting: visivel }]));
}

function avancar(ms) {
  act(() => {
    const pendentes = [...quadros.values()];
    quadros.clear();
    for (const quadro of pendentes) quadro(ms);
  });
}

function reserva(container) {
  return container.querySelector("[data-fumaca-reserva]").getAttribute("opacity");
}

beforeEach(() => {
  imagens = [];
  quadros = new Map();
  proximoQuadro = 1;
  oculto = false;
  desconectar = vi.fn();
  motor = { desenhar: vi.fn(() => true), destruir: vi.fn() };
  criarFumacaVampiro.mockReturnValue(motor);
  vi.stubGlobal(
    "Image",
    class {
      constructor() {
        imagens.push(this);
      }
    }
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback) {
        observar = callback;
      }
      observe() {}
      disconnect() {
        desconectar();
      }
    }
  );
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((quadro) => {
      const id = proximoQuadro++;
      quadros.set(id, quadro);
      return id;
    })
  );
  vi.stubGlobal(
    "cancelAnimationFrame",
    vi.fn((id) => quadros.delete(id))
  );
  vi.stubGlobal("devicePixelRatio", 3);
  vi.spyOn(document, "hidden", "get").mockImplementation(() => oculto);
  vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
    width: 240,
    height: 198.4,
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    clearRect() {},
    fillRect() {},
    getImageData: () => ({ data: new Uint8ClampedArray([51, 102, 153, 255]) }),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("a fumaça conserva o SVG quando a animação não está disponível", () => {
  it("só esconde a reserva após desenhar e a restaura se perder o contexto", () => {
    const { container } = render(amostra());
    expect(reserva(container)).toBe("1");
    carregar();
    visibilidade(true);
    expect(reserva(container)).toBe("1");
    avancar(0);
    expect(reserva(container)).toBe("0");
    const canvas = container.querySelector("canvas");
    expect(canvas.width).toBe(240);
    expect(canvas.height).toBe(198);
    expect(motor.desenhar).toHaveBeenCalledWith(0, [0.2, 0.4, 0.6]);

    act(() => canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true })));
    expect(reserva(container)).toBe("1");
    expect(container.querySelector("foreignObject").getAttribute("opacity")).toBe("0");
    expect(motor.destruir).toHaveBeenCalledOnce();
    expect(quadros.size).toBe(0);
  });

  it("mantém o desenho se a textura não carregar", () => {
    const { container } = render(amostra());
    visibilidade(true);
    act(() => imagens[0].onerror());
    expect(reserva(container)).toBe("1");
    expect(criarFumacaVampiro).not.toHaveBeenCalled();
    expect(quadros.size).toBe(0);
  });

  it("mantém o desenho se o navegador não fornecer WebGL", () => {
    criarFumacaVampiro.mockReturnValue(null);
    const { container } = render(amostra());
    visibilidade(true);
    carregar();
    expect(reserva(container)).toBe("1");
    expect(quadros.size).toBe(0);
  });

  it("descarta o motor e volta ao SVG se um quadro falhar", () => {
    const { container } = render(amostra());
    carregar();
    visibilidade(true);
    avancar(0);
    motor.desenhar.mockReturnValue(false);
    avancar(34);
    expect(reserva(container)).toBe("1");
    expect(motor.destruir).toHaveBeenCalledOnce();
    expect(quadros.size).toBe(0);
  });
});

describe("a fumaça só gasta quadros enquanto pode ser vista", () => {
  it("acompanha a preferência de menos movimento sem recarregar a textura nem a GPU", () => {
    let mudarMovimento;
    const remover = vi.fn();
    vi.stubGlobal("matchMedia", (consulta) =>
      consulta.includes("reduced-motion")
        ? {
            matches: false,
            addEventListener: (_tipo, callback) => {
              mudarMovimento = callback;
            },
            removeEventListener: remover,
          }
        : { matches: false }
    );
    const { container, unmount } = render(amostra());
    carregar();
    visibilidade(true);
    avancar(0);
    avancar(34);
    expect(reserva(container)).toBe("0");

    act(() => mudarMovimento({ matches: true }));
    expect(reserva(container)).toBe("1");
    expect(container.querySelector("foreignObject").getAttribute("opacity")).toBe("0");
    expect(quadros.size).toBe(0);
    visibilidade(false);
    visibilidade(true);
    expect(quadros.size).toBe(0);
    expect(motor.destruir).not.toHaveBeenCalled();

    act(() => mudarMovimento({ matches: false }));
    expect(reserva(container)).toBe("1");
    avancar(5000);
    expect(reserva(container)).toBe("0");
    expect(motor.desenhar).toHaveBeenLastCalledWith(0.034, [0.2, 0.4, 0.6]);
    expect(criarFumacaVampiro).toHaveBeenCalledOnce();
    expect(imagens).toHaveLength(1);
    unmount();
    expect(remover).toHaveBeenCalledWith("change", mudarMovimento);
  });

  it("pausa fora da tela e na aba oculta, retomando sem avançar o tempo da pausa", () => {
    render(amostra());
    carregar();
    expect(quadros.size).toBe(0);
    visibilidade(true);
    avancar(0);
    avancar(16);
    expect(motor.desenhar).toHaveBeenCalledTimes(1);
    avancar(34);
    expect(motor.desenhar).toHaveBeenLastCalledWith(0.034, [0.2, 0.4, 0.6]);

    visibilidade(false);
    expect(quadros.size).toBe(0);
    visibilidade(true);
    avancar(5000);
    expect(motor.desenhar).toHaveBeenLastCalledWith(0.034, [0.2, 0.4, 0.6]);

    oculto = true;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(quadros.size).toBe(0);
    oculto = false;
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    avancar(15000);
    expect(motor.desenhar).toHaveBeenLastCalledWith(0.034, [0.2, 0.4, 0.6]);
  });

  it("libera os recursos ao sair e ignora uma imagem que termina de carregar depois", () => {
    const primeira = render(amostra());
    const terminarDepois = imagens[0].onload;
    primeira.unmount();
    act(terminarDepois);
    expect(criarFumacaVampiro).not.toHaveBeenCalled();

    const segunda = render(amostra());
    carregar();
    visibilidade(true);
    avancar(0);
    segunda.unmount();
    expect(motor.destruir).toHaveBeenCalledOnce();
    expect(desconectar).toHaveBeenCalledTimes(2);
    expect(quadros.size).toBe(0);
  });

  it("não mantém um motor da primeira montagem do StrictMode", () => {
    const { unmount } = render(<StrictMode>{amostra()}</StrictMode>);
    expect(imagens).toHaveLength(2);
    expect(imagens[0].onload).toBe(null);
    carregar();
    visibilidade(true);
    avancar(0);
    expect(criarFumacaVampiro).toHaveBeenCalledOnce();
    unmount();
    expect(motor.destruir).toHaveBeenCalledOnce();
    expect(quadros.size).toBe(0);
  });
});
