import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

vi.mock("../../../services/socialService", () => ({
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  registrarVisita: vi.fn(),
}));

import { useStore } from "../../../store/useStore";
import Perfil from "../Perfil";

// ---------- nulo quer dizer "como é hoje" ----------
// As colunas novas são todas anuláveis, e nulo é o estado de TODA conta
// que existe hoje — e de toda conta nova. O caminho que este arquivo
// cobre não é um caso de borda: é o caminho comum.
//
// E ele é o mesmo caminho de um banco SEM a migração: lá as colunas nem
// existem, o serviço recua, e o que chega à tela é exatamente este
// `undefined`. Um teste para os dois, porque são a mesma tela.

const obra = (p = {}) => ({
  id: "o1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: true,
  tags: [],
  cover_url: null,
  rating: 9,
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const montar = (perfil) => {
  useStore.setState({
    user: {
      id: "u1",
      created_at: "2020-01-01T00:00:00.000Z",
      last_sign_in_at: "2026-01-01T00:00:00.000Z",
      user_metadata: { display_name: "Pietro" },
    },
    perfil,
    obras: [obra(), obra({ id: "o2", name: "Vagabond" })],
    amizades: [],
    nomes: {},
    abaPerfil: "perfil",
    aparencias: {},
  });
  return render(<Perfil />);
};

// O perfil de sempre: sem as colunas novas, como quem nunca abriu a
// configuração. Vale como retrato do "antes".
const SEM_NADA = { user_id: "u1", username: "pietro", bio: "" };

afterEach(cleanup);

describe("um perfil sem nenhuma personalização", () => {
  it("abre normalmente", () => {
    const { container } = montar(SEM_NADA);
    expect(container.textContent).toContain("Pietro");
    expect(container.textContent).toContain("Solo Leveling");
  });

  it("não ganha cor: a página fica sem a classe e sem `style`", () => {
    const { container } = montar(SEM_NADA);
    const pagina = container.querySelector(".perfil-page");
    expect(pagina.classList.contains("tem-destaque")).toBe(false);
    expect(pagina.getAttribute("style")).toBeFalsy();
  });

  it("não ganha selo de título", () => {
    const { container } = montar(SEM_NADA);
    expect(container.querySelector(".selo-titulo")).toBeNull();
  });

  // ---------- e a vitrine NÃO se preenche sozinha ----------
  // As duas obras do estado são favoritas. Um bloco que se enchesse com
  // "os quatro primeiros favoritos" transformaria uma escolha da pessoa
  // numa sugestão do app — e apareceria, sem ela ter pedido, para todo
  // mundo que abrisse o perfil dela.
  it("não inventa uma vitrine com favoritos quaisquer", () => {
    const { container } = montar(SEM_NADA);
    expect(container.querySelector(".perfil-destaques")).toBeNull();
    expect(container.querySelectorAll(".perfil-destaque-item")).toHaveLength(0);
  });

  // O cartão de sempre continua onde estava: a vitrine é uma coisa A
  // MAIS, e não a substituição dele.
  it("o cartão de Favoritos continua lá, com tudo", () => {
    const { container } = montar(SEM_NADA);
    expect(screen.getByText("Obras favoritas")).toBeTruthy();
    expect(container.querySelectorAll(".perfil-fav-item")).toHaveLength(2);
  });
});

// ---------- o banco à frente, e o banco atrás ----------
// Um id de cor que este app não conhece (paleta editada, app antigo num
// navegador que não recarregou) não pode pintar nada nem estourar: cai
// em "sem cor", que é o padrão.
describe("valores que este app não conhece", () => {
  it("cor desconhecida vira 'sem cor'", () => {
    const { container } = montar({ ...SEM_NADA, cor_destaque: "cor-do-futuro" });
    const pagina = container.querySelector(".perfil-page");
    expect(pagina.classList.contains("tem-destaque")).toBe(false);
    expect(pagina.getAttribute("style")).toBeFalsy();
  });

  it("destaque apontando para obra que não existe some, sem buraco", () => {
    const { container } = montar({ ...SEM_NADA, destaques: ["nao-existe"] });
    expect(container.querySelector(".perfil-destaques")).toBeNull();
  });

  it("perfil ainda não carregado não derruba a tela", () => {
    const { container } = montar(null);
    expect(container.querySelector(".perfil-page")).toBeTruthy();
    expect(container.textContent).toContain("Pietro");
  });
});
