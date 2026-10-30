import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act } from "@testing-library/react";

import AvatarCropModal from "../AvatarCropModal";

// ---------- o modal de corte ----------
// Ele desenha a foto num canvas e exporta com `toBlob`, que é
// assíncrono. Entre o clique em "Usar esta foto" e o arquivo pronto cabe
// um cancelamento — e cabia também uma imagem que o navegador não
// consegue abrir, que só estourava lá no `drawImage`.

const carregar = (w = 800, h = 600) => {
  const img = document.querySelector(".crop-area img");
  Object.defineProperty(img, "naturalWidth", { value: w, configurable: true });
  Object.defineProperty(img, "naturalHeight", { value: h, configurable: true });
  fireEvent.load(img);
  return img;
};

const botaoUsar = () => screen.getByRole("button", { name: /usar esta foto/i });
const botaoCancelar = () => screen.getByRole("button", { name: /cancelar/i });

let soltarBlob; // segura o `toBlob` para o teste decidir quando ele volta

beforeEach(() => {
  soltarBlob = null;
  globalThis.HTMLCanvasElement.prototype.getContext = () => ({ drawImage: vi.fn() });
  globalThis.HTMLCanvasElement.prototype.toBlob = function (cb) {
    soltarBlob = () => cb(new Blob(["x"], { type: "image/jpeg" }));
  };
});

afterEach(cleanup);

describe("cancelar durante a exportação", () => {
  // `toBlob` é assíncrono e o "Cancelar" não o interrompia: o modal
  // fechava e, meio segundo depois, o `onSave` era chamado assim mesmo.
  // A foto subia depois de a pessoa ter desistido.
  it("não chama onSave depois do cancelamento", () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const { unmount } = render(
      <AvatarCropModal src="blob:x" onSave={onSave} onCancel={onCancel} />
    );
    carregar();
    fireEvent.click(botaoUsar());

    fireEvent.click(botaoCancelar());
    expect(onCancel).toHaveBeenCalled();
    unmount(); // é o que o pai faz ao receber o onCancel

    act(() => soltarBlob());
    expect(onSave, "a foto subiu depois de a pessoa cancelar").not.toHaveBeenCalled();
  });

  it("mas chama onSave normalmente quando ninguém cancela", () => {
    const onSave = vi.fn();
    render(<AvatarCropModal src="blob:x" onSave={onSave} onCancel={vi.fn()} />);
    carregar();
    fireEvent.click(botaoUsar());
    act(() => soltarBlob());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0].type).toBe("image/jpeg");
  });
});

describe("imagem que o navegador não abre", () => {
  // Alguns formatos corrompidos disparam `load` com 0x0 em vez de
  // `error`, e o estouro só aparecia lá no `drawImage`.
  it("load com 0x0 vira aviso, e não erro no canvas", () => {
    render(<AvatarCropModal src="blob:x" onSave={vi.fn()} onCancel={vi.fn()} />);
    carregar(0, 0);
    expect(screen.getByRole("alert").textContent).toMatch(/não foi possível abrir/i);
    expect(botaoUsar().disabled).toBe(true);
  });

  it("o evento de erro da imagem também avisa", () => {
    render(<AvatarCropModal src="blob:x" onSave={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.error(document.querySelector(".crop-area img"));
    expect(screen.getByRole("alert").textContent).toMatch(/não foi possível abrir/i);
  });

  it("drawImage que estoura não derruba a tela", () => {
    globalThis.HTMLCanvasElement.prototype.getContext = () => ({
      drawImage: () => {
        throw new Error("broken image");
      },
    });
    const onSave = vi.fn();
    render(<AvatarCropModal src="blob:x" onSave={onSave} onCancel={vi.fn()} />);
    carregar();
    fireEvent.click(botaoUsar());
    expect(screen.getByRole("alert").textContent).toMatch(/não foi possível abrir/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  // `toBlob` entrega `null` quando não consegue codificar. Sem isto o
  // modal ficava em "Salvando…" para sempre, sem dizer nada.
  it("blob nulo vira aviso, e não silêncio", () => {
    globalThis.HTMLCanvasElement.prototype.toBlob = function (cb) {
      soltarBlob = () => cb(null);
    };
    const onSave = vi.fn();
    render(<AvatarCropModal src="blob:x" onSave={onSave} onCancel={vi.fn()} />);
    carregar();
    fireEvent.click(botaoUsar());
    act(() => soltarBlob());
    expect(screen.getByRole("alert").textContent).toMatch(/não foi possível preparar/i);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("dimensões máximas", () => {
  // Uma foto de 12000x12000 ocupa uns 576 MB só para ser decodificada, e
  // a saída tem 480 px de lado de qualquer jeito.
  it("recusa imagem enorme, com o motivo", () => {
    render(<AvatarCropModal src="blob:x" onSave={vi.fn()} onCancel={vi.fn()} />);
    carregar(12000, 12000);
    expect(screen.getByRole("alert").textContent).toMatch(/grande demais/i);
    expect(botaoUsar().disabled).toBe(true);
  });

  it("uma foto de celular passa", () => {
    render(<AvatarCropModal src="blob:x" onSave={vi.fn()} onCancel={vi.fn()} />);
    carregar(4032, 3024);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(botaoUsar().disabled).toBe(false);
  });
});

// ---------- enquadrar pelo teclado ----------
// Arrastar não existe para quem usa teclado. As setas movem a foto, e
// nunca para fora do quadrado (o mesmo `limitarOffset` do arraste).
describe("as setas movem o enquadramento", () => {
  it("a seta para a direita mostra mais do lado direito da foto", () => {
    render(<AvatarCropModal src="blob:x" onCancel={vi.fn()} onSave={vi.fn()} />);
    const img = carregar(800, 600);
    const antes = img.style.transform;
    const area = screen.getByRole("application", { name: "Área de corte da foto" });
    fireEvent.keyDown(area, { key: "ArrowRight" });
    expect(img.style.transform).not.toBe(antes);
    // empurrar até a borda para; mais setas não passam do limite
    for (let i = 0; i < 100; i++) fireEvent.keyDown(area, { key: "ArrowRight", shiftKey: true });
    const noLimite = img.style.transform;
    fireEvent.keyDown(area, { key: "ArrowRight" });
    expect(img.style.transform).toBe(noLimite);
  });

  it("sem moldura em uso, nada é desenhado por cima", () => {
    render(<AvatarCropModal src="blob:x" onCancel={vi.fn()} onSave={vi.fn()} />);
    expect(document.querySelector(".crop-moldura")).toBeNull();
  });
});
