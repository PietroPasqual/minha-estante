import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import CitacaoModal from "../CitacaoModal";

// ---------- citação em cartão, na tela ----------
// O desenho está provado em `lib/cartaoCitacao.test.js`. Aqui: o trecho
// começa vazio, resenha e anotação só entram por botão (com o aviso do
// que está em jogo), e o Compartilhar gera o arquivo e o entrega.
const obra = {
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  chapter: 112,
  cover_url: null,
  resenha: "Uma obra-prima.",
  resenha_spoiler: true,
  notes: "parei na cena do eclipse",
  notes_publica: false,
};

let desenhos;
const getContext = HTMLCanvasElement.prototype.getContext;
const toBlob = HTMLCanvasElement.prototype.toBlob;
const fechar = vi.fn();
const mostrarToast = vi.fn();

beforeEach(() => {
  desenhos = [];
  HTMLCanvasElement.prototype.getContext = function () {
    const ctx = {
      beginPath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      closePath() {},
      fill() {},
      stroke() {},
      fillRect() {},
      drawImage() {},
      fillText: (t) => desenhos.push(String(t)),
      measureText: (t) => ({ width: String(t).length * 20 }),
    };
    return ctx;
  };
  HTMLCanvasElement.prototype.toBlob = function (cb) {
    cb(new Blob(["png"], { type: "image/png" }));
  };
  useStore.setState({
    citacaoObra: obra,
    fecharCitacao: fechar,
    perfil: { username: "ana", cor_destaque: null },
    user: { id: "u1" },
    mostrarToast,
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  HTMLCanvasElement.prototype.getContext = getContext;
  HTMLCanvasElement.prototype.toBlob = toBlob;
  delete navigator.share;
  delete navigator.canShare;
});

describe("o cartão de citação", () => {
  it("abre com o trecho vazio, a referência no capítulo atual e o Compartilhar travado", () => {
    render(<CitacaoModal />);
    expect(screen.getByLabelText("Trecho").value).toBe("");
    expect(screen.getByLabelText("De onde é (opcional)").value).toBe("Capítulo 112");
    expect(screen.getByRole("button", { name: "Compartilhar" }).disabled).toBe(true);
  });

  it("a prévia é desenhada com o que se digita", () => {
    render(<CitacaoModal />);
    fireEvent.change(screen.getByLabelText("Trecho"), { target: { value: "Lute." } });
    expect(desenhos).toContain("Lute.");
    expect(desenhos).toContain("Berserk");
  });

  it("a resenha com spoiler entra por botão, e avisa", () => {
    render(<CitacaoModal />);
    fireEvent.click(screen.getByRole("button", { name: "Usar minha resenha" }));
    expect(screen.getByLabelText("Trecho").value).toBe("Uma obra-prima.");
    expect(screen.getByRole("status").textContent).toMatch(/spoiler/);
  });

  it("a anotação privada entra por botão, e avisa que é privada", () => {
    render(<CitacaoModal />);
    fireEvent.click(screen.getByRole("button", { name: "Usar minha anotação" }));
    expect(screen.getByRole("status").textContent).toMatch(/privada/);
  });

  it("sem resenha nem anotação, não há atalho", () => {
    useStore.setState({ citacaoObra: { ...obra, resenha: null, notes: "" } });
    render(<CitacaoModal />);
    expect(screen.queryByRole("button", { name: /Usar minha/ })).toBeNull();
  });

  it("compartilha o PNG pelo menu do aparelho quando ele aceita arquivo", async () => {
    navigator.canShare = vi.fn(() => true);
    navigator.share = vi.fn(async () => {});
    render(<CitacaoModal />);
    fireEvent.change(screen.getByLabelText("Trecho"), { target: { value: "Lute." } });
    fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
    await waitFor(() => expect(navigator.share).toHaveBeenCalled());
    const [{ files, title }] = navigator.share.mock.calls[0];
    expect(files[0].name).toBe("citacao.png");
    expect(title).toBe("Citação de Berserk");
    expect(mostrarToast).not.toHaveBeenCalled();
  });

  it("desistir do menu de compartilhar não é erro", async () => {
    navigator.canShare = vi.fn(() => true);
    navigator.share = vi.fn(async () => {
      throw Object.assign(new Error("x"), { name: "AbortError" });
    });
    render(<CitacaoModal />);
    fireEvent.change(screen.getByLabelText("Trecho"), { target: { value: "Lute." } });
    fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Compartilhar" }).disabled).toBe(false)
    );
    expect(mostrarToast).not.toHaveBeenCalled();
  });
});
