import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";

const salvarPerfil = vi.hoisted(() => vi.fn(async (id, c) => ({ user_id: id, ...c })));
vi.mock("../../../services/perfilService", () => ({
  salvarPerfil: (...a) => salvarPerfil(...a),
  buscarPerfil: vi.fn(async () => null),
}));

import { useStore } from "../../../store/useStore";
import OrdemModulosModal from "../OrdemModulosModal";
import { MODULOS, OCULTOS } from "../modulos";

// ---------- Arrumar o perfil ----------
// Três controles: subir, descer e mostrar. O que estes testes guardam
// não é que os botões existem — é o que eles fazem com a coluna do
// banco, que é a única coisa que sobrevive ao fechamento do modal.

const IDENTIDADE = MODULOS.filter((m) => m.familia === "identidade");
const setPerfil = vi.fn();
const mostrarToast = vi.fn();
const fecharOrdemModulos = vi.fn();

const montar = (ordem_modulos = null) => {
  useStore.setState({
    user: { id: "u1" },
    perfil: { user_id: "u1", username: "pietro", ordem_modulos },
    setPerfil,
    mostrarToast,
    fecharOrdemModulos,
  });
  return render(<OrdemModulosModal />);
};

// A lista da família "Você", pelos nomes que aparecem nela.
const listaDe = (nome) => {
  const grupo = screen.getByRole("list", { name: new RegExp(nome) });
  return [...grupo.querySelectorAll(".ordem-nome")].map((e) =>
    e.textContent.replace(/^\d+/, "").trim()
  );
};

const itemDe = (rotulo) => screen.getByRole("button", { name: `Subir ${rotulo}` }).closest("li");

beforeEach(() => {
  vi.clearAllMocks();
  salvarPerfil.mockImplementation(async (id, c) => ({ user_id: id, ...c }));
});
afterEach(cleanup);

describe("o que a lista mostra", () => {
  it("as duas famílias, separadas", () => {
    montar();
    expect(screen.getByRole("list", { name: /Você/ })).toBeTruthy();
    expect(screen.getByRole("list", { name: /Acervo/ })).toBeTruthy();
  });

  it("sem ordem salva, a ordem do catálogo", () => {
    montar();
    expect(listaDe("Você")).toEqual(IDENTIDADE.map((m) => m.rotulo));
  });

  it("com ordem salva, a ordem escolhida", () => {
    montar(["titulo", "streak"]);
    expect(listaDe("Você").slice(0, 2)).toEqual(["Título", "Sequência"]);
  });

  it("o escondido aparece na lista, no fim e marcado", () => {
    montar(["titulo", OCULTOS, "streak"]);
    const nomes = listaDe("Você");
    expect(nomes[nomes.length - 1]).toBe("Sequência");
    expect(itemDe("Sequência").className).toContain("escondido");
    expect(
      within(itemDe("Sequência"))
        .getByRole("button", { name: "Mostrar" })
        .getAttribute("aria-pressed")
    ).toBe("false");
  });
});

describe("subir e descer", () => {
  it("subir troca com o de cima", () => {
    montar();
    const antes = listaDe("Você");
    fireEvent.click(screen.getByRole("button", { name: `Subir ${antes[1]}` }));
    const depois = listaDe("Você");
    expect(depois[0]).toBe(antes[1]);
    expect(depois[1]).toBe(antes[0]);
  });

  it("descer troca com o de baixo", () => {
    montar();
    const antes = listaDe("Você");
    fireEvent.click(screen.getByRole("button", { name: `Descer ${antes[0]}` }));
    expect(listaDe("Você")[1]).toBe(antes[0]);
  });

  // Nas pontas o botão não pode existir ativo: apertá-lo não faria nada,
  // e um botão que não faz nada é uma promessa quebrada.
  it("o primeiro não sobe e o último não desce", () => {
    montar();
    const nomes = listaDe("Você");
    expect(screen.getByRole("button", { name: `Subir ${nomes[0]}` }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: `Descer ${nomes[nomes.length - 1]}` }).disabled).toBe(
      true
    );
  });

  it("uma família não mexe na outra", () => {
    montar();
    const acervoAntes = listaDe("Acervo");
    fireEvent.click(screen.getByRole("button", { name: `Descer ${listaDe("Você")[0]}` }));
    expect(listaDe("Acervo")).toEqual(acervoAntes);
  });
});

describe("o anúncio para quem não vê a lista se mexer", () => {
  // Sem ele, apertar "Subir" não produz retorno nenhum num leitor de
  // tela: o foco continua no mesmo botão, e o botão diz a mesma coisa.
  it("diz o bloco e a posição nova", () => {
    montar();
    const nomes = listaDe("Você");
    fireEvent.click(screen.getByRole("button", { name: `Subir ${nomes[1]}` }));
    expect(screen.getByRole("status").textContent).toBe(
      `${nomes[1]}: posição 1 de ${nomes.length}`
    );
  });

  it("e diz quando um bloco foi escondido ou trazido de volta", () => {
    montar();
    const primeiro = listaDe("Você")[0];
    fireEvent.click(within(itemDe(primeiro)).getByRole("button", { name: "Mostrar" }));
    expect(screen.getByRole("status").textContent).toBe(`${primeiro}: escondido`);
    fireEvent.click(within(itemDe(primeiro)).getByRole("button", { name: "Mostrar" }));
    expect(screen.getByRole("status").textContent).toBe(`${primeiro}: aparecendo`);
  });
});

describe("mostrar", () => {
  // ---------- o estado tem de ser VISTO e ouvido ----------
  // A primeira versão tinha só o `aria-pressed`, e na tela os catorze
  // chips ficavam idênticos: ligado e desligado desenhavam igual. A
  // captura do harness é que mostrou.
  it("o alternador diz o estado por aria-pressed E pela classe", () => {
    montar();
    const primeiro = listaDe("Você")[0];
    const botao = within(itemDe(primeiro)).getByRole("button", { name: "Mostrar" });
    expect(botao.getAttribute("aria-pressed")).toBe("true");
    expect(botao.className).toContain("on");

    fireEvent.click(botao);
    const depois = within(itemDe(primeiro)).getByRole("button", { name: "Mostrar" });
    expect(depois.getAttribute("aria-pressed")).toBe("false");
    expect(depois.className).not.toContain("on");
  });

  // Esconder não tira o bloco da LISTA: é daqui que a pessoa o traz de
  // volta, e um bloco que sumisse ao ser escondido seria irrecuperável.
  it("esconder não tira o bloco da lista", () => {
    montar();
    const antes = listaDe("Você");
    fireEvent.click(within(itemDe(antes[0])).getByRole("button", { name: "Mostrar" }));
    expect(listaDe("Você")).toEqual(antes);
  });
});

describe("salvar", () => {
  it("grava a ordem das duas famílias na mesma coluna", async () => {
    montar();
    const nomes = listaDe("Você");
    fireEvent.click(screen.getByRole("button", { name: `Subir ${nomes[1]}` }));
    fireEvent.click(screen.getByRole("button", { name: /^Salvar/ }));

    await waitFor(() => expect(salvarPerfil).toHaveBeenCalled());
    const [, campos] = salvarPerfil.mock.calls[0];
    const ordem = campos.ordem_modulos;
    // A família "Você" com os dois primeiros trocados…
    const ids = IDENTIDADE.map((m) => m.id);
    const esperado = [ids[1], ids[0], ...ids.slice(2)];
    expect(ordem.filter((id) => ids.includes(id))).toEqual(esperado);
    // …e a do acervo inteira junto, na mesma coluna.
    expect(ordem.filter((id) => !ids.includes(id) && id !== OCULTOS).length).toBeGreaterThan(0);
  });

  it("um bloco escondido entra depois do marcador", async () => {
    montar();
    const primeiro = listaDe("Você")[0];
    fireEvent.click(within(itemDe(primeiro)).getByRole("button", { name: "Mostrar" }));
    fireEvent.click(screen.getByRole("button", { name: /^Salvar/ }));

    await waitFor(() => expect(salvarPerfil).toHaveBeenCalled());
    const ordem = salvarPerfil.mock.calls[0][1].ordem_modulos;
    const divisa = ordem.indexOf(OCULTOS);
    expect(divisa).toBeGreaterThan(-1);
    expect(ordem.slice(divisa + 1)).toContain(IDENTIDADE[0].id);
  });

  it("salvar fecha o modal", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /^Salvar/ }));
    await waitFor(() => expect(fecharOrdemModulos).toHaveBeenCalled());
  });

  // ---------- o desfazer, que é o que falta quando falta ----------
  // Sem ele, uma falha de rede deixaria a tela mostrando a ordem nova
  // com o banco ainda na antiga — e a pessoa descobriria no próximo
  // recarregamento.
  it("a rede recusando, a ordem antiga volta e o modal fica aberto", async () => {
    salvarPerfil.mockRejectedValueOnce(new Error("sem rede"));
    montar(["titulo", "streak"]);
    fireEvent.click(screen.getByRole("button", { name: /^Salvar/ }));
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled());
    expect(fecharOrdemModulos).not.toHaveBeenCalled();
    expect(setPerfil).toHaveBeenLastCalledWith(
      expect.objectContaining({ ordem_modulos: ["titulo", "streak"] })
    );
  });
});

describe("voltar ao padrão", () => {
  it("devolve a ordem do catálogo, sem salvar sozinho", () => {
    montar(["titulo", OCULTOS, "streak"]);
    fireEvent.click(screen.getByRole("button", { name: "Voltar ao padrão" }));
    expect(listaDe("Você")).toEqual(IDENTIDADE.map((m) => m.rotulo));
    // Um botão que grava sem confirmação, dentro de um modal que TEM
    // botão de salvar, seria dois contratos na mesma tela.
    expect(salvarPerfil).not.toHaveBeenCalled();
  });
});

// ---------- o botão conta o que vai aparecer ----------
// "Salvar (14 blocos)" com seis escondidos dizia que esconder não tinha
// funcionado.
describe("o rótulo do salvar", () => {
  it("diminui ao esconder um bloco", () => {
    montar();
    const salvar = () => screen.getByRole("button", { name: /^Salvar \(/ });
    const antes = Number(salvar().textContent.match(/\d+/)[0]);
    const destaques = within(itemDe("Destaques")).getByRole("button", { name: "Mostrar" });
    fireEvent.click(destaques);
    expect(salvar().textContent).toBe(`Salvar (${antes - 1} visíveis)`);
  });
});
