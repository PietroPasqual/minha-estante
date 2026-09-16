import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import Avatar from "../Avatar";
import { PALETA_PERFIL } from "../../lib/paletaPerfil";

const AMEIXA = PALETA_PERFIL.find((c) => c.id === "ameixa");

describe("a foto, quando existe", () => {
  it("desenha a imagem", () => {
    const { container } = render(<Avatar classe="feed-avatar" url="/a.jpg" nome="Ana" />);
    const img = container.querySelector("img");
    expect(img.getAttribute("src")).toBe("/a.jpg");
  });

  // ---------- `alt=""` é decisão, e não esquecimento ----------
  // A foto aparece ao lado do nome, escrito. Um `alt="Ana Carolina"`
  // faria o leitor de tela anunciar a mesma pessoa duas vezes seguidas.
  it("o alt é vazio de propósito", () => {
    const { container } = render(<Avatar classe="feed-avatar" url="/a.jpg" nome="Ana" />);
    expect(container.querySelector("img").getAttribute("alt")).toBe("");
  });
});

describe("a inicial, quando não existe foto", () => {
  it("é a primeira letra em caixa alta", () => {
    const { container } = render(<Avatar classe="feed-avatar" url={null} nome="ana carolina" />);
    expect(container.textContent).toBe("A");
  });

  // ---------- por que não `nome[0]` ----------
  // Com índice, um nome começado por emoji ou por letra fora do plano
  // básico devolve METADE do par substituto, e o navegador desenha o
  // losango de erro. O espalhamento anda por ponto de código.
  it("nome começado por emoji não vira losango", () => {
    const { container } = render(<Avatar classe="feed-avatar" url={null} nome="🦊 Raposa" />);
    expect(container.textContent).toBe("🦊");
  });

  it("nome vazio ou só espaço vira interrogação", () => {
    for (const nome of ["", "   ", null, undefined]) {
      const { container } = render(<Avatar classe="feed-avatar" url={null} nome={nome} />);
      expect(container.textContent).toBe("?");
    }
  });
});

// ---------- decoração por padrão, botão quando age ----------
// Em dez das onze superfícies o avatar fica ao LADO do nome escrito, e
// anunciá-lo seria repetir. Quando ele é a própria ação, deixa de ser
// decoração e precisa de nome acessível.
describe("o que o leitor de tela recebe", () => {
  it("sem `aoClicar`, é um span escondido", () => {
    const { container } = render(<Avatar classe="feed-avatar" url={null} nome="Ana" />);
    const el = container.firstChild;
    expect(el.tagName).toBe("SPAN");
    expect(el.getAttribute("aria-hidden")).toBe("true");
  });

  it("com `aoClicar`, é um botão com nome", () => {
    render(
      <Avatar
        classe="perfil-avatar"
        url={null}
        nome="Ana"
        aoClicar={() => {}}
        rotulo="Trocar foto"
      />
    );
    const botao = screen.getByRole("button", { name: "Trocar foto" });
    expect(botao.getAttribute("aria-hidden")).toBeNull();
  });

  it("o botão chama o que recebeu", () => {
    const clicou = vi.fn();
    render(
      <Avatar classe="perfil-avatar" url={null} nome="Ana" aoClicar={clicou} rotulo="Abrir" />
    );
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(clicou).toHaveBeenCalledOnce();
  });

  // O lápis do HeroCard e, mais tarde, o selo de "no ar".
  it("os filhos ficam por cima da foto", () => {
    const { container } = render(
      <Avatar classe="perfil-avatar" url="/a.jpg" nome="Ana">
        <span className="perfil-avatar-editar">lápis</span>
      </Avatar>
    );
    expect(container.querySelector(".perfil-avatar-editar")).toBeTruthy();
  });
});

// ---------- a árvore de antes tem de continuar a mesma ----------
// Esta etapa TROCA onze cópias por um componente e não muda um pixel. O
// que garante isso não é o olho: é a classe sair idêntica e nenhum
// atributo novo aparecer quando não há moldura.
describe("sem moldura, nada é acrescentado", () => {
  it("a classe é exatamente a que entrou", () => {
    const { container } = render(
      <Avatar classe="perfil-avatar-circle perfil-avatar-sm" url={null} nome="Ana" />
    );
    expect(container.firstChild.getAttribute("class")).toBe(
      "perfil-avatar-circle perfil-avatar-sm"
    );
  });

  it("não há `style` nem `tem-acento`", () => {
    const { container } = render(
      <Avatar classe="feed-avatar" url={null} nome="Ana" cor="ameixa" />
    );
    const el = container.firstChild;
    expect(el.getAttribute("style")).toBeNull();
    expect(el.className).not.toContain("tem-acento");
  });
});

// A moldura ainda não tem CSS (Etapa 2), mas o contrato do componente já
// existe — e é ele que a Etapa 2 vai preencher sem tocar em onze
// arquivos de novo.
describe("com moldura", () => {
  it("a classe da moldura entra", () => {
    const { container } = render(
      <Avatar classe="feed-avatar" url={null} nome="Ana" moldura="anel-duplo" />
    );
    expect(container.firstChild.className).toContain("moldura-anel-duplo");
  });

  // ---------- a cor fica presa a ESTE avatar ----------
  // Um feed de dez autores tem dez molduras, e nenhuma pode alcançar a
  // vizinha. É o mesmo mecanismo do `NomeComSelo` e do `#app-view`.
  it("a cor viaja no elemento, e não no documento", () => {
    const { container } = render(
      <Avatar classe="feed-avatar" url={null} nome="Ana" moldura="anel" cor="ameixa" />
    );
    const el = container.firstChild;
    expect(el.style.getPropertyValue("--acento-claro")).toBe(AMEIXA.claro);
    expect(el.className).toContain("tem-acento");
    expect(document.documentElement.style.getPropertyValue("--acento-claro")).toBe("");
  });

  // Moldura sem cor é possível: quem não escolheu cor usa a do app.
  it("moldura sem cor não quebra", () => {
    const { container } = render(
      <Avatar classe="feed-avatar" url={null} nome="Ana" moldura="anel" cor={null} />
    );
    expect(container.firstChild.className).toContain("moldura-anel");
    expect(container.firstChild.className).not.toContain("tem-acento");
  });
});
