import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import Capa from "../Capa";

afterEach(cleanup);

// ---------- o estado que ninguém desenhava ----------
// O `<img>` cru tem três estados e o app só tratava dois: tem capa, e
// não tem capa. O terceiro — TEM uma URL e ela não carrega — era do
// navegador, e o desenho dele é o papel rasgado.
//
// O dono fotografou seis deles na estante pública, que é justamente a
// tela que estranhos abrem. A capa vem de servidor de terceiro, então
// falhar não é exceção: é link que expirou, host que passou a bloquear
// hotlink, ou um endereço colado à mão que já não existe.
//
// ---------- e por que o teste é aqui, e não na tela ----------
// A régua de foto deste projeto serve o HTML já renderizado, sem
// JavaScript — ela mostra o TAMANHO da capa, e não sabe nada de
// `onError`. Só um teste de componente pega isto.
describe("a capa que não carrega", () => {
  it("sem URL, desenha a inicial", () => {
    render(<Capa url={null} nome="Chainsaw Man" />);
    expect(screen.getByText("C")).toBeTruthy();
  });

  it("com URL, desenha a imagem", () => {
    const { container } = render(<Capa url="https://x.invalid/a.jpg" nome="Player" />);
    const img = container.querySelector("img.cover");
    expect(img).toBeTruthy();
    expect(img.getAttribute("src")).toBe("https://x.invalid/a.jpg");
    expect(img.getAttribute("alt")).toBe("Capa de Player");
  });

  it("avisa quando a mesma URL volta a carregar", () => {
    const onCarregou = vi.fn();
    const { container } = render(
      <Capa url="https://x.invalid/a.jpg" nome="Player" onCarregou={onCarregou} />
    );
    fireEvent.load(container.querySelector("img.cover"));
    expect(onCarregou).toHaveBeenCalledWith("https://x.invalid/a.jpg");
  });

  // O teste que guarda o defeito: a URL existe, o servidor não responde,
  // e o que sobra na tela precisa ser o quadrinho — nunca o papel
  // rasgado do navegador.
  it("quando a imagem falha, a inicial toma o lugar dela", () => {
    const { container } = render(<Capa url="https://x.invalid/a.jpg" nome="Demon Slayer" />);
    fireEvent.error(container.querySelector("img.cover"));
    expect(container.querySelector("img"), "o `<img>` quebrado continuou na tela").toBeNull();
    expect(screen.getByText("D")).toBeTruthy();
  });

  // ---------- e a capa NOVA precisa ter uma chance ----------
  // Quem usa o componente prende o card pelo id da obra, que não muda
  // quando a pessoa corrige o endereço da capa: o componente não
  // remonta. Com um "falhou" booleano o estado ficava preso, e trocar
  // uma capa quebrada por uma boa não mudava nada na tela até recarregar
  // a página.
  it("trocar a URL da mesma obra volta a tentar", () => {
    const { container, rerender } = render(<Capa url="https://x.invalid/a.jpg" nome="Berserk" />);
    fireEvent.error(container.querySelector("img.cover"));
    expect(container.querySelector("img")).toBeNull();

    rerender(<Capa url="https://x.invalid/b.jpg" nome="Berserk" />);
    const img = container.querySelector("img.cover");
    expect(img, "a capa corrigida não chegou à tela").toBeTruthy();
    expect(img.getAttribute("src")).toBe("https://x.invalid/b.jpg");
  });

  // Quem não tem capa e quem tem uma capa quebrada chegam ao MESMO
  // desenho. Duas aparências para "sem imagem" seria a tela dizendo a
  // mesma coisa de dois jeitos.
  it("o quadrinho é o mesmo nos dois casos", () => {
    const { container: sem } = render(<Capa url={null} nome="Arcane" />);
    const a = sem.querySelector(".cover").className;
    cleanup();
    const { container: falhou } = render(<Capa url="https://x.invalid/a.jpg" nome="Arcane" />);
    fireEvent.error(falhou.querySelector("img.cover"));
    expect(falhou.querySelector(".cover").className).toBe(a);
  });

  // A letra é decoração: o nome da obra está no título, a um centímetro
  // dali. Sem o `aria-hidden`, quem usa leitor de tela ouve uma letra
  // solta antes de cada título.
  it("a inicial não é lida em voz alta", () => {
    const { container } = render(<Capa url={null} nome="Solo Leveling" />);
    expect(container.querySelector(".cover").getAttribute("aria-hidden")).toBe("true");
  });

  it("sem nome, não quebra", () => {
    render(<Capa url={null} nome="" />);
    expect(screen.getByText("?")).toBeTruthy();
  });

  // Nome que começa com espaço vinha do formulário sem `trim` e dava um
  // quadrinho em branco.
  it("espaço na frente do nome não vira quadrinho vazio", () => {
    render(<Capa url={null} nome="  berserk" />);
    expect(screen.getByText("B")).toBeTruthy();
  });
});
