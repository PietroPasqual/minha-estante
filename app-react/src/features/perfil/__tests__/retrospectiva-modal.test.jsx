import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const leiturasDesde = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/statsService", () => ({
  leiturasDesde: (...a) => leiturasDesde(...a),
}));
vi.mock("../../../hooks/useEstatisticas", () => ({
  useEstatisticas: () => ({ numeros: null, respondeu: true }),
}));

import { useStore } from "../../../store/useStore";
import RetrospectivaModal from "../RetrospectivaModal";

// ---------- A retrospectiva, na tela ----------
// A conta já tem teste próprio (`lib/retrospectiva.test.js`) e o cartão
// também (`lib/cartaoRetrospectiva.test.js`). O que sobra para aqui é o
// que só a tela faz: andar de uma tela para a outra, com botão e com
// seta; dizer onde a pessoa está; e transformar o cartão em arquivo —
// compartilhado quando o aparelho sabe, baixado quando não sabe.

const mostrarToast = vi.fn();
const fecharRetrospectiva = vi.fn();

const local = (...a) => new Date(...a).toISOString();

const OBRAS = [
  {
    id: "a",
    name: "Vagabond",
    tipo: "manga",
    chapter: 37,
    status: "finalizado",
    created_at: local(2025, 1, 3),
    finalizacoes: [local(2025, 2, 20)],
    rating: 10,
    cover_url: "https://capas/a.jpg",
    tags: ["Ação"],
  },
];
const LEITURAS = [
  { obra_id: "a", delta: 30, created_at: local(2025, 2, 10) },
  { obra_id: "a", delta: 7, created_at: local(2025, 2, 11) },
];

const montar = (ano = 2025, estado = {}) => {
  useStore.setState({
    user: { id: "eu", user_metadata: { display_name: "Ana" } },
    perfil: { username: "ana", cor_destaque: "jade", avatar_url: null, banner_url: null },
    obras: OBRAS,
    leituras: LEITURAS,
    mostrarToast,
    fecharRetrospectiva,
    ...estado,
  });
  return render(<RetrospectivaModal ano={ano} />);
};

const proximo = () => fireEvent.click(screen.getByRole("button", { name: "Próximo" }));
const anterior = () => fireEvent.click(screen.getByRole("button", { name: "Anterior" }));

beforeEach(() => {
  vi.clearAllMocks();
  leiturasDesde.mockResolvedValue(LEITURAS);
});
afterEach(cleanup);

describe("a sequência", () => {
  it("pede as leituras do ano inteiro, a partir de 1º de janeiro LOCAL", async () => {
    montar(2025);
    await waitFor(() =>
      expect(leiturasDesde).toHaveBeenCalledWith(new Date(2025, 0, 1, 0, 0, 0, 0).toISOString())
    );
  });

  it("é um diálogo com nome, e abre na capa do ano", async () => {
    const { container } = montar(2025);
    const m = container.querySelector(".modal");
    expect(m.getAttribute("role")).toBe("dialog");
    expect(m.getAttribute("aria-label")).toBe("Retrospectiva de 2025");
    await waitFor(() => expect(screen.getByText("Retrospectiva")).toBeTruthy());
    expect(screen.getByText("2025")).toBeTruthy();
    expect(screen.getByText(/O seu ano em leituras, Ana/)).toBeTruthy();
  });

  it("anda para frente e para trás, e diz em que tela está", async () => {
    montar(2025);
    await waitFor(() => expect(screen.getByText(/Tela 1 de/)).toBeTruthy());
    // na primeira, não há para onde voltar
    expect(screen.getByRole("button", { name: "Anterior" }).disabled).toBe(true);
    proximo();
    expect(screen.getByText(/Tela 2 de/)).toBeTruthy();
    expect(screen.getByText("Você leu")).toBeTruthy();
    anterior();
    expect(screen.getByText(/Tela 1 de/)).toBeTruthy();
  });

  // Teclado no diálogo inteiro, e não só nos botões: quem está lendo com
  // o foco na caixa também anda.
  it("as setas andam pelas telas", async () => {
    const { container } = montar(2025);
    await waitFor(() => expect(screen.getByText(/Tela 1 de/)).toBeTruthy());
    const dialogo = container.querySelector(".modal");
    fireEvent.keyDown(dialogo, { key: "ArrowRight" });
    expect(screen.getByText(/Tela 2 de/)).toBeTruthy();
    fireEvent.keyDown(dialogo, { key: "ArrowLeft" });
    expect(screen.getByText(/Tela 1 de/)).toBeTruthy();
    // e não passam do começo
    fireEvent.keyDown(dialogo, { key: "ArrowLeft" });
    expect(screen.getByText(/Tela 1 de/)).toBeTruthy();
  });

  it("mostra o que a conta achou: o que leu, o que terminou e o maior dia", async () => {
    montar(2025);
    await waitFor(() => expect(screen.getByText(/Tela 1 de/)).toBeTruthy());
    proximo();
    expect(screen.getByText("37")).toBeTruthy();
    expect(screen.getByText("cap. de Mangá/Manhwa")).toBeTruthy();
    proximo();
    expect(screen.getByText("Você terminou")).toBeTruthy();
    expect(screen.getByAltText("Capa de Vagabond")).toBeTruthy();
    proximo();
    expect(screen.getByText("O maior dia")).toBeTruthy();
    expect(screen.getByText(/num dia só/)).toBeTruthy();
  });

  it("na última tela o botão vira Compartilhar", async () => {
    montar(2025);
    await waitFor(() => expect(screen.getByText(/Tela 1 de/)).toBeTruthy());
    const quantas = Number(screen.getByText(/Tela 1 de/).textContent.match(/de (\d+)/)[1]);
    for (let i = 1; i < quantas; i++) proximo();
    expect(screen.queryByRole("button", { name: "Próximo" })).toBe(null);
    expect(screen.getByRole("button", { name: "Compartilhar" })).toBeTruthy();
  });
});

describe("o ano sem nada", () => {
  it("é uma tela só, que diz isso — e ela já é a do compartilhar", async () => {
    leiturasDesde.mockResolvedValue([]);
    montar(2019);
    await waitFor(() => expect(screen.getByText("Um ano sem leituras registradas.")).toBeTruthy());
    expect(screen.getByText("Tela 1 de 1")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Compartilhar" })).toBeTruthy();
  });
});

describe("quando a busca falha", () => {
  it("diz que não deu, e não desenha uma retrospectiva vazia como se fosse verdade", async () => {
    leiturasDesde.mockRejectedValue(new Error("rede"));
    montar(2025);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/não foi possível/i));
    expect(screen.queryByRole("button", { name: "Próximo" })).toBe(null);
  });
});

// ---------- o cartão ----------
// O jsdom não tem canvas: `getContext` devolve `null` e `toBlob` não
// existe. Os dois entram aqui de mentira, e o que se prova é o caminho —
// desenhou, virou arquivo, e foi para o lugar certo.
describe("compartilhar", () => {
  const blob = new Blob(["png"], { type: "image/png" });

  const comCanvas = () => {
    const ctx = new Proxy(
      { measureText: () => ({ width: 10 }) },
      { get: (alvo, k) => alvo[k] || (() => {}), set: () => true }
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx);
    HTMLCanvasElement.prototype.toBlob = function (cb) {
      cb(blob);
    };
  };

  const irAteOFim = async () => {
    await waitFor(() => expect(screen.getByText(/Tela 1 de/)).toBeTruthy());
    const quantas = Number(screen.getByText(/Tela 1 de/).textContent.match(/de (\d+)/)[1]);
    for (let i = 1; i < quantas; i++) proximo();
    fireEvent.click(screen.getByRole("button", { name: "Compartilhar" }));
  };

  beforeEach(() => {
    comCanvas();
    // O jsdom não busca imagem: a `Image` de verdade nunca chama `onload`
    // nem `onerror`, e a geração ficaria esperando o relógio do
    // `carregarImagem` estourar. Esta falha na hora — que é o caso da
    // capa sem CORS, o mesmo que o cartão desenha como quadrado.
    vi.stubGlobal(
      "Image",
      class {
        set src(_v) {
          Promise.resolve().then(() => this.onerror && this.onerror());
        }
      }
    );
    vi.stubGlobal("URL", { ...URL, createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    delete HTMLCanvasElement.prototype.toBlob;
  });

  it("no aparelho que sabe compartilhar arquivo, manda o PNG", async () => {
    const share = vi.fn(async () => {});
    vi.stubGlobal("navigator", {
      ...navigator,
      share,
      canShare: (d) => Array.isArray(d.files) && d.files.length === 1,
    });
    montar(2025);
    await irAteOFim();
    await waitFor(() => expect(share).toHaveBeenCalled());
    const arquivo = share.mock.calls[0][0].files[0];
    expect(arquivo.name).toBe("retrospectiva-2025.png");
    expect(arquivo.type).toBe("image/png");
    expect(mostrarToast).not.toHaveBeenCalled();
  });

  it("no que não sabe, baixa o arquivo em vez de falhar", async () => {
    vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined });
    const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    montar(2025);
    await irAteOFim();
    await waitFor(() => expect(clique).toHaveBeenCalled());
    expect(mostrarToast).not.toHaveBeenCalled();
  });

  // Fechar o menu do sistema é a pessoa desistindo, e não um erro para
  // avisar com toast.
  it("desistir do menu de compartilhar não vira aviso de erro", async () => {
    const abortar = Object.assign(new Error("cancelou"), { name: "AbortError" });
    vi.stubGlobal("navigator", {
      ...navigator,
      share: vi.fn(async () => {
        throw abortar;
      }),
      canShare: () => true,
    });
    montar(2025);
    await irAteOFim();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Compartilhar" }).disabled).toBe(false)
    );
    expect(mostrarToast).not.toHaveBeenCalled();
  });

  it("sem canvas no aparelho, avisa em vez de não fazer nada", async () => {
    HTMLCanvasElement.prototype.getContext = () => null;
    vi.stubGlobal("navigator", { ...navigator, share: undefined, canShare: undefined });
    montar(2025);
    await irAteOFim();
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith("Não foi possível gerar a imagem.")
    );
  });
});
