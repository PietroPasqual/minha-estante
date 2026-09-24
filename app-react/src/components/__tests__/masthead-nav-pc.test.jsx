import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import Masthead from "../Masthead";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { display_name: "Pietro" },
    obras: [],
    amizades: [],
    grupos: [],
    toast: null,
    streak: { atual: 0, hojeLido: false },
    secao: "lib",
    // fixo em português: o padrão real vem do idioma do navegador (ver
    // idiomaDoNavegador em lib/i18n.js), e o jsdom dos testes fala
    // "en-US" — sem isto, os textos em português abaixo quebrariam
    // toda vez que ninguém pedisse "en" de propósito.
    idioma: "pt",
    ...p,
  });

afterEach(cleanup);

// ---------- por que a busca é por BOTÃO, e não por texto ----------
// Estas asserções eram `screen.getByText("Estante")`. Funcionavam
// enquanto "Estante" aparecia uma vez só no cabeçalho — e pararam
// quando o cabeçalho ganhou a linha de contexto ("Estante · 32 obras"),
// que diz onde a pessoa ESTÁ, ao lado dos botões que dizem para onde ela
// PODE ir.
//
// A colisão não é um defeito do cabeçalho: as duas coisas se chamam
// mesmo pelo mesmo nome, e é assim que tem de ser — o contexto usa os
// mesmos quatro nomes das três navegações de propósito.
//
// O que estava frouxo era a consulta: `getByText` pega qualquer nó, e o
// que estes testes querem é o CAMINHO. `getByRole("button")` é a
// pergunta certa, e de quebra confere o nome acessível — que é o que o
// leitor de tela anuncia — em vez do texto solto.
const caminho = (nome) => screen.getByRole("button", { name: new RegExp(`^${nome}`, "i") });

// ---------- O BottomNav some no PC; o cabeçalho é a única navegação ----------
// Antes deste teste, só Feed e Perfil tinham atalho aqui — quem abria o
// Feed ou o Perfil pelo PC ficava sem caminho NENHUM de volta para a
// Estante (nem para o Social). O Feed saiu depois, por segurança, e
// voltou quando o banco fechou o buraco (supabase/feed-desligado.sql).
//
// ---------- e é por isso que ela guarda uma FAIXA ----------
// Entre 560 e 1200px o rail não existe e a `.bottom-nav` não é a barra
// fixa: estes botões são o único caminho. Uma seção que entre nas outras
// duas navegações e esqueça esta fica inalcançável no tablet — foi o que
// aconteceu com "Em alta", e é o que a contagem abaixo passa a impedir.
describe("o cabeçalho do PC dá os cinco caminhos", () => {
  it("Estante, For you, Feed, Social e Perfil aparecem", () => {
    montar();
    render(<Masthead />);
    expect(caminho("Estante")).toBeTruthy();
    expect(caminho("Social")).toBeTruthy();
    expect(caminho("For you")).toBeTruthy();
    expect(caminho("Feed")).toBeTruthy();
    expect(caminho("Perfil")).toBeTruthy();
  });

  // ---------- as três navegações não podem discordar ----------
  // BottomNav, RailNav e este cabeçalho levam ao mesmo app. Uma seção
  // que exista em duas e falte na terceira é uma tela sem porta em
  // alguma largura — e ninguém percebe, porque a largura em que falta
  // não é a que se usa para desenvolver.
  // ---------- e a ORDEM também não pode discordar ----------
  // Ela discordava: "Em alta" entrou aqui depois do Social, com um
  // comentário dizendo "na mesma ordem das outras duas" — e nas outras
  // duas ele era o segundo. O comentário estava certo sobre a regra e
  // errado sobre o fato. Agora os três dizem a mesma sequência, e é ela
  // que este teste guarda.
  it("os mesmos caminhos das outras duas navegações, na mesma ordem", () => {
    montar();
    const { container } = render(<Masthead />);
    const caminhos = [...container.querySelectorAll(".logout-btn.desktop-only")].map((b) =>
      b.textContent.replace(/\d+$/, "").trim()
    );
    expect(caminhos).toEqual(["Estante", "For you", "Feed", "Social", "Perfil"]);
  });

  it("For you troca a seção para 'alta'", () => {
    montar();
    render(<Masthead />);
    fireEvent.click(caminho("For you"));
    expect(useStore.getState().secao).toBe("alta");
  });

  // Um `?secao=alta` digitado nesta faixa tem de marcar o caminho, como
  // os outros quatro marcam.
  it("em 'alta', o botão fica marcado", () => {
    montar({ secao: "alta" });
    render(<Masthead />);
    const b = caminho("For you");
    expect(b.className).toContain("ativo");
    expect(b.getAttribute("aria-current")).toBe("page");
  });

  it("Estante troca a seção para 'lib'", () => {
    montar();
    render(<Masthead />);
    fireEvent.click(caminho("Estante"));
    expect(useStore.getState().secao).toBe("lib");
  });

  it("Social troca a seção para 'social'", () => {
    montar();
    render(<Masthead />);
    fireEvent.click(caminho("Social"));
    expect(useStore.getState().secao).toBe("social");
  });

  // ---------- e o Feed tem de estar alcançável AQUI ----------
  // Este teste era o oposto ("nenhum botão leva ao Feed"), enquanto a
  // tela estava desligada. Ele vira o par do que está no
  // bottom-nav.test.jsx: entre 560 e 1200px o cabeçalho é a navegação
  // inteira, então esquecer o Feed aqui o deixaria sem porta justamente
  // no tablet.
  it("Feed troca a seção para 'feed', e fica marcado em 'feed'", () => {
    montar();
    render(<Masthead />);
    fireEvent.click(caminho("Feed"));
    expect(useStore.getState().secao).toBe("feed");
    cleanup();

    montar({ secao: "feed" });
    render(<Masthead />);
    const b = caminho("Feed");
    expect(b.className).toContain("ativo");
    expect(b.getAttribute("aria-current")).toBe("page");
  });

  it("convite de amizade parado aparece também no atalho do cabeçalho", () => {
    montar({
      amizades: [{ id: "a1", de: "amigo1", para: "u1", status: "pendente" }],
    });
    render(<Masthead />);
    const social = caminho("Social");
    expect(social.textContent).toContain("1");
  });

  it("sem convite parado, não mostra número nenhum", () => {
    montar();
    render(<Masthead />);
    const social = caminho("Social");
    expect(social.textContent.trim()).toBe("Social");
  });
});

// ---------- qual deles está aberto ----------
// Os botões eram idênticos o tempo todo: nada dizia onde a pessoa
// estava. No celular o BottomNav já marca o ativo; aqui não marcava.
describe("o cabeçalho marca a seção aberta", () => {
  const botao = caminho;

  it("na estante, só o botão Estante fica marcado", () => {
    montar({ secao: "lib" });
    render(<Masthead />);
    expect(botao("Estante").className).toContain("ativo");
    expect(botao("Social").className).not.toContain("ativo");
    expect(botao("Perfil").className).not.toContain("ativo");
  });

  it("trocar de seção move a marca junto", () => {
    montar({ secao: "lib" });
    render(<Masthead />);
    fireEvent.click(botao("Social"));
    expect(botao("Social").className).toContain("ativo");
    expect(botao("Estante").className).not.toContain("ativo");
  });

  it("o Perfil marca mesmo sendo aberto por outra ação (abrirPerfil)", () => {
    montar({ secao: "social" });
    render(<Masthead />);
    fireEvent.click(botao("Perfil"));
    expect(useStore.getState().secao).toBe("perfil");
    expect(botao("Perfil").className).toContain("ativo");
  });

  // A cor invertida não chega a quem usa leitor de tela.
  it("quem não vê a cor recebe `aria-current`", () => {
    montar({ secao: "social" });
    render(<Masthead />);
    expect(botao("Social").getAttribute("aria-current")).toBe("page");
    expect(botao("Estante").getAttribute("aria-current")).toBeNull();
  });

  // O Guia é configuração, não navegação: não faz parte da escolha de
  // seção e não pode entrar na marcação.
  it("o Guia nunca fica marcado", () => {
    montar({ secao: "lib" });
    render(<Masthead />);
    expect(botao("Guia").className).not.toContain("ativo");
  });
});

// ---------- o seletor de idioma saiu ----------
// Ele oferecia inglês e entregava a NAVEGAÇÃO em inglês com o app inteiro
// em português — pior que não ter tradução, porque promete uma coisa e
// cumpre outra. O motivo completo, e a lista do que falta para religar,
// estão no cabeçalho de lib/i18n.js.
describe("o cabeçalho não tem mais o seletor PT/EN", () => {
  it("não há botão de idioma na barra", () => {
    montar({ idioma: "pt" });
    render(<Masthead />);
    expect(screen.queryByText("PT")).toBeNull();
    expect(screen.queryByText("EN")).toBeNull();
    expect(screen.queryByLabelText(/Switch to English/i)).toBeNull();
    expect(screen.queryByLabelText(/Mudar para português/i)).toBeNull();
  });

  // O que saiu foi o CAMINHO, e não a tradução: o dicionário, o
  // `traduzir()` e as chamadas desta barra continuam de pé, e é isso que
  // faz religar ser uma linha em vez de um trabalho.
  it("mas a barra continua sabendo traduzir, se alguém puser o idioma", () => {
    montar({ idioma: "en" });
    render(<Masthead />);
    expect(caminho("Shelf")).toBeTruthy();
    expect(caminho("Profile")).toBeTruthy();
  });
});
