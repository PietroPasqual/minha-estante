import { describe, it, expect, beforeEach } from "vitest";
import { anotarCapEmVoo, capDoEventoVale, esquecerCapsEmVoo } from "./capitulo-em-voo";

// O eco do próprio aparelho, que empurrava o capítulo de volta enquanto
// o dedo ainda clicava. O cabeçalho do módulo tem o caminho completo;
// aqui ficam as bordas da regra.

beforeEach(() => esquecerCapsEmVoo());

describe("o capítulo em voo", () => {
  it("sem nada em voo, o aviso vale", () => {
    expect(capDoEventoVale("o1", 105)).toBe(true);
  });

  it("o eco atrasado é descartado", () => {
    anotarCapEmVoo("o1", 108);
    // a gravação de duas levas atrás chegando agora
    expect(capDoEventoVale("o1", 105)).toBe(false);
    // e continua sendo descartada enquanto o voo não termina
    expect(capDoEventoVale("o1", 106)).toBe(false);
  });

  it("o eco que alcança a tela vale, e encerra o voo", () => {
    anotarCapEmVoo("o1", 108);
    expect(capDoEventoVale("o1", 108)).toBe(true);
    // terminado o voo, o realtime volta a mandar — inclusive o que vier
    // de outro aparelho
    expect(capDoEventoVale("o1", 200)).toBe(true);
  });

  it("uma obra não fala pela outra", () => {
    anotarCapEmVoo("o1", 108);
    expect(capDoEventoVale("o2", 3)).toBe(true);
  });

  // Sem a janela, um aviso perdido (queda de websocket, aba dormindo)
  // deixaria a obra surda ao realtime até recarregar.
  it("o voo expira sozinho", () => {
    const agora = 1_000_000;
    anotarCapEmVoo("o1", 108, agora);
    expect(capDoEventoVale("o1", 105, agora + 14_000)).toBe(false);
    expect(capDoEventoVale("o1", 105, agora + 16_000)).toBe(true);
  });

  it("o valor é comparado como número, e não como texto", () => {
    anotarCapEmVoo("o1", "108");
    expect(capDoEventoVale("o1", 108)).toBe(true);
  });

  it("esquecerCapsEmVoo limpa tudo", () => {
    anotarCapEmVoo("o1", 108);
    esquecerCapsEmVoo();
    expect(capDoEventoVale("o1", 105)).toBe(true);
  });
});
