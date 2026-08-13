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
import RailNav from "../RailNav";
import BottomNav from "../BottomNav";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { display_name: "Pietro" },
    obras: [],
    amizades: [],
    grupos: [],
    naoLidas: [],
    railRecolhido: false,
    toast: null,
    streak: { atual: 0, hojeLido: false },
    secao: "lib",
    // fixo em português: o padrão real vem do idioma do navegador, e o
    // jsdom fala "en-US" — sem isto os textos abaixo quebrariam
    idioma: "pt",
    ...p,
  });

afterEach(cleanup);

// ---------- a coluna da esquerda é a navegação do PC ----------
// Ela é escondida por CSS abaixo de 1200px. Em jsdom não existe layout,
// então tudo aqui a enxerga em qualquer largura: quem responde pelo "não
// aparece no celular" é o rail-no-pc.test.js, que lê o CSS.
describe("o rail dá os três caminhos", () => {
  const botao = (texto) => screen.getByText(texto).closest("button");

  it("Estante, Social e Perfil aparecem", () => {
    montar();
    render(<RailNav />);
    expect(screen.getByText("Estante")).toBeTruthy();
    expect(screen.getByText("Social")).toBeTruthy();
    expect(screen.getByText(/perfil/i)).toBeTruthy();
  });

  it("Estante troca a seção para 'lib'", () => {
    montar({ secao: "social" });
    render(<RailNav />);
    fireEvent.click(botao("Estante"));
    expect(useStore.getState().secao).toBe("lib");
  });

  it("Social troca a seção para 'social'", () => {
    montar();
    render(<RailNav />);
    fireEvent.click(botao("Social"));
    expect(useStore.getState().secao).toBe("social");
  });

  it("Perfil abre o perfil (pela ação própria, não pelo setSecao cru)", () => {
    montar();
    render(<RailNav />);
    fireEvent.click(botao(/perfil/i));
    expect(useStore.getState().secao).toBe("perfil");
  });

  // ---------- e nenhum leva ao Feed ----------
  // O par dos testes que já existem no bottom-nav e no masthead-nav-pc:
  // o rail é a terceira porta, e é por ela que um `setSecao("feed")` de
  // volta religaria a seção sem querer. Ver uiSlice.js.
  it("nenhum botão leva ao Feed", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(screen.queryByText(/feed/i)).toBeNull();
    for (const b of container.querySelectorAll("button")) {
      fireEvent.click(b);
      expect(useStore.getState().secao).not.toBe("feed");
    }
  });

  // ---------- o rail e o BottomNav são a MESMA navegação ----------
  // O ponto do rail é que quem aprendeu a navegar no celular não
  // reaprende nada no PC. Se um ganhar um caminho que o outro não tem,
  // ou trocar a ordem, isso deixa de ser verdade — e nada mais acusaria.
  it("os mesmos caminhos do BottomNav, na mesma ordem", () => {
    montar();
    const { container: r } = render(<RailNav />);
    const doRail = [...r.querySelectorAll("[data-nav]")].map((e) => e.dataset.nav);
    cleanup();
    montar();
    const { container: b } = render(<BottomNav />);
    const doBottom = [...b.querySelectorAll("[data-nav]")].map((e) => e.dataset.nav);
    expect(doRail).toEqual(doBottom);
    expect(doRail).toEqual(["lib", "social", "perfil"]);
  });
});

describe("o rail marca a seção aberta", () => {
  const botao = (texto) => screen.getByText(texto).closest("button");

  it("na estante, só o botão Estante fica marcado", () => {
    montar({ secao: "lib" });
    render(<RailNav />);
    expect(botao("Estante").className).toContain("ativo");
    expect(botao("Social").className).not.toContain("ativo");
    expect(botao(/perfil/i).className).not.toContain("ativo");
  });

  it("trocar de seção move a marca junto", () => {
    montar({ secao: "lib" });
    render(<RailNav />);
    fireEvent.click(botao("Social"));
    expect(botao("Social").className).toContain("ativo");
    expect(botao("Estante").className).not.toContain("ativo");
  });

  // A inversão de cor não chega a quem usa leitor de tela.
  it("quem não vê a cor recebe `aria-current`", () => {
    montar({ secao: "social" });
    render(<RailNav />);
    expect(botao("Social").getAttribute("aria-current")).toBe("page");
    expect(botao("Estante").getAttribute("aria-current")).toBeNull();
  });
});

// ---------- os avisos precisam existir em TODA porta ----------
// Convite parado e mensagem não lida já aparecem no BottomNav e (o
// convite) no cabeçalho. Faltando aqui, ficariam invisíveis para quem
// usa o PC, que é justamente quem passa a navegar por esta coluna.
describe("o rail avisa de convite e de mensagem", () => {
  it("convite de amizade parado vira número no Social", () => {
    montar({ amizades: [{ id: "a1", de: "amigo1", para: "u1", status: "pendente" }] });
    render(<RailNav />);
    expect(screen.getByText("Social").closest("button").textContent).toContain("1");
  });

  it("convite já aceito não conta", () => {
    montar({ amizades: [{ id: "a1", de: "amigo1", para: "u1", status: "aceita" }] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeNull();
  });

  it("convite que EU mandei não conta (é para o outro responder)", () => {
    montar({ amizades: [{ id: "a1", de: "u1", para: "amigo1", status: "pendente" }] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeNull();
  });

  it("mensagem não lida acende o ponto", () => {
    montar({ naoLidas: ["conversa1"] });
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-ponto")).toBeTruthy();
  });

  it("sem nada pendente, nem número nem ponto", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(container.querySelector(".con-badge")).toBeNull();
    expect(container.querySelector(".rail-ponto")).toBeNull();
  });
});

// ---------- recolher não é esconder ----------
// Recolhido, o rail vira uma tira de ícones e devolve 136px ao conteúdo
// (200px → 64px, medido) — mas continua na tela. Esconder de vez
// deixaria o PC sem caminho nenhum à vista, que é o defeito que este
// componente existe para consertar.
describe("o rail recolhe e volta", () => {
  const alternar = () => screen.getByRole("button", { name: /menu/i });

  it("o botão está lá, e é o único que não é navegação", () => {
    montar();
    const { container } = render(<RailNav />);
    expect(container.querySelector(".rail-alternar")).toBeTruthy();
    // os três caminhos continuam sendo três
    expect(container.querySelectorAll("[data-nav]")).toHaveLength(3);
  });

  it("tocar recolhe, e tocar de novo devolve", () => {
    montar({ railRecolhido: false });
    render(<RailNav />);
    fireEvent.click(alternar());
    expect(useStore.getState().railRecolhido).toBe(true);
    fireEvent.click(alternar());
    expect(useStore.getState().railRecolhido).toBe(false);
  });

  // ---------- os caminhos continuam alcançáveis recolhido ----------
  // É o que separa "recolher" de "esconder". Se recolher tirasse os
  // botões do DOM, o rail viraria uma tira decorativa.
  it("recolhido, os três caminhos continuam clicáveis", () => {
    montar({ railRecolhido: true, secao: "lib" });
    const { container } = render(<RailNav />);
    expect(container.querySelectorAll("[data-nav]")).toHaveLength(3);
    fireEvent.click(screen.getByText("Social").closest("button"));
    expect(useStore.getState().secao).toBe("social");
  });

  // O rótulo diz o que o TOQUE faz, não o estado atual — o mesmo padrão
  // do seletor de idioma do cabeçalho, que mostra a língua de destino.
  it("o rótulo é a ação, e o estado vai no `aria-expanded`", () => {
    montar({ railRecolhido: false });
    const { rerender } = render(<RailNav />);
    expect(alternar().getAttribute("aria-label")).toMatch(/recolher/i);
    expect(alternar().getAttribute("aria-expanded")).toBe("true");

    useStore.setState({ railRecolhido: true });
    rerender(<RailNav />);
    expect(alternar().getAttribute("aria-label")).toMatch(/expandir/i);
    expect(alternar().getAttribute("aria-expanded")).toBe("false");
  });
});

describe("o rail fala os dois idiomas", () => {
  it("em inglês, os rótulos traduzem", () => {
    montar({ idioma: "en" });
    render(<RailNav />);
    expect(screen.getByText("Shelf")).toBeTruthy();
    expect(screen.getByText("Profile")).toBeTruthy();
    // "Social" é igual nos dois — fica como está, de propósito
    expect(screen.getByText("Social")).toBeTruthy();
  });
});
