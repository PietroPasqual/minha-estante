import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../Trilha", () => ({ default: () => <div>TRILHA</div> }));
vi.mock("../../chat/Conversas", () => ({ default: () => <div>CONVERSAS</div> }));
vi.mock("../../../components/AmigosBar", () => ({ default: () => <div>BARRA</div> }));
vi.mock("../../../hooks/useTrilhas", () => ({ useTrilhas: () => ({ trilhas: [] }) }));
vi.mock("../EmAlta", () => ({ default: () => <div>EM ALTA</div> }));

import { useStore } from "../../../store/useStore";
import Social from "../Social";
import TabsSocial from "../../../components/TabsSocial";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    secao: "social",
    abaSocial: "amigos",
    amizades: [],
    grupos: [],
    naoLidas: [],
    ...p,
  });

beforeEach(() => montar());
afterEach(cleanup);

// ---------- o Feed saiu daqui ----------
// Morava como uma terceira aba social ("Feed", sem contagem — ver o
// histórico em contraste-acento.test.js); virou seção própria no nível
// da HomePage porque é a porta de entrada do app, não um cartão dentro
// do Social. TabsSocial e Social não sabem mais que ele existe.
describe("abas sociais depois que o Feed virou seção própria", () => {
  // "Em alta" entrou como TERCEIRA aba (e não como quarto ícone na
  // BottomNav, que o comentário dela diz não caber): é social, porque é
  // sobre o que as outras pessoas estão fazendo.
  it("são Amigos, Trilha e Em alta — e o Feed continua fora", () => {
    const { container } = render(<TabsSocial />);
    const abas = [...container.querySelectorAll(".tab-social")].map((b) => b.dataset.tab);
    expect(abas).toEqual(["amigos", "trilha", "alta"]);
    expect(abas).not.toContain("feed");
  });

  // valor desconhecido continua caindo em Amigos, como sempre — inclusive
  // "feed", que agora é só mais um valor que o Social não reconhece
  it("um abaSocial desconhecido (inclusive 'feed') cai em Amigos", () => {
    for (const abaSocial of ["feed", "coisa-que-nao-existe"]) {
      montar({ abaSocial });
      const { container, unmount } = render(<Social />);
      expect(container.textContent).toContain("CONVERSAS");
      unmount();
    }
  });

  it("Trilha continua alcançável", () => {
    montar({ abaSocial: "trilha" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("TRILHA");
  });

  it("Em alta é alcançável", () => {
    montar({ abaSocial: "alta" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("EM ALTA");
  });

  // ---------- e vem SEM a barra de amigos ----------
  // A Trilha e o ranking são sobre os SEUS amigos; esta lista é sobre o
  // app inteiro. A barra de amigos em cima dela sugeriria que o número
  // é sobre eles.
  it("Em alta não traz a barra de amigos nem o ranking", () => {
    montar({ abaSocial: "alta" });
    const { container } = render(<Social />);
    expect(container.textContent).not.toContain("BARRA");
    expect(container.textContent).not.toMatch(/ranking/i);
  });
});
