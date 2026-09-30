import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../Trilha", () => ({ default: () => <div>TRILHA</div> }));
vi.mock("../Ranking", () => ({ default: () => <div>RANKING</div> }));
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
  // ---------- e "Em alta" também saiu daqui ----------
  // Foi a terceira aba por um dia. Saiu porque as duas que ficaram são
  // sobre os SEUS amigos (quantos você tem, o que vocês leem juntos) e
  // ela é sobre o app inteiro: as três na mesma fileira sugeriam que o
  // número dela também era sobre eles.
  //
  // Virou seção, ao lado de Estante, Social e Perfil — quem cobre isso
  // agora é o `bottom-nav.test.jsx` e o `rail-nav.test.jsx`.
  // O Ranking entrou como terceira aba em 30/09 — ele era um modal aberto
  // por um botão em cima da Trilha. Ao contrário de "Em alta", ele é
  // sobre os SEUS amigos, e por isso cabe nesta fileira.
  it("são Amigos, Trilha e Ranking — Feed e Em alta continuam fora", () => {
    const { container } = render(<TabsSocial />);
    const abas = [...container.querySelectorAll(".tab-social")].map((b) => b.dataset.tab);
    expect(abas).toEqual(["amigos", "trilha", "ranking"]);
    expect(abas).not.toContain("feed");
    expect(abas).not.toContain("alta");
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
    // o botão "Ver ranking" saiu de cima da Trilha: a aba é a porta
    expect(container.textContent).not.toContain("Ver ranking");
    expect(container.textContent).not.toContain("RANKING");
  });

  it("a aba Ranking mostra o ranking, com a barra de amigos em cima", () => {
    montar({ abaSocial: "ranking" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("RANKING");
    expect(container.textContent).toContain("BARRA");
    expect(container.textContent).not.toContain("TRILHA");
  });

  it("clicar na aba Ranking leva ao ranking do Social", () => {
    montar({ secao: "lib" });
    const { container } = render(<TabsSocial />);
    fireEvent.click(container.querySelector('.tab-social[data-tab="ranking"]'));
    expect(useStore.getState().secao).toBe("social");
    expect(useStore.getState().abaSocial).toBe("ranking");
  });

  // O "Ver ranking" do cartão de amigos no Perfil continua funcionando: a
  // ação é a mesma, e agora leva à aba em vez de abrir um modal.
  it("abrirRanking leva à aba, e não abre modal nenhum", () => {
    montar({ secao: "perfil" });
    useStore.getState().abrirRanking();
    expect(useStore.getState().secao).toBe("social");
    expect(useStore.getState().abaSocial).toBe("ranking");
    expect(useStore.getState().rankingAberto).toBeUndefined();
  });

  // O valor velho de um endereço `?secao=social&aba=alta` colado de
  // ontem: o Social não o reconhece e cai em Amigos, que é degradar em
  // vez de mostrar tela em branco.
  it("`alta` virou um valor desconhecido, e cai em Amigos", () => {
    montar({ abaSocial: "alta" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("CONVERSAS");
    expect(container.textContent).not.toContain("EM ALTA");
  });
});
