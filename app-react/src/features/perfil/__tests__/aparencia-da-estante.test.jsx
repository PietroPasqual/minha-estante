import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const salvarAparencia = vi.hoisted(() => vi.fn());
vi.mock("../../../services/perfilService", () => ({
  salvarAparencia: (...a) => salvarAparencia(...a),
}));

import { useStore } from "../../../store/useStore";
import AparenciaDaEstante from "../config/AparenciaDaEstante";
import { PALETA_PERFIL } from "../../../lib/paletaPerfil";
import { LIMITE_DESTAQUES } from "../../../lib/destaques";

const AMEIXA = PALETA_PERFIL.find((c) => c.id === "ameixa");

const obra = (id, name, extra = {}) => ({
  id,
  name,
  favorite: true,
  tags: [],
  status: "lendo",
  cover_url: null,
  ...extra,
});

const montar = (perfil = {}, obras = [obra("o1", "Berserk"), obra("o2", "Vagabond")]) => {
  useStore.setState({
    user: { id: "eu", user_metadata: { display_name: "Ana" } },
    perfil: { user_id: "eu", cor_destaque: null, destaques: null, titulo: null, ...perfil },
    obras,
    toast: null,
  });
  return render(<AparenciaDaEstante />);
};

const toast = () => String(useStore.getState().toast?.msg || "");
const escolhidos = () =>
  [...document.querySelectorAll(".destaques-nome")].map((n) => n.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  salvarAparencia.mockImplementation(async (id, campos) => ({
    ...useStore.getState().perfil,
    ...campos,
  }));
});
afterEach(cleanup);

// ---------- o grupo diz para quem a escolha é ----------
// É a diferença entre este grupo e o "Tema" logo acima: o tema é local e
// continua sendo de quem olha; isto vai para o banco e aparece para
// todo mundo. Sem a frase, os dois parecem a mesma coisa.
describe("o grupo deixa claro que isso é o que os outros veem", () => {
  it("tem rótulo e uma frase explicando o alcance", () => {
    const { container } = montar();
    expect(screen.getByText("Sua estante para quem visita")).toBeTruthy();
    expect(container.textContent).toMatch(/aparece para quem visitar sua estante e seu perfil/i);
    expect(container.textContent).toMatch(/o resto do app continua igual para você/i);
  });

  it("a prévia mostra como o topo vai ficar, sem sair da configuração", async () => {
    montar({ cor_destaque: "ameixa", titulo: "Maratonista", destaques: ["o1"] });
    const previa = document.querySelector(".aparencia-previa");
    expect(previa.style.getPropertyValue("--destaque-claro")).toBe(AMEIXA.claro);
    expect(previa.textContent).toContain("Ana");
    expect(previa.querySelector(".selo-titulo").textContent).toBe("Maratonista");
  });
});

// ---------- as opções de cor têm NOME ----------
// Doze bolinhas coloridas não dizem nada a quem não enxerga cor, e não
// dizem nada a ninguém na hora de contar qual escolheu.
describe("escolher a cor", () => {
  it("cada opção é um botão com o nome da cor", () => {
    montar();
    for (const c of PALETA_PERFIL) {
      expect(screen.getByRole("button", { name: c.nome }), `${c.id} sem nome`).toBeTruthy();
    }
  });

  it("o estado é anunciado por `aria-pressed`", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Ameixa" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Ameixa" }).getAttribute("aria-pressed")).toBe(
        "true"
      )
    );
  });

  it("grava o id, e nunca o hex", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Ameixa" }));
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", { cor_destaque: "ameixa" })
    );
  });

  it("'Sem cor' volta ao padrão de hoje", async () => {
    montar({ cor_destaque: "ameixa" });
    fireEvent.click(screen.getByRole("button", { name: "Sem cor" }));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { cor_destaque: null }));
  });
});

// ---------- reordenar sem mouse ----------
// Arrastar não existe para quem navega por teclado. Os botões são o
// caminho principal, e o nome de cada um diz QUAL obra ele move — numa
// lista de quatro, quatro botões "para cima" não dizem nada em voz alta.
describe("reordenar a vitrine só com o teclado", () => {
  const comTres = () =>
    montar({ destaques: ["o1", "o2", "o3"] }, [
      obra("o1", "Berserk"),
      obra("o2", "Vagabond"),
      obra("o3", "Monster"),
    ]);

  it("os botões nomeiam a obra que movem", () => {
    comTres();
    expect(screen.getByRole("button", { name: "Mover Vagabond para cima" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mover Vagabond para baixo" })).toBeTruthy();
  });

  it("subir troca com o de cima", async () => {
    comTres();
    const botao = screen.getByRole("button", { name: "Mover Vagabond para cima" });
    botao.focus();
    expect(document.activeElement).toBe(botao);
    // `click` é o que o Enter e a barra de espaço disparam num `<button>`
    fireEvent.click(botao);
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", { destaques: ["o2", "o1", "o3"] })
    );
    await waitFor(() => expect(escolhidos()).toEqual(["Vagabond", "Berserk", "Monster"]));
  });

  it("descer troca com o de baixo", async () => {
    comTres();
    fireEvent.click(screen.getByRole("button", { name: "Mover Berserk para baixo" }));
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", { destaques: ["o2", "o1", "o3"] })
    );
  });

  // Sem isto, o primeiro item teria um botão que não faz nada — e um
  // botão que promete e não cumpre é pior que um botão que não existe.
  it("o primeiro não sobe e o último não desce", () => {
    comTres();
    expect(screen.getByRole("button", { name: "Mover Berserk para cima" }).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Mover Monster para baixo" }).disabled).toBe(true);
  });

  it("tirar dos destaques é uma ação nomeada", async () => {
    comTres();
    fireEvent.click(screen.getByRole("button", { name: "Tirar Vagabond dos destaques" }));
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", { destaques: ["o1", "o3"] })
    );
  });
});

describe("o limite de quatro", () => {
  it("o quinto não entra, e a tela diz por quê", async () => {
    const cinco = ["o1", "o2", "o3", "o4", "o5"].map((id, i) => obra(id, `Obra ${i + 1}`));
    montar({ destaques: ["o1", "o2", "o3", "o4"] }, cinco);

    fireEvent.click(screen.getByRole("button", { name: "Obra 5" }));

    await waitFor(() => expect(toast()).toMatch(new RegExp(`cabe ${LIMITE_DESTAQUES} obras`)));
    expect(salvarAparencia).not.toHaveBeenCalled();
  });

  it("só obras favoritas podem entrar", () => {
    montar({}, [obra("o1", "Berserk"), obra("o2", "Não favorita", { favorite: false })]);
    expect(screen.getByRole("button", { name: "Berserk" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Não favorita" })).toBeNull();
  });
});

// ---------- falhar tem de devolver a tela ao que era ----------
// A gravação é otimista: a tela vira antes de o banco responder. Quando
// ele recusa, deixar o chip aceso seria mentir sobre o que está gravado
// — e a pessoa só descobriria na próxima vez que abrisse o app.
describe("quando o banco recusa", () => {
  it("reverte a tela e mostra o toast", async () => {
    salvarAparencia.mockRejectedValue(new Error("rede fora"));
    montar({ cor_destaque: "jade" });

    fireEvent.click(screen.getByRole("button", { name: "Ameixa" }));

    await waitFor(() => expect(toast()).toMatch(/Não foi possível salvar a aparência/i));
    expect(useStore.getState().perfil.cor_destaque, "a cor anterior tinha de voltar").toBe("jade");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Ameixa" }).getAttribute("aria-pressed")).toBe(
        "false"
      )
    );
  });

  it("a vitrine também volta ao que era", async () => {
    salvarAparencia.mockRejectedValue(new Error("rede fora"));
    montar({ destaques: ["o1"] });

    fireEvent.click(screen.getByRole("button", { name: "Vagabond" }));

    await waitFor(() => expect(toast()).toBeTruthy());
    expect(useStore.getState().perfil.destaques).toEqual(["o1"]);
    expect(escolhidos()).toEqual(["Berserk"]);
  });

  // ---------- e o 42703 não é "erro ao salvar" ----------
  // Quem não rodou o SQL vê o PostgREST recusar a coluna. Dizer "erro ao
  // salvar" mandaria a pessoa procurar defeito onde não há: o que falta
  // é uma migração, e a mensagem diz isso — igual ao TituloCard.
  it("coluna que não existe vira aviso de migração, com o nome do arquivo", async () => {
    salvarAparencia.mockRejectedValue({
      code: "42703",
      message: "column perfis.cor_destaque does not exist",
    });
    montar();

    fireEvent.click(screen.getByRole("button", { name: "Ameixa" }));

    await waitFor(() => expect(toast()).toMatch(/migração do banco/i));
    expect(toast()).toContain("supabase/aparencia-perfil.sql");
    expect(toast()).not.toMatch(/não foi possível salvar/i);
  });
});

describe("sem nenhum favorito", () => {
  it("explica como ter um, em vez de mostrar uma lista vazia", () => {
    const { container } = montar({}, [obra("o1", "Berserk", { favorite: false })]);
    expect(container.textContent).toMatch(/Toque na ★/);
  });
});
