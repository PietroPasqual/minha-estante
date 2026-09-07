import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../store/useStore";
import BottomNav from "../BottomNav";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    secao: "lib",
    amizades: [],
    naoLidas: [],
    // fixo em português — o jsdom dos testes fala "en-US", e o padrão
    // real do idioma vem do navegador (ver idiomaDoNavegador).
    idioma: "pt",
    ...p,
  });

beforeEach(() => montar());
afterEach(cleanup);

// ---------- ícones sem nome nenhum à vista ----------
// O texto visível saiu quando o Feed entrou e a barra virou quatro
// botões — cabiam mal lado a lado. O Feed saiu depois (ver uiSlice.js) e
// o texto continuou escondido; com "Em alta" a barra voltou a ter
// quatro, e é por isso que ele não volta. O nome de cada um segue no DOM
// (classe `sr-only`, não `display:none`) para quem usa leitor de tela.
describe("BottomNav", () => {
  // ---------- "Em alta" em segundo, e não em terceiro ----------
  // Pedido do dono. A ordem tem uma lógica que vale a pena não perder no
  // próximo ajuste: os dois primeiros destinos são sobre OBRAS — a sua
  // estante e o que descobrir —, e os dois últimos sobre PESSOAS — quem
  // você segue e você. "Em alta" deixou de ser a lista da semana e virou
  // a seção de descoberta inteira; uma porta desse tamanho não fica
  // depois do Social.
  it("mostra Estante, Em alta, Social e Perfil nessa ordem", () => {
    const { container } = render(<BottomNav />);
    const nav = [...container.querySelectorAll(".bnav-item")].map((b) => b.dataset.nav);
    expect(nav).toEqual(["lib", "alta", "social", "perfil"]);
  });

  // ---------- este teste mudou de lado, e o porquê está aqui ----------
  // Ele exigia o oposto: que os quatro rótulos fossem `sr-only`, ou
  // seja, existissem para o leitor de tela e não para o olho. A
  // justificativa registrada no componente era que "os rótulos não
  // cabiam lado a lado quando eram quatro".
  //
  // A conta foi refeita e não fecha: com a fonte de 10px que o CSS pede,
  // num telefone de 320px cada item tem 78px úteis e o rótulo mais largo
  // ("Em alta") mede 44px. Sobram 34px por item.
  //
  // E o custo de esconder era real: o ícone de "Em alta" é um GLOBO, e
  // globo não diz "o que está bombando no app inteiro" para ninguém.
  // Quatro ícones mudos obrigam a decorar a ordem.
  //
  // O que o teste guarda agora é o mesmo de antes por outro caminho: os
  // quatro têm nome, na ordem certa, traduzido. O que mudou é que o nome
  // agora também é VISTO.
  it("cada botão diz o próprio nome, e não só para o leitor de tela", () => {
    const { container } = render(<BottomNav />);
    const textos = [...container.querySelectorAll(".bnav-txt")];
    expect(textos.map((t) => t.textContent)).toEqual(["Estante", "Em alta", "Social", "Perfil"]);
    for (const t of textos)
      expect(
        t.classList.contains("sr-only"),
        "o rótulo voltou a sair da tela: o ícone do globo fica sem significado"
      ).toBe(false);
  });

  // A classe PINTA; ela não conta. Sem `aria-current`, quem navega por
  // leitor de tela ouvia quatro botões idênticos e nenhuma indicação de
  // onde estava — a mesma correção que os botões do cabeçalho já tinham
  // recebido, e que faltava aqui.
  it("a seção atual é anunciada, e não só colorida", () => {
    montar({ secao: "alta" });
    const { container } = render(<BottomNav />);
    const comMarca = [...container.querySelectorAll(".bnav-item")].filter(
      (b) => b.getAttribute("aria-current") === "page"
    );
    expect(comMarca.map((b) => b.dataset.nav)).toEqual(["alta"]);
  });

  // A marca de "onde estou" é UM elemento que o Motion move entre os
  // itens (`layoutId`). Se voltasse a haver um por item, a transição
  // desenharia dois riscos na tela ao mesmo tempo.
  it("existe uma marca de posição, e só uma", () => {
    montar({ secao: "social" });
    const { container } = render(<BottomNav />);
    const marcas = container.querySelectorAll(".bnav-marca");
    expect(marcas).toHaveLength(1);
    expect(marcas[0].closest(".bnav-item").dataset.nav).toBe("social");
  });

  // O `+` cria obra, e obra só existe na estante. Ele não é escondido
  // por CSS no Perfil e no Social: ele não é desenhado.
  it("o + de nova obra é da estante, e não aparece nas outras seções", () => {
    montar({ secao: "lib" });
    const { container, unmount } = render(<BottomNav />);
    expect(container.querySelector(".fab")).toBeTruthy();
    unmount();
    for (const secao of ["social", "alta", "perfil"]) {
      montar({ secao });
      const outra = render(<BottomNav />);
      expect(outra.container.querySelector(".fab"), `o + apareceu em ${secao}`).toBeNull();
      outra.unmount();
    }
  });

  // "Em alta" é sobre o app inteiro, e as abas do social são sobre os
  // SEUS amigos. Ela esteve lá por um dia e saiu por isso.
  it("tocar em Em alta abre a seção própria, e não o social", () => {
    montar({ secao: "lib" });
    const { container } = render(<BottomNav />);
    fireEvent.click(container.querySelector('[data-nav="alta"]'));
    expect(useStore.getState().secao).toBe("alta");
  });

  it("tocar em Social muda a seção", () => {
    montar({ secao: "lib" });
    const { container } = render(<BottomNav />);
    fireEvent.click(container.querySelector('[data-nav="social"]'));
    expect(useStore.getState().secao).toBe("social");
  });

  it("marca a seção atual como ativa, e só ela", () => {
    montar({ secao: "social" });
    const { container } = render(<BottomNav />);
    expect(container.querySelector('[data-nav="social"]').classList.contains("ativo")).toBe(true);
    expect(container.querySelector('[data-nav="lib"]').classList.contains("ativo")).toBe(false);
  });

  it("em inglês, os rótulos escondidos traduzem também", () => {
    montar({ idioma: "en" });
    const { container } = render(<BottomNav />);
    const textos = [...container.querySelectorAll(".bnav-txt")];
    expect(textos.map((t) => t.textContent)).toEqual(["Shelf", "Trending", "Social", "Profile"]);
  });

  // ---------- o Feed não tem porta ----------
  // Tirar o botão é o que desliga o Feed no celular: a seção continua
  // existindo na loja, e voltar a escrever `setSecao("feed")` aqui a
  // religa sem mais nada. Este teste é para isso não acontecer por
  // descuido — quem religar de propósito muda o teste junto e assume a
  // escolha (ver o porquê da saída em uiSlice.js).
  it("nenhum botão leva ao Feed", () => {
    const { container } = render(<BottomNav />);
    expect(container.querySelector('[data-nav="feed"]')).toBeNull();

    for (const b of container.querySelectorAll(".bnav-item")) {
      fireEvent.click(b);
      expect(useStore.getState().secao).not.toBe("feed");
    }
  });
});
