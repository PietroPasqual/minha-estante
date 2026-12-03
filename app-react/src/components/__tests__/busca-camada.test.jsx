import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import BuscaCamada from "../BuscaCamada";

const obras = [
  { id: "1", name: "Berserk", tags: ["seinen", "clássico"], status: "lendo" },
  { id: "2", name: "Vinland Saga", tags: ["seinen"], status: "lendo" },
  { id: "3", name: "Frieren", tags: ["fantasia"], status: "comecar" },
];

const montar = (p = {}) =>
  useStore.setState({ obras, busca: "", mostrarArquivadas: false, user: { id: "eu" }, ...p });

beforeEach(() => montar());
afterEach(cleanup);

// ---------- a busca é um destino, não um campo no meio da barra ----------
// No celular ela era um `<input>` numa fileira de seis controles: alvo
// estreito e teclado subindo por cima da própria barra. O que estes
// testes guardam é o que a camada promete em troca.
describe("BuscaCamada", () => {
  it("o campo é a primeira coisa da folha, e já vem focado", () => {
    render(<BuscaCamada onFechar={() => {}} />);
    const campo = screen.getByLabelText("Buscar por nome, tag ou pasta");
    expect(document.activeElement, "quem tocou na lupa pediu para digitar").toBe(campo);
  });

  it("digitar escreve na loja, e é a estante que filtra", () => {
    render(<BuscaCamada onFechar={() => {}} />);
    fireEvent.change(screen.getByLabelText("Buscar por nome, tag ou pasta"), {
      target: { value: "berserk" },
    });
    expect(useStore.getState().busca).toBe("berserk");
  });

  it("diz quantas obras casam, antes de fechar a folha", () => {
    montar({ busca: "sag" });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
  });

  // ---------- a contagem ignora aba e tipo de propósito ----------
  // Aqui a pergunta é "existe isso na minha estante?", e não "isso passa
  // nos filtros ligados". Misturar as duas faria o número dizer zero
  // para uma obra que existe e está numa aba fechada.
  it("a contagem enxerga a estante inteira, e não a aba aberta", () => {
    montar({ busca: "frieren", aba: "lendo" });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
  });

  it("a busca por #tag é entendida", () => {
    montar({ busca: "#seinen" });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("2 obras encontradas")).toBeTruthy();
  });

  it("conta obras pelo nome da pasta, como a estante", () => {
    montar({
      obras: [{ ...obras[0], serie: "Coleção principal" }, obras[1]],
      busca: "principal",
    });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver na estante" })).toBeTruthy();
  });

  it("encontra parte de uma tag quando a busca não começa com #", () => {
    montar({ busca: "antasi" });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
  });

  it("não anuncia resultado para uma #tag incompleta", () => {
    montar({ busca: "#sei" });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("0 obras encontradas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver na estante" })).toBeNull();
  });

  it("busca nas obras arquivadas quando o arquivo está aberto", () => {
    montar({
      obras: [...obras, { id: "4", name: "Volume guardado", tags: ["_arquivada", "seinen"] }],
      mostrarArquivadas: true,
      busca: "guardado",
    });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
  });

  it("os atalhos do arquivo mostram só suas tags visíveis", () => {
    montar({
      obras: [...obras, { id: "4", name: "Volume guardado", tags: ["_arquivada", "seinen"] }],
      mostrarArquivadas: true,
    });
    render(<BuscaCamada onFechar={() => {}} />);
    const chips = [...document.querySelectorAll(".busca-camada-tags .tagchip")];
    expect(chips).toHaveLength(1);
    expect(chips[0].textContent).toContain("seinen");
    expect(chips[0].textContent).toContain("1");
    expect(screen.queryByText("_arquivada")).toBeNull();
    fireEvent.click(chips[0]);
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
  });

  // ---------- não achar na estante não é um beco ----------
  // Um vazio sem próximo passo é um aviso, e aviso é o que o `Vazio`
  // existe para não ser. O passo era desfazer ("Limpar a busca"); agora é
  // seguir: quem procurou uma obra que não tem quase sempre quer
  // conhecê-la, e o termo vai junto para o catálogo.
  it("sem resultado, o vazio leva ao catálogo com o termo digitado", () => {
    montar({ busca: "não existe nada assim" });
    render(<BuscaCamada onFechar={() => {}} />);
    fireEvent.click(
      screen.getByRole("button", { name: /Buscar .não existe nada assim. no catálogo/ })
    );
    expect(useStore.getState().secao).toBe("alta");
    expect(useStore.getState().buscaCatalogo).toBe("não existe nada assim");
  });

  // Achar duas obras não quer dizer que era uma delas: o nome pode ser de
  // uma sequência, de uma adaptação ou de uma obra parecida.
  it("com resultados, o atalho para o catálogo continua à mão", () => {
    montar({ busca: "frieren" });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.getByRole("button", { name: "Ver na estante" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Buscar .frieren. no catálogo/ }));
    expect(useStore.getState().secao).toBe("alta");
    expect(useStore.getState().buscaCatalogo).toBe("frieren");
  });

  // As entradas rápidas são as TAGS da pessoa, e não uma lista de
  // "pesquisas principais" inventada: o app não guarda histórico de
  // busca nem ranking de termos, e destino sem dado por trás é o que
  // este redesenho não faz.
  it("antes de digitar, os atalhos são as tags reais da estante", () => {
    render(<BuscaCamada onFechar={() => {}} />);
    // "seinen" aparece em duas obras e "fantasia" em uma: a ordem é por
    // uso, não alfabética.
    const chips = [...document.querySelectorAll(".busca-camada-tags .tagchip")];
    expect(chips[0].textContent).toContain("seinen");
    fireEvent.click(chips[0]);
    expect(useStore.getState().busca).toBe("#seinen");
  });

  // ---------- "seinen 2", e não "seinen²" ----------
  // O `.tagchip` é inline-flex. Filho direto dele, o número vira item de
  // flex próprio: o espaço antes dele some e ele é centrado pela caixa da
  // fonte mono, não pela linha de base do nome — saía colado e alto,
  // feito expoente. Nome e número têm de morar no mesmo elemento.
  it("a contagem de cada tag divide a linha com o nome, com espaço", () => {
    render(<BuscaCamada onFechar={() => {}} />);
    for (const chip of document.querySelectorAll(".busca-camada-tags .tagchip")) {
      const conta = chip.querySelector(".mono");
      expect(conta.parentElement, "a contagem não pode ser item de flex do chip").not.toBe(chip);
      expect(conta.parentElement.textContent).toMatch(/\S \d+$/);
    }
  });

  // "Drama" e "drama" são a mesma tag (lib/tags.js): separadas, gastavam
  // dois dos seis atalhos, cada um com metade do número.
  it("as grafias de uma tag viram um atalho só, contando as obras de todas", () => {
    montar({
      obras: [
        { id: "1", name: "A", tags: ["Drama"], status: "lendo" },
        { id: "2", name: "B", tags: ["drama"], status: "lendo" },
        { id: "3", name: "C", tags: ["drama", "seinen"], status: "lendo" },
      ],
    });
    render(<BuscaCamada onFechar={() => {}} />);
    const chips = [...document.querySelectorAll(".busca-camada-tags .tagchip")];
    expect(chips.map((c) => c.textContent)).toEqual(["drama 3", "seinen 1"]);
  });

  it("Enter fecha a folha e devolve a estante já filtrada", () => {
    let fechou = false;
    montar({ busca: "berserk" });
    render(<BuscaCamada onFechar={() => (fechou = true)} />);
    fireEvent.keyDown(screen.getByLabelText("Buscar por nome, tag ou pasta"), { key: "Enter" });
    expect(fechou).toBe(true);
    expect(useStore.getState().busca, "fechar não pode limpar o que foi digitado").toBe("berserk");
  });
});

// ---------- a obra achada, com o +1 ali mesmo ----------
// Avançar um capítulo pela lupa eram cinco toques: lupa, digitar, "Ver
// na estante", achar o card, "+". Com a obra listada na própria folha,
// são dois.
describe("BuscaCamada — as obras achadas na própria folha", () => {
  it("lista as obras achadas, até três", () => {
    montar({
      obras: [1, 2, 3, 4].map((n) => ({ id: String(n), name: `Saga ${n}`, status: "lendo" })),
      busca: "saga",
    });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(document.querySelectorAll(".busca-camada-item")).toHaveLength(3);
    expect(
      screen.getByText("4 obras encontradas"),
      "a contagem continua sendo a real"
    ).toBeTruthy();
  });

  it("o +1 avança a obra certa sem fechar a folha", () => {
    const mudarCap = vi.fn();
    const onFechar = vi.fn();
    montar({ busca: "vinland", mudarCap });
    render(<BuscaCamada onFechar={onFechar} />);
    fireEvent.click(screen.getByRole("button", { name: "Mais um capítulo em Vinland Saga" }));
    expect(mudarCap).toHaveBeenCalledWith("2", 1);
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("tocar no nome fecha a folha e abre a obra", () => {
    const irParaObra = vi.fn();
    const onFechar = vi.fn();
    montar({ busca: "frieren", irParaObra });
    render(<BuscaCamada onFechar={onFechar} />);
    fireEvent.click(screen.getByRole("button", { name: /^Frieren/ }));
    expect(onFechar).toHaveBeenCalled();
    expect(irParaObra).toHaveBeenCalledWith(expect.objectContaining({ id: "3" }));
  });

  it("obra finalizada não ganha +1, como no card", () => {
    montar({
      obras: [{ id: "9", name: "Monster", status: "finalizado", chapter: 162, last_chapter: 162 }],
      busca: "monster",
    });
    render(<BuscaCamada onFechar={() => {}} />);
    expect(screen.queryByRole("button", { name: /Mais um/ })).toBeNull();
  });
});
