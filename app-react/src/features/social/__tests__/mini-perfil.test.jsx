import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const aparenciaDe = vi.hoisted(() => vi.fn(async () => null));
const convidarPorNick = vi.hoisted(() => vi.fn(async () => ({ display_name: "Ana" })));
const estatisticasDe = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../../../services/socialService", () => ({
  aparenciaDe: (...a) => aparenciaDe(...a),
  convidarPorNick: (...a) => convidarPorNick(...a),
  estatisticasDe: (...a) => estatisticasDe(...a),
  registrarVisita: vi.fn(),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import MiniPerfil from "../MiniPerfil";
import { esquecerEstatisticas } from "../../../hooks/useEstatisticas";

// ---------- O mini-perfil ----------
// Ele responde "quem é essa pessoa?" sem tirar ninguém do lugar. O que
// estes testes guardam é isso: o que ele mostra, o que ele NÃO mostra de
// quem fechou o perfil, e que a cor de quem é dono do cartão não escorre
// para a tela em volta.

const abrirPerfilAmigo = vi.fn();
const abrirChat = vi.fn();
const abrirDenuncia = vi.fn();
const alternarSeguir = vi.fn();
const garantirAparenciaDe = vi.fn();
const carregarSocial = vi.fn();
const mostrarToast = vi.fn();
const onFechar = vi.fn();

// ---------- por que as buscas são no `document`, e não no container ----------
// A `Camada` sai por `createPortal` para o `<body>` (é o que faz o
// `position: fixed` dela querer dizer "a janela" mesmo escrita dentro de
// um cabeçalho com `transform`). O `container` do render fica vazio.
const noCartao = (sel) => document.querySelector(sel);

const ANA = {
  nome: "Ana Carolina",
  // O `nomesDe` não traz `visibilidade`; quem traz é o `aparenciaDe`.
  // Sem ela o `visibilidadeDe` cai no padrão `amigos`, e um estranho vê
  // o mínimo — que é o lado certo de errar, e o que o bloco "perfil
  // privado" lá embaixo confere.
  visibilidade: "publico",
  nick: "ana",
  avatarUrl: "",
  bio: "",
  estanteVisivel: "publico",
  titulo: "Rato de biblioteca",
  cor: "ameixa",
  moldura: "anel",
  molduraCor: null,
  insignias: ["coruja"],
  statusEmoji: "📖",
  statusTexto: "maratonando",
  statusExpiraEm: null,
};

const montar = (estado = {}, props = {}) => {
  useStore.setState({
    user: { id: "eu" },
    nomes: { ana: ANA },
    aparencias: {},
    amizades: [],
    seguindo: new Set(),
    bloqueados: new Set(),
    garantirAparenciaDe,
    abrirPerfilAmigo,
    abrirChat,
    abrirDenuncia,
    alternarSeguir,
    carregarSocial,
    mostrarToast,
    ...estado,
  });
  return render(<MiniPerfil pessoa={{ id: "ana", nome: "Ana" }} onFechar={onFechar} {...props} />);
};

beforeEach(() => {
  vi.clearAllMocks();
  esquecerEstatisticas();
  aparenciaDe.mockResolvedValue(null);
  estatisticasDe.mockResolvedValue(null);
});
afterEach(cleanup);

describe("quem é a pessoa", () => {
  it("mostra nome, @nick e o selo do título", () => {
    montar();
    expect(screen.getByText("Ana Carolina")).toBeTruthy();
    expect(screen.getByText("@ana")).toBeTruthy();
    expect(noCartao(".selo-titulo")).toBeTruthy();
  });

  // O cache do `nomesDe` já traz quase tudo. A busca extra é só pelo
  // banner, e acontece uma vez por pessoa.
  it("pede a aparência uma vez, pelo cache do store", () => {
    montar();
    expect(garantirAparenciaDe).toHaveBeenCalledWith("ana");
  });

  // Nulo não pode virar um buraco branco no topo: a faixa em `--acento`
  // ocupa o mesmo lugar, com a mesma altura.
  it("sem banner, a faixa fica na cor da pessoa", () => {
    montar();
    const faixa = noCartao(".mini-banner");
    expect(faixa).toBeTruthy();
    expect(faixa.className).not.toContain("com-foto");
    // A cor mora no embrulho que o envolve, e é de lá que a faixa a herda.
    expect(noCartao(".mini-corpo").getAttribute("style")).toContain("--acento");
  });

  it("com banner, a faixa vira a foto", () => {
    montar({
      aparencias: { ana: { ...ANA, banner: "https://x/b.jpg", mostrarNivel: true } },
    });
    const faixa = noCartao(".mini-banner");
    expect(faixa.className).toContain("com-foto");
    expect(faixa.getAttribute("style")).toContain("b.jpg");
  });

  it("o nível sai dos quatro totais, e sem barra", async () => {
    estatisticasDe.mockResolvedValue({
      totalCapitulos: 675,
      totalEpisodios: 0,
      maiorMaratona: 0,
      maiorMaratonaDia: null,
      totais: { capitulos: 675, episodios: 0, paginas: 0, minutos: 0 },
    });
    montar({ aparencias: { ana: { ...ANA, mostrarNivel: true } } });
    await waitFor(() => expect(screen.getByText("Nível")).toBeTruthy());
    expect(noCartao(".mini-nivel").textContent).toContain("10");
    // A barra é do perfil, onde há espaço para dizer quanto falta.
    expect(noCartao(".progress")).toBeNull();
  });

  it("quem desligou o nível não mostra o número", async () => {
    estatisticasDe.mockResolvedValue({
      totalCapitulos: 675,
      totalEpisodios: 0,
      maiorMaratona: 0,
      maiorMaratonaDia: null,
      totais: { capitulos: 675, episodios: 0, paginas: 0, minutos: 0 },
    });
    montar({ aparencias: { ana: { ...ANA, mostrarNivel: false } } });
    await waitFor(() => expect(garantirAparenciaDe).toHaveBeenCalled());
    expect(screen.queryByText("Nível")).toBeNull();
  });
});

// ---------- a cor fica PRESA ao cartão ----------
// É a regra que impede a personalização de uma pessoa de pintar a tela
// de outra. `tem-acento` no próprio contêiner, e nunca acima dele.
describe("a cor não vaza", () => {
  it("o acento fica no cartão, e não no body nem acima dele", () => {
    const { container } = montar();
    const corpo = noCartao(".mini-corpo");
    expect(corpo.className).toContain("tem-acento");
    expect(corpo.getAttribute("style")).toContain("--acento");
    // Nada ACIMA do cartão veste a cor: nem o body, nem a raiz do render,
    // nem o fundo escuro da camada.
    expect(document.body.className).not.toContain("tem-acento");
    expect(container.className).not.toContain("tem-acento");
    expect(noCartao(".camada-fundo").className).not.toContain("tem-acento");
  });

  it("sem cor escolhida, o cartão nem ganha a classe", () => {
    montar({ nomes: { ana: { ...ANA, cor: null } } });
    expect(noCartao(".mini-corpo").className).not.toContain("tem-acento");
  });
});

describe("as ações", () => {
  it("Ver perfil leva ao perfil inteiro e fecha o cartão", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Ver perfil" }));
    expect(abrirPerfilAmigo).toHaveBeenCalledWith("ana", "Ana Carolina");
    expect(onFechar).toHaveBeenCalled();
  });

  // Conversa com estranho é o que o convite existe para intermediar.
  it("Mensagem só aparece para quem já é amigo", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Mensagem" })).toBeNull();

    cleanup();
    montar({ amizades: [{ id: "a1", de: "eu", para: "ana", status: "aceita" }] });
    fireEvent.click(screen.getByRole("button", { name: "Mensagem" }));
    expect(abrirChat).toHaveBeenCalledWith("dm", "ana", "Ana Carolina");
  });

  it("Adicionar manda o convite pelo @nick", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    await waitFor(() => expect(convidarPorNick).toHaveBeenCalledWith("ana", "eu"));
    expect(carregarSocial).toHaveBeenCalledWith(true);
  });

  // Um segundo convite não faz nada e parece que fez.
  it("com convite parado, não oferece adicionar de novo", () => {
    montar({ amizades: [{ id: "a1", de: "eu", para: "ana", status: "pendente" }] });
    expect(screen.queryByRole("button", { name: "Adicionar" })).toBeNull();
    expect(screen.getByText("Convite enviado")).toBeTruthy();
  });

  it("Seguir e ser amigo convivem: os dois botões aparecem juntos", () => {
    montar({ amizades: [{ id: "a1", de: "eu", para: "ana", status: "aceita" }] });
    expect(screen.getByRole("button", { name: "Mensagem" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Seguir" })).toBeTruthy();
  });

  it("Denunciar reusa o modal que já existe", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Mais ações/ }));
    // Os itens do `MenuAcoes` têm papel `menuitem`, e não `button`.
    fireEvent.click(screen.getByRole("menuitem", { name: "Denunciar perfil" }));
    expect(abrirDenuncia).toHaveBeenCalledWith({
      tipo: "perfil",
      alvoId: "ana",
      titulo: "Ana Carolina",
    });
  });

  // ---------- bloquear LEVA ao perfil, e não bloqueia aqui ----------
  // É a única ação da lista que não se desfaz num toque, e a confirmação
  // dela mora no perfil inteiro.
  it("Bloquear leva ao perfil em vez de bloquear no popover", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Mais ações/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Bloquear no perfil" }));
    expect(abrirPerfilAmigo).toHaveBeenCalledWith("ana", "Ana Carolina");
  });

  // Abrir o mini-perfil do próprio avatar é possível (o feed mostra os
  // seus posts também), e oferecer "adicionar amigo" a si mesmo seria
  // ridículo.
  it("sobre si mesmo, nenhuma ação é oferecida", () => {
    montar({ user: { id: "ana" } });
    expect(noCartao(".mini-acoes")).toBeNull();
  });
});

// ---------- perfil fechado responde com o mínimo ----------
// Mostrar título, insígnias e nível de quem fechou o perfil seria a tela
// contornando a escolha da pessoa.
describe("perfil privado", () => {
  const FECHADA = { ...ANA, visibilidade: "privado", estanteVisivel: "privado" };

  it("estranho não vê título nem insígnias", () => {
    montar({
      nomes: { ana: FECHADA },
      aparencias: { ana: { ...FECHADA, visibilidade: "privado" } },
    });
    expect(noCartao(".selo-titulo")).toBeNull();
  });

  // O nome e a foto continuam: sem eles não há como pedir amizade, e o
  // convite é justamente o caminho que a pessoa deixou aberto.
  it("mas o nome, o @nick e o caminho para pedir amizade continuam", () => {
    montar({
      nomes: { ana: FECHADA },
      aparencias: { ana: { ...FECHADA, visibilidade: "privado" } },
    });
    expect(screen.getByText("Ana Carolina")).toBeTruthy();
    expect(screen.getByText("@ana")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Adicionar" })).toBeTruthy();
  });

  it("amigo vê tudo, mesmo com o perfil fechado para o resto", () => {
    montar({
      nomes: { ana: FECHADA },
      aparencias: { ana: { ...FECHADA, visibilidade: "privado" } },
      amizades: [{ id: "a1", de: "eu", para: "ana", status: "aceita" }],
    });
    expect(noCartao(".selo-titulo")).toBeTruthy();
  });
});

// ---------- o que a Camada já promete ----------
// Foco preso, Escape, clique fora e retorno do foco vêm do
// `useFocoPreso`, compartilhado com o `Modal`. Aqui se confere que o
// cartão REALMENTE é uma Camada — se alguém o trocar por uma `<div>`
// solta, as quatro somem de uma vez e nenhum outro teste percebe.
describe("o cartão é uma Camada, e herda o que ela promete", () => {
  it("tem papel de diálogo e nome acessível", () => {
    montar();
    const dialogo = document.querySelector('[role="dialog"]');
    expect(dialogo).toBeTruthy();
    expect(dialogo.getAttribute("aria-label")).toBe("Perfil de Ana Carolina");
  });

  it("Escape fecha", () => {
    montar();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onFechar).toHaveBeenCalled();
  });

  it("clique fora fecha", () => {
    montar();
    const fundo = document.querySelector(".camada-fundo");
    fireEvent.click(fundo);
    expect(onFechar).toHaveBeenCalled();
  });
});
