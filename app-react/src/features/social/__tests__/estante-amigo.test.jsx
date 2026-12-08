import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, waitFor } from "@testing-library/react";

const obrasDoAmigo = vi.fn();
const curtidasDe = vi.fn();
vi.mock("../../../services/socialService", () => ({
  obrasDoAmigo: (...a) => obrasDoAmigo(...a),
  curtidasDe: (...a) => curtidasDe(...a),
  alternarCurtida: vi.fn(async () => {}),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import EstanteAmigo from "../EstanteAmigo";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    amigoAberto: { id: "A", nome: "Amigo A" },
    // A tela passou a perguntar se HÁ estante para ver antes de pedi-la
    // (podeVerEstante, em lib/relacao.js). Sem amizade aceita ela mostra
    // "Estante fechada" e não chega a chamar o serviço — que é o
    // comportamento certo, e faria este teste de concorrência não ter o
    // que testar.
    amizades: [
      { de: "eu", para: "A", status: "aceita" },
      { de: "eu", para: "B", status: "aceita" },
    ],
    seguindo: new Set(),
    nomes: {},
    naoLidas: [],
    fecharEstanteAmigo: vi.fn(),
    importarDoAmigo: vi.fn(),
    mostrarToast: vi.fn(),
    abrirEstanteAmigo: vi.fn(),
    abrirChat: vi.fn(),
    ...p,
  });

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(cleanup);

// Trocar de amigo rápido não pode deixar as curtidas do amigo ANTERIOR,
// respondendo atrasadas, sobrescreverem as do amigo novo — o `vivo` da
// primeira busca (obras) não protegia a SEGUNDA (curtidas), que é a que
// termina de gravar o mapa inteiro por cima.
describe("trocar de amigo rápido não deixa curtidas velhas sobrescreverem as novas", () => {
  it("curtidas de A, chegando depois de já estar em B, não apagam as de B", async () => {
    let resolverCurtidasA;
    obrasDoAmigo.mockImplementation(async (id) => [{ id: id + "-obra1", status: "lendo" }]);
    curtidasDe.mockImplementation((ids) => {
      if (ids[0] === "A-obra1") return new Promise((r) => (resolverCurtidasA = r));
      return Promise.resolve({ "B-obra1": { n: 9, eu: true } });
    });

    montar();
    const { container, rerender } = render(<EstanteAmigo />);

    // ---------- a corrida precisa ser MONTADA, não torcida ----------
    // O efeito tem duas checagens de `vivo`: uma depois de
    // `obrasDoAmigo`, outra depois de `curtidasDe`. Quem este teste
    // guarda é a SEGUNDA — a que impede o mapa de curtidas do amigo
    // anterior de sobrescrever o do novo.
    //
    // Para chegar até ela, a primeira busca de A tem de ter terminado
    // ANTES da troca; senão a primeira checagem barra tudo e a segunda
    // nunca roda. Sem esta espera o teste dependia de quando o React
    // resolve o efeito, e isso mudou: no React 18 a primeira busca de A
    // terminava a tempo por acidente de agendamento, e no 19 não —
    // `curtidasDe` passava a ser chamado só para B, e o teste quebrava
    // sem que nada no app tivesse regredido.
    await waitFor(() => expect(curtidasDe).toHaveBeenCalledWith(["A-obra1"], "eu"));

    await act(async () => {
      useStore.setState({ amigoAberto: { id: "B", nome: "Amigo B" } });
      rerender(<EstanteAmigo />);
    });

    await waitFor(() => expect(container.textContent).toContain("❤ 9"));

    // só agora a resposta atrasada do amigo A chega
    await act(async () => {
      resolverCurtidasA({ "A-obra1": { n: 1, eu: false } });
    });

    expect(container.textContent).toContain("❤ 9");
    expect(container.textContent).not.toContain("♡ 0");
  });
});

// ---------- a estante fechada não mente sobre quem a fechou ----------
// Antes deste eixo existir, a recusa do banco caía no vazio de baixo e
// a tela dizia "ainda não cadastrou nenhuma obra" — uma frase falsa
// sobre outra pessoa, e a única explicação que ela recebia.
describe("estante fechada", () => {
  it("sem relação que abra, nem pede a estante ao serviço", async () => {
    obrasDoAmigo.mockResolvedValue([]);
    montar({ amizades: [], nomes: {} });
    const { container } = render(<EstanteAmigo />);

    await waitFor(() => expect(container.textContent).toContain("Estante fechada"));
    expect(container.textContent).not.toContain("ainda não cadastrou");
    expect(obrasDoAmigo).not.toHaveBeenCalled();
  });

  it("estante pública abre para quem não é amigo", async () => {
    obrasDoAmigo.mockResolvedValue([{ id: "o1", name: "Berserk", status: "lendo" }]);
    curtidasDe.mockResolvedValue({});
    montar({ amizades: [], nomes: { A: { nome: "Amigo A", estanteVisivel: "publico" } } });
    const { container } = render(<EstanteAmigo />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(obrasDoAmigo).toHaveBeenCalledWith("A");
  });

  it("privado fecha até para o amigo — é o que faz o controle valer", async () => {
    obrasDoAmigo.mockResolvedValue([{ id: "o1", name: "Berserk", status: "lendo" }]);
    montar({ nomes: { A: { nome: "Amigo A", estanteVisivel: "privado" } } });
    const { container } = render(<EstanteAmigo />);

    await waitFor(() => expect(container.textContent).toContain("Estante fechada"));
    expect(obrasDoAmigo).not.toHaveBeenCalled();
  });
});

// ---------- "＋ Adicionar" só no que ainda não é seu ----------
// O botão aparecia em toda obra do amigo, inclusive na que a pessoa já
// acompanha — e tocar nele só rendia o toast de "já está na sua
// estante". No lugar, onde ela está: é a comparação que veio buscar.
describe("a obra do amigo que você já tem", () => {
  it("troca o “＋ Adicionar” por onde você está nela", async () => {
    obrasDoAmigo.mockResolvedValue([
      { id: "x1", name: "Berserk", tipo: "manga", status: "lendo", chapter: 210 },
      { id: "x2", name: "Vagabond", tipo: "manga", status: "lendo", chapter: 30 },
    ]);
    curtidasDe.mockResolvedValue({});
    montar({ obras: [{ id: "m1", name: "Berserk", tipo: "manga", chapter: 374 }] });
    const { container, getAllByText } = render(<EstanteAmigo />);
    await waitFor(() => expect(container.textContent).toContain("Vagabond"));
    expect(container.querySelector(".na-sua-estante").textContent).toBe("✓ você: cap. 374");
    expect(getAllByText("＋ Adicionar"), "só a obra que você não tem oferece").toHaveLength(1);
  });
});

// ---------- descobrir na estante do amigo ----------
describe("busca e filtros na estante do amigo", () => {
  const montarCom = async () => {
    obrasDoAmigo.mockResolvedValue([
      { id: "x1", name: "Berserk", tipo: "manga", status: "lendo", chapter: 210 },
      { id: "x2", name: "Vagabond", tipo: "manga", status: "lendo", chapter: 30 },
      { id: "x3", name: "Monster", tipo: "manga", status: "finalizado", chapter: 162 },
    ]);
    curtidasDe.mockResolvedValue({});
    montar({ obras: [{ id: "m1", name: "Berserk", tipo: "manga", chapter: 374 }] });
    const r = render(<EstanteAmigo />);
    await waitFor(() => expect(r.container.textContent).toContain("Vagabond"));
    return r;
  };
  const titulos = (c) => [...c.querySelectorAll("h3")].map((h) => h.textContent);

  it("“Só dele” mostra o que você ainda não tem", async () => {
    const { container, getByRole } = await montarCom();
    act(() => getByRole("radio", { name: /Só dele/ }).click());
    expect(titulos(container).sort()).toEqual(["Monster", "Vagabond"]);
  });

  it("“Em comum” mostra o que os dois têm", async () => {
    const { container, getByRole } = await montarCom();
    act(() => getByRole("radio", { name: /Em comum/ }).click());
    expect(titulos(container)).toEqual(["Berserk"]);
  });

  it("a busca filtra pelo nome", async () => {
    const { container, getByLabelText } = await montarCom();
    const { fireEvent } = await import("@testing-library/react");
    fireEvent.change(getByLabelText(/Buscar na estante de/), { target: { value: "mons" } });
    expect(titulos(container)).toEqual(["Monster"]);
  });
});
