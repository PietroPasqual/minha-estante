import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../store/useStore";
import { useAtalhoPaleta } from "./useAtalhoPaleta";

// jsdom não implementa matchMedia — é por isso que o `useTelaLarga` vive
// dentro de try/catch. Aqui ele é montado à mão para exercitar os dois
// lados do piso.
function comLargura(largo) {
  window.matchMedia = (consulta) => ({
    matches: largo,
    media: consulta,
    addEventListener() {},
    removeEventListener() {},
  });
}

function Tela() {
  useAtalhoPaleta();
  return <div>tela</div>;
}

const apertar = (tecla, extra = {}) => fireEvent.keyDown(window, { key: tecla, ...extra });
const aberta = () => useStore.getState().paletaAberta;

beforeEach(() => {
  useStore.setState({ paletaAberta: false });
});

afterEach(() => {
  cleanup();
  delete window.matchMedia;
  document.body.innerHTML = "";
});

// ---------- este hook é o portão do recurso ----------
// Sem ele a paleta não tem como abrir. Por isso a decisão de "só no PC"
// é testada AQUI e em nenhum outro lugar — o componente não sabe onde
// está, e não precisa saber.
describe("o atalho só existe no PC", () => {
  it("na tela larga, ⌘K abre", () => {
    comLargura(true);
    render(<Tela />);
    apertar("k", { metaKey: true });
    expect(aberta()).toBe(true);
  });

  it("Ctrl+K abre também — nem todo PC é Mac", () => {
    comLargura(true);
    render(<Tela />);
    apertar("k", { ctrlKey: true });
    expect(aberta()).toBe(true);
  });

  it("no celular, a mesma tecla não faz nada", () => {
    comLargura(false);
    render(<Tela />);
    apertar("k", { metaKey: true });
    apertar("/");
    expect(aberta()).toBe(false);
  });

  it("sem matchMedia nenhum, cai no estreito em vez de quebrar", () => {
    delete window.matchMedia;
    expect(() => render(<Tela />)).not.toThrow();
    apertar("k", { metaKey: true });
    expect(aberta()).toBe(false);
  });

  it("desmontado, para de escutar", () => {
    comLargura(true);
    const { unmount } = render(<Tela />);
    unmount();
    apertar("k", { metaKey: true });
    expect(aberta()).toBe(false);
  });
});

describe("a barra abre, menos quando é para escrever uma barra", () => {
  it("fora de campo, `/` abre", () => {
    comLargura(true);
    render(<Tela />);
    apertar("/");
    expect(aberta()).toBe(true);
  });

  // ---------- o defeito que isto evita ----------
  // Sem a checagem, digitar "Vol. 3 / cap. 12" no formulário abriria a
  // paleta no meio da frase e engoliria a barra.
  it("dentro de um campo de texto, `/` é só uma barra", () => {
    comLargura(true);
    render(<Tela />);
    const campo = document.createElement("input");
    document.body.appendChild(campo);
    campo.focus();
    apertar("/");
    expect(aberta()).toBe(false);
  });

  it("dentro de uma área de texto também", () => {
    comLargura(true);
    render(<Tela />);
    const area = document.createElement("textarea");
    document.body.appendChild(area);
    area.focus();
    apertar("/");
    expect(aberta()).toBe(false);
  });

  // O acorde é diferente da tecla solta: ninguém digita ⌘K sem querer,
  // então ele vale mesmo com o foco num campo.
  it("⌘K vale mesmo escrevendo", () => {
    comLargura(true);
    render(<Tela />);
    const campo = document.createElement("input");
    document.body.appendChild(campo);
    campo.focus();
    apertar("k", { metaKey: true });
    expect(aberta()).toBe(true);
  });

  it("uma tecla qualquer não abre nada", () => {
    comLargura(true);
    render(<Tela />);
    apertar("k");
    apertar("a");
    apertar("Enter");
    expect(aberta()).toBe(false);
  });
});

// ---------- dois modais empilhados brigam ----------
// Os dois prendem o Tab e os dois escutam o ESC na janela: uma tecla
// fecharia os dois. A checagem olha o DOM (`.overlay`) em vez de uma
// lista de bandeiras porque a lista envelhece — o próximo modal nasceria
// fora dela e só quem usa teclado veria o defeito.
describe("não abre por cima de outro modal", () => {
  it("com um modal na tela, o atalho fica quieto", () => {
    comLargura(true);
    render(<Tela />);
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    document.body.appendChild(overlay);

    apertar("k", { metaKey: true });
    apertar("/");
    expect(aberta()).toBe(false);
  });

  it("fechado o modal, o atalho volta", () => {
    comLargura(true);
    render(<Tela />);
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    document.body.appendChild(overlay);
    apertar("k", { metaKey: true });
    expect(aberta()).toBe(false);

    overlay.remove();
    apertar("k", { metaKey: true });
    expect(aberta()).toBe(true);
  });
});

describe("o navegador não leva a tecla junto", () => {
  it("⌘K não vai para a barra de endereço", () => {
    comLargura(true);
    render(<Tela />);
    const evento = new KeyboardEvent("keydown", {
      key: "k",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);
  });
});
