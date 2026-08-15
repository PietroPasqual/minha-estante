import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import Escolha from "../Escolha";

const OPCOES = ["Leitor", "Primeira página", "Colecionador", "Centenário"];

const montar = (props = {}) => {
  const aoEscolher = vi.fn();
  const r = render(
    <Escolha
      rotulo="Título da conta"
      valor="Leitor"
      opcoes={OPCOES}
      aoEscolher={aoEscolher}
      {...props}
    />
  );
  return { ...r, aoEscolher };
};

const botao = () => screen.getByRole("button", { name: /título/i });
const lista = () => screen.queryByRole("listbox");

afterEach(cleanup);

// ---------- por que este componente existe ----------
// A lista de um `<select>` é desenhada pelo SISTEMA: azul e clara no
// Windows mesmo no tema escuro, folha cinza com bolinhas no Android. O
// `appearance: base-select` resolveria pelo CSS, e o app tem essas
// regras, mas é recurso novo demais — onde falta suporte, volta a lista
// do sistema. Foi o que o dono fotografou, no PC e no celular.
describe("abrir e fechar", () => {
  it("começa fechado, mostrando só o valor de agora", () => {
    montar();
    expect(lista()).toBeNull();
    expect(botao().textContent).toContain("Leitor");
  });

  it("tocar no botão abre a lista com todas as opções", () => {
    montar();
    fireEvent.click(botao());
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(OPCOES);
  });

  it("tocar de novo fecha", () => {
    montar();
    fireEvent.click(botao());
    fireEvent.click(botao());
    expect(lista()).toBeNull();
  });

  // `mousedown`, e não `click`: no clique o alvo já pode ter saído da
  // árvore, e o `contains` responderia "não está dentro" para um toque
  // que era dentro.
  it("tocar fora fecha", () => {
    montar();
    fireEvent.click(botao());
    fireEvent.mouseDown(document.body);
    expect(lista()).toBeNull();
  });

  it("desabilitado não abre", () => {
    montar({ desabilitado: true });
    fireEvent.click(botao());
    expect(lista()).toBeNull();
  });
});

describe("escolher", () => {
  it("clicar numa opção avisa quem chamou e fecha", () => {
    const { aoEscolher } = montar();
    fireEvent.click(botao());
    fireEvent.click(screen.getByRole("option", { name: "Colecionador" }));
    expect(aoEscolher).toHaveBeenCalledWith("Colecionador");
    expect(lista()).toBeNull();
  });

  // Reescolher o que já está em uso não é uma mudança: avisar geraria
  // uma gravação à toa no banco.
  it("escolher o que já está em uso não avisa ninguém", () => {
    const { aoEscolher } = montar();
    fireEvent.click(botao());
    fireEvent.click(screen.getByRole("option", { name: "Leitor" }));
    expect(aoEscolher).not.toHaveBeenCalled();
    expect(lista()).toBeNull();
  });
});

// ---------- o teclado que o `<select>` dava de graça ----------
// Esta é a parte que se perde ao trocar o controle nativo por `div`, e
// por isso é a que mais precisa de teste: sem ela, quem navega por
// teclado fica sem o controle inteiro.
describe("o teclado", () => {
  // O evento nasce na OPÇÃO em foco, e não na caixa: é ela que tem o
  // foco de verdade, e é nela que o navegador dispara a tecla.
  const abrirComTeclado = () => {
    montar();
    fireEvent.click(botao());
    return {
      get foco() {
        return document.activeElement;
      },
    };
  };

  it("abre com o foco no valor de agora, e não no topo", () => {
    montar({ valor: "Centenário" });
    fireEvent.click(botao());
    const opcoes = screen.getAllByRole("option");
    expect(document.activeElement).toBe(opcoes[3]);
  });

  it("a seta para baixo anda um item", () => {
    const l = abrirComTeclado();
    fireEvent.keyDown(l.foco, { key: "ArrowDown" });
    expect(document.activeElement.textContent).toBe("Primeira página");
  });

  it("a seta para cima volta", () => {
    const l = abrirComTeclado();
    fireEvent.keyDown(l.foco, { key: "ArrowDown" });
    fireEvent.keyDown(l.foco, { key: "ArrowDown" });
    fireEvent.keyDown(l.foco, { key: "ArrowUp" });
    expect(document.activeElement.textContent).toBe("Primeira página");
  });

  // Sem os limites, a seta continuaria "andando" além da lista e o foco
  // ficaria preso num índice que não existe.
  // ---------- este teste nasceu fraco ----------
  // Ele olhava só o `document.activeElement`, e sem o limite o índice
  // passava do fim, `children[13]` vinha `undefined` e o `.focus()` não
  // acontecia — o foco FICAVA no último item por acidente, e o teste
  // passava verde com o defeito. Quem denuncia de verdade é o
  // `tabindex`: com o índice fora da lista, opção nenhuma fica
  // alcançável pelo Tab.
  it("não passa das pontas", () => {
    const noTab = () =>
      screen
        .getAllByRole("option")
        .filter((o) => o.getAttribute("tabindex") === "0")
        .map((o) => o.textContent);

    const l = abrirComTeclado();
    fireEvent.keyDown(l.foco, { key: "ArrowUp" });
    expect(document.activeElement.textContent).toBe("Leitor");
    expect(noTab(), "índice foi para -1").toEqual(["Leitor"]);

    for (let i = 0; i < 10; i++) fireEvent.keyDown(l.foco, { key: "ArrowDown" });
    expect(noTab(), "índice passou do fim").toEqual(["Centenário"]);
    expect(document.activeElement.textContent).toBe("Centenário");
  });

  // ---------- a seta não pode rolar a página junto ----------
  // Sem `preventDefault`, a lista anda E o fundo rola. O jsdom não
  // rola nada, então o que dá para prender é o próprio
  // `preventDefault`: o `fireEvent` devolve `false` quando ele foi
  // chamado.
  it("a seta não deixa a página rolar junto", () => {
    const l = abrirComTeclado();
    expect(fireEvent.keyDown(l.foco, { key: "ArrowDown" })).toBe(false);
    expect(fireEvent.keyDown(l.foco, { key: "ArrowUp" })).toBe(false);
    expect(fireEvent.keyDown(l.foco, { key: "End" })).toBe(false);
  });

  it("Home e End vão às pontas de uma vez", () => {
    const l = abrirComTeclado();
    fireEvent.keyDown(l.foco, { key: "End" });
    expect(document.activeElement.textContent).toBe("Centenário");
    fireEvent.keyDown(l.foco, { key: "Home" });
    expect(document.activeElement.textContent).toBe("Leitor");
  });

  it("Enter escolhe o que está em foco", () => {
    const aoEscolher = vi.fn();
    render(
      <Escolha rotulo="Título da conta" valor="Leitor" opcoes={OPCOES} aoEscolher={aoEscolher} />
    );
    fireEvent.click(botao());
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement, { key: "Enter" });
    expect(aoEscolher).toHaveBeenCalledWith("Primeira página");
  });

  it("Espaço também escolhe", () => {
    const aoEscolher = vi.fn();
    render(
      <Escolha rotulo="Título da conta" valor="Leitor" opcoes={OPCOES} aoEscolher={aoEscolher} />
    );
    fireEvent.click(botao());
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement, { key: " " });
    expect(aoEscolher).toHaveBeenCalledWith("Primeira página");
  });

  it("Escape fecha sem escolher nada", () => {
    const aoEscolher = vi.fn();
    render(
      <Escolha rotulo="Título da conta" valor="Leitor" opcoes={OPCOES} aoEscolher={aoEscolher} />
    );
    fireEvent.click(botao());
    fireEvent.keyDown(document.activeElement, { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement, { key: "Escape" });
    expect(lista()).toBeNull();
    expect(aoEscolher).not.toHaveBeenCalled();
  });
});

// ---------- o que o leitor de tela precisa ouvir ----------
// Trocar `<select>` por `div` joga fora semântica que vinha pronta. Ela
// foi refeita à mão, então precisa de teste — senão volta a sumir na
// primeira refatoração.
describe("a semântica", () => {
  it("o botão anuncia que abre uma lista", () => {
    montar();
    expect(botao().getAttribute("aria-haspopup")).toBe("listbox");
    expect(botao().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botao());
    expect(botao().getAttribute("aria-expanded")).toBe("true");
  });

  it("a opção em uso é a marcada", () => {
    montar({ valor: "Colecionador" });
    fireEvent.click(botao());
    const marcadas = screen
      .getAllByRole("option")
      .filter((o) => o.getAttribute("aria-selected") === "true");
    expect(marcadas.map((o) => o.textContent)).toEqual(["Colecionador"]);
  });

  // Num listbox só o item em foco entra na ordem do Tab; sem isso a
  // tecla percorreria os quarenta títulos um a um.
  it("só um item por vez é alcançável pelo Tab", () => {
    montar();
    fireEvent.click(botao());
    const alcancaveis = screen
      .getAllByRole("option")
      .filter((o) => o.getAttribute("tabindex") === "0");
    expect(alcancaveis).toHaveLength(1);
  });
});
