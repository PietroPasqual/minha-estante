import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import MenuAcoes from "../components/MenuAcoes";

afterEach(cleanup);

// ---------- `role="menu"` é uma promessa ----------
// Quem usa leitor de tela ouve "menu" e espera setas para andar, Home e
// End para os extremos, Escape para sair. O menu de conta do rail já
// cumpria; o `MenuAcoes` (três telas do social) e o "⋯ Mais" da Toolbar
// nasceram sem nada — nem Escape.
//
// Papel que mente é pior que papel nenhum: a pessoa tenta a seta, nada
// acontece, e ela não sabe se o menu quebrou ou se ela errou.
const abrir = () => {
  render(
    <MenuAcoes rotulo="Ações">
      <button onClick={vi.fn()}>Primeira</button>
      <button onClick={vi.fn()}>Segunda</button>
      <button onClick={vi.fn()}>Terceira</button>
    </MenuAcoes>
  );
  fireEvent.click(screen.getByRole("button", { name: "Ações" }));
};

const itens = () => screen.getAllByRole("menuitem").map((e) => e.textContent);

describe("o menu de ações responde ao teclado", () => {
  // Sem `role="menuitem"` o leitor de tela anuncia "menu" e não acha
  // item nenhum dentro — e o hook não teria por onde andar.
  it("os filhos viram itens de menu de verdade", () => {
    abrir();
    expect(itens()).toEqual(["Primeira", "Segunda", "Terceira"]);
  });

  it("a seta para baixo entra pelo primeiro item", () => {
    abrir();
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement.textContent).toBe("Primeira");
  });

  it("a seta para cima, a partir do botão, entra pelo último", () => {
    abrir();
    fireEvent.keyDown(document, { key: "ArrowUp" });
    expect(document.activeElement.textContent).toBe("Terceira");
  });

  it("as setas dão a volta em vez de parar na ponta", () => {
    abrir();
    fireEvent.keyDown(document, { key: "End" });
    expect(document.activeElement.textContent).toBe("Terceira");
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(document.activeElement.textContent).toBe("Primeira");
  });

  it("Home e End vão aos extremos", () => {
    abrir();
    fireEvent.keyDown(document, { key: "End" });
    expect(document.activeElement.textContent).toBe("Terceira");
    fireEvent.keyDown(document, { key: "Home" });
    expect(document.activeElement.textContent).toBe("Primeira");
  });

  // O Tab entra no laço junto com as setas: um menu aberto prende o
  // foco, senão o Tab leva para o que está ATRÁS dele — que no celular é
  // a página inteira por baixo da lista.
  it("o Tab anda dentro do menu, não para fora", () => {
    abrir();
    fireEvent.keyDown(document, { key: "ArrowDown" });
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement.textContent).toBe("Segunda");
  });

  it("Escape fecha", () => {
    abrir();
    expect(screen.queryAllByRole("menuitem")).toHaveLength(3);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
  });

  // Sem a guarda, um `preventDefault` solto engoliria a digitação de
  // quem tem um campo aberto atrás do menu.
  it("tecla que não é do menu passa direto", () => {
    abrir();
    expect(fireEvent.keyDown(document, { key: "a" })).toBe(true);
    expect(screen.queryAllByRole("menuitem")).toHaveLength(3);
  });
});
