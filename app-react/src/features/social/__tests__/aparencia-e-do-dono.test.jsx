import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

const obrasDoAmigo = vi.fn(async () => []);
const aparenciaDe = vi.fn(async () => null);
const nomesDe = vi.fn(async () => ({}));

vi.mock("../../../services/socialService", () => ({
  // A `MaratonaCard` do perfil pergunta por ela; o dublê precisa
  // ter a mesma superfície do módulo, senão a chamada é `undefined()`.
  estatisticasDe: vi.fn(async () => null),
  obrasDoAmigo: (...a) => obrasDoAmigo(...a),
  aparenciaDe: (...a) => aparenciaDe(...a),
  nomesDe: (...a) => nomesDe(...a),
  curtidasDe: vi.fn(async () => ({})),
  alternarCurtida: vi.fn(async () => {}),
  registrarVisita: vi.fn(),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));
vi.mock("../../../services/colecaoService", () => ({
  // Idem, para a `ListaDestaqueCard`.
  listaPublica: vi.fn(async () => []),
  listasDoPerfil: vi.fn(async () => []),
  listaDoPerfil: vi.fn(async () => []),
}));

import { useStore } from "../../../store/useStore";
import { PALETA_PERFIL } from "../../../lib/paletaPerfil";
import PerfilAmigo from "../PerfilAmigo";
import Perfil from "../../perfil/Perfil";
import { OCULTOS } from "../../perfil/modulos";

// ---------- A REGRA CENTRAL ----------
// A aparência pertence a quem é dono da estante, e é pública: todo mundo
// que entra no perfil de A vê o que A escolheu. Desde que a cor virou o
// acento do app, ela pinta a tela INTEIRA de quem visita enquanto A está
// aberto — cabeçalho, rail e barra de baixo inclusive.
//
// O que a regra virou, então, não é "não pinta": é "pinta, e SAI". A cor
// tem de poder ser trocada e retirada a qualquer momento, e é isso que
// os testes daqui guardam. Os três modos de errar:
//
//   - deixar a cor grudada ao sair do perfil
//   - mostrar a de A no perfil de B
//   - deixar uma resposta atrasada de A pintar B
//
// E o que torna os três possíveis de evitar: a cor mora num CONTÊINER e
// nunca no `<html>` ou no `<body>`. Um elemento que desmonta leva a
// variável junto; uma variável no documento fica. Esse teste está aqui
// embaixo e é o alicerce dos outros — daí ele não ter mudado com esta
// entrega, e ficar mais importante e não menos.
//
// A tela inteira pintada é fotografada pelo harness, não medida aqui:
// `docs/web/telas/capturar-aparencia.mjs`, alvos `amigo` e `voltou`.

const AMEIXA = PALETA_PERFIL.find((c) => c.id === "ameixa");
const JADE = PALETA_PERFIL.find((c) => c.id === "jade");

const obra = (id, nome) => ({
  id,
  name: nome,
  favorite: true,
  tags: [],
  status: "lendo",
  cover_url: null,
  updated_at: "2026-08-01T00:00:00Z",
});

const abrirPerfilDe = (id, extra = {}) =>
  useStore.setState({
    user: { id: "visitante" },
    perfil: { user_id: "visitante", cor_destaque: null, destaques: null, titulo: null },
    obras: [],
    amigoPerfilAberto: { id, nome: id },
    amizades: [{ de: "visitante", para: id, status: "aceita" }],
    seguindo: new Set(),
    bloqueados: new Set(),
    nomes: { [id]: { nome: id, estanteVisivel: "amigos" } },
    aparencias: {},
    abaPerfil: "perfil",
    ...extra,
  });

const pagina = (container) => container.querySelector(".perfil-page");
const capasDaVitrine = (container) =>
  [...container.querySelectorAll(".perfil-destaque-nome")].map((n) => n.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  obrasDoAmigo.mockResolvedValue([]);
  aparenciaDe.mockResolvedValue(null);
  nomesDe.mockResolvedValue({});
  document.documentElement.removeAttribute("style");
});
afterEach(cleanup);

describe("quem visita o perfil de A vê a aparência de A", () => {
  it("a cor, o título e a vitrine que A escolheu", async () => {
    obrasDoAmigo.mockResolvedValue([obra("o1", "Berserk"), obra("o2", "Vagabond")]);
    aparenciaDe.mockResolvedValue({
      titulo: "Maratonista",
      cor: "ameixa",
      destaques: ["o2", "o1"],
    });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);

    await waitFor(() =>
      expect(pagina(container).style.getPropertyValue("--acento-claro")).toBe(AMEIXA.claro)
    );
    expect(container.querySelector(".selo-titulo").textContent).toBe("Maratonista");
    // a ORDEM é a que A escolheu, e não a da estante
    expect(capasDaVitrine(container)).toEqual(["Vagabond", "Berserk"]);
  });

  // ---------- e o app do visitante não muda ----------
  // A cor vive na `.perfil-page`. Se alguém a mover para o `<html>` —
  // que é o jeito "mais fácil" de fazer isso funcionar — o cabeçalho, o
  // menu de baixo e a estante do visitante mudam de cor junto.
  it("a cor não encosta no `<html>` nem no `<body>`", async () => {
    aparenciaDe.mockResolvedValue({ titulo: null, cor: "ameixa", destaques: [] });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(pagina(container).classList.contains("tem-acento")).toBe(true));

    for (const el of [document.documentElement, document.body]) {
      expect(el.style.getPropertyValue("--acento-claro")).toBe("");
      expect(el.style.getPropertyValue("--acento")).toBe("");
      expect(el.classList.contains("tem-acento")).toBe(false);
    }
  });
});

describe("A, depois B, depois a sua própria estante", () => {
  it("B mostra a aparência de B, e não a de A", async () => {
    aparenciaDe.mockImplementation(async (id) =>
      id === "A"
        ? { titulo: "Maratonista", cor: "ameixa", destaques: [] }
        : { titulo: "Colecionador", cor: "jade", destaques: [] }
    );

    abrirPerfilDe("A");
    const tela = render(<PerfilAmigo />);
    await waitFor(() =>
      expect(pagina(tela.container).style.getPropertyValue("--acento-claro")).toBe(AMEIXA.claro)
    );

    useStore.setState({
      amigoPerfilAberto: { id: "B", nome: "B" },
      amizades: [{ de: "visitante", para: "B", status: "aceita" }],
      nomes: { B: { nome: "B", estanteVisivel: "amigos" } },
    });
    tela.rerender(<PerfilAmigo />);

    await waitFor(() =>
      expect(pagina(tela.container).style.getPropertyValue("--acento-claro")).toBe(JADE.claro)
    );
    expect(tela.container.querySelector(".selo-titulo").textContent).toBe("Colecionador");
  });

  it("B sem nenhuma escolha volta ao padrão, e não herda a de A", async () => {
    aparenciaDe.mockImplementation(async (id) =>
      id === "A" ? { titulo: "Maratonista", cor: "ameixa", destaques: [] } : null
    );

    abrirPerfilDe("A");
    const tela = render(<PerfilAmigo />);
    await waitFor(() => expect(pagina(tela.container).classList.contains("tem-acento")).toBe(true));

    useStore.setState({
      amigoPerfilAberto: { id: "B", nome: "B" },
      amizades: [{ de: "visitante", para: "B", status: "aceita" }],
      nomes: { B: { nome: "B", estanteVisivel: "amigos" } },
    });
    tela.rerender(<PerfilAmigo />);

    await waitFor(() =>
      expect(pagina(tela.container).classList.contains("tem-acento")).toBe(false)
    );
    expect(pagina(tela.container).getAttribute("style")).toBeFalsy();
  });

  it("a sua própria estante continua com a aparência normal", async () => {
    aparenciaDe.mockResolvedValue({ titulo: "Maratonista", cor: "ameixa", destaques: [] });
    abrirPerfilDe("A");
    const visita = render(<PerfilAmigo />);
    await waitFor(() =>
      expect(pagina(visita.container).classList.contains("tem-acento")).toBe(true)
    );
    cleanup();

    // O visitante não escolheu nada: o perfil dele é o de sempre.
    useStore.setState({ amigoPerfilAberto: null });
    const meu = render(<Perfil />);
    expect(pagina(meu.container).classList.contains("tem-acento")).toBe(false);
    expect(meu.container.querySelector(".selo-titulo")).toBeNull();
  });
});

// ---------- a resposta que chega depois da troca ----------
// O caso do `store/resposta-atrasada.test.jsx`, na versão desta tela:
// abrir A, trocar para B antes de A responder, e a resposta de A chegar
// depois. A defesa aqui não é um `vivo` — é o ENDEREÇO: o resultado de A
// é gravado na chave de A, e quem desenha B lê a chave de B.
describe("a resposta atrasada de A não pinta B", () => {
  it("B continua com a aparência de B quando a de A chega tarde", async () => {
    let responderA;
    aparenciaDe.mockImplementation((id) => {
      if (id === "A") return new Promise((r) => (responderA = r));
      return Promise.resolve({ titulo: "Colecionador", cor: "jade", destaques: [] });
    });

    abrirPerfilDe("A");
    const tela = render(<PerfilAmigo />);
    await waitFor(() => expect(aparenciaDe).toHaveBeenCalledWith("A"));

    // troca antes de A responder
    useStore.setState({
      amigoPerfilAberto: { id: "B", nome: "B" },
      amizades: [{ de: "visitante", para: "B", status: "aceita" }],
      nomes: { B: { nome: "B", estanteVisivel: "amigos" } },
    });
    tela.rerender(<PerfilAmigo />);
    await waitFor(() =>
      expect(pagina(tela.container).style.getPropertyValue("--acento-claro")).toBe(JADE.claro)
    );

    // agora A responde, atrasada
    responderA({ titulo: "Maratonista", cor: "ameixa", destaques: [] });
    await waitFor(() => expect(useStore.getState().aparencias.A).toBeTruthy());
    tela.rerender(<PerfilAmigo />);

    expect(pagina(tela.container).style.getPropertyValue("--acento-claro")).toBe(JADE.claro);
    expect(tela.container.querySelector(".selo-titulo").textContent).toBe("Colecionador");
  });
});

// ---------- a personalização não abre porta nenhuma ----------
// Ela muda o QUE aparece para quem já podia ver, e nunca QUEM pode ver.
// Quem está bloqueado, ou de fora pela `visibilidade`, não recebe campo
// de aparência nenhum — a RLS de `perfis` recusa a linha inteira, e do
// lado de cá isso chega como "não veio nada".
describe("quem não pode ver o perfil não recebe a aparência", () => {
  it("estante fechada não desenha a vitrine", async () => {
    obrasDoAmigo.mockResolvedValue([obra("o1", "Berserk")]);
    aparenciaDe.mockResolvedValue(null);
    abrirPerfilDe("A", {
      amizades: [],
      nomes: { A: { nome: "A", estanteVisivel: "privado" } },
    });

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(container.textContent).toContain("mantém a estante fechada"));

    expect(capasDaVitrine(container)).toEqual([]);
    expect(pagina(container).classList.contains("tem-acento")).toBe(false);
    // e a estante nem foi pedida
    expect(obrasDoAmigo).not.toHaveBeenCalled();
  });

  it("a vitrine só mostra o que a estante do amigo deixou passar", async () => {
    // A escolheu duas obras; o banco só devolveu uma (a outra é
    // invisível para este visitante). A que sobrou mantém o lugar.
    obrasDoAmigo.mockResolvedValue([obra("o2", "Vagabond")]);
    aparenciaDe.mockResolvedValue({ titulo: null, cor: null, destaques: ["o1", "o2"] });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(capasDaVitrine(container)).toEqual(["Vagabond"]));
  });
});

// ---------- o "Lendo agora" é do dono, e passa pela mesma porta ----------
// O bloco mostra uma obra da estante de A, então ele não pode ser mais
// aberto do que a estante: estante fechada, bloco nenhum. E quando A
// desliga o módulo, ele desliga para quem visita também — a escolha é
// dele, e não uma preferência local de cada visitante.
describe("o Lendo agora de quem se visita", () => {
  const berserk = { ...obra("o1", "Berserk"), chapter: 12, last_chapter: 48, tipo: "manga" };

  it("aparece com a obra que A escolheu", async () => {
    obrasDoAmigo.mockResolvedValue([berserk, obra("o2", "Vagabond")]);
    aparenciaDe.mockResolvedValue({ cor: null, destaques: [], lendoAgora: "o1" });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(container.textContent).toContain("Lendo agora"));
    expect(container.querySelector(".lendo-nome").textContent).toBe("Berserk");
    expect(container.querySelector(".lendo-pos").textContent).toBe("Capítulo 12 de 48");
  });

  // Sem `aoAbrir`: quem visita não edita obra dos outros, e um botão
  // desligado ali ainda entraria na navegação por teclado.
  it("a obra não é botão para quem visita", async () => {
    obrasDoAmigo.mockResolvedValue([berserk]);
    aparenciaDe.mockResolvedValue({ cor: null, destaques: [] });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(container.querySelector(".lendo-obra")).toBeTruthy());
    expect(container.querySelector(".lendo-obra").tagName).toBe("DIV");
  });

  it("estante fechada não desenha o bloco", async () => {
    obrasDoAmigo.mockResolvedValue([berserk]);
    aparenciaDe.mockResolvedValue({ cor: null, destaques: [], lendoAgora: "o1" });
    abrirPerfilDe("A", {
      amizades: [],
      nomes: { A: { nome: "A", estanteVisivel: "privado" } },
    });

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(container.textContent).toContain("mantém a estante fechada"));
    expect(container.querySelector(".lendo-obra")).toBe(null);
  });

  it("A desligou o módulo, e ele some para quem visita", async () => {
    obrasDoAmigo.mockResolvedValue([berserk]);
    aparenciaDe.mockResolvedValue({
      cor: null,
      destaques: [],
      lendoAgora: "o1",
      ordemModulos: [OCULTOS, "lendo-agora"],
    });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(obrasDoAmigo).toHaveBeenCalled());
    expect(container.querySelector(".lendo-obra")).toBe(null);
  });
});

// ---------- o dono escolhe a cor; o tema é de quem olha ----------
// As duas variações sobem juntas e o CSS escolhe. É o que faz o mesmo
// perfil aparecer na versão clara para quem usa tema claro e na escura
// para quem usa tema escuro, sem o app ter de redesenhar quando a
// pessoa troca de tema no meio da visita.
describe("a variação da cor segue o tema de quem visita", () => {
  it("as duas variações da cor escolhida viajam no mesmo elemento", async () => {
    aparenciaDe.mockResolvedValue({ titulo: null, cor: "ameixa", destaques: [] });
    abrirPerfilDe("A");

    const { container } = render(<PerfilAmigo />);
    await waitFor(() => expect(pagina(container).classList.contains("tem-acento")).toBe(true));

    const estilo = pagina(container).style;
    expect(estilo.getPropertyValue("--acento-claro")).toBe(AMEIXA.claro);
    expect(estilo.getPropertyValue("--acento-escuro")).toBe(AMEIXA.escuro);
    // e o valor final NÃO é escolhido aqui: quem decide é a regra de
    // `.tem-acento` no index.css, pelo tema do `<html>`
    expect(estilo.getPropertyValue("--acento")).toBe("");
  });
});
