import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../../../services/socialService", () => ({
  // A `MaratonaCard` do Perfil pergunta por ela. O dublê tem de ter a
  // mesma superfície do módulo: uma chave a menos aqui não é "não
  // usada", é `undefined()` derrubando a árvore inteira.
  estatisticasDe: vi.fn(async () => null),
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
    expect(pagina.classList.contains("tem-acento")).toBe(false);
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

// ---------- a cor do dono não escorre para os amigos dele ----------
// É a mesma regra do feed ("cada card é de uma pessoa"), e ela também
// vale DENTRO de um perfil: o cartão "Quem você acompanha" desenha um
// avatar por amigo, e esses avatares não são do dono da página.
//
// Um teste de CSS, e não de pixel: o que pode dar errado é uma regra
// larga demais (`.tem-acento .perfil-avatar-circle`), e é no arquivo
// que ela é escrita. Foi assim que o defeito existiu — e foi uma foto
// que o pegou, não um teste, o que é exatamente o motivo deste bloco.
describe("a cor do dono fica no avatar dele, e não nos dos amigos", () => {
  // ---------- sem os comentários ----------
  // O comentário que explica o defeito CITA o seletor errado, e a
  // primeira versão deste teste casou com a própria explicação. Um teste
  // que lê CSS tem de olhar para as regras, não para a prosa ao lado.
  const semComentario = (css) => css.replace(/\/\*[\s\S]*?\*\//g, " ");
  const folha = semComentario(
    readFileSync(resolve(import.meta.dirname, "..", "perfil.css"), "utf8")
  );
  const global = semComentario(
    readFileSync(resolve(import.meta.dirname, "..", "..", "..", "styles", "index.css"), "utf8")
  );

  // ---------- o `:not` entrou na Etapa 2, e é parte da regra ----------
  // Este anel é o PADRÃO de quem escolheu cor e não escolheu moldura.
  // Sem o `:not`, ele venceria a moldura por especificidade (0,2,0
  // contra 0,1,0) e a apagaria — desde que o `#app-view` inteiro carrega
  // `tem-acento`, este seletor casa com todo avatar da tela.
  it("o avatar grande do cabeçalho recebe a cor", () => {
    expect(folha).toMatch(/\.tem-acento \.perfil-avatar[^{]*\{[^}]*--acento/);
  });

  it("e cede quando há moldura escolhida", () => {
    expect(folha, "sem o :not, o anel automático apaga a moldura que a pessoa escolheu").toMatch(
      /\.tem-acento \.perfil-avatar:not\(\[class\*="moldura-"\]\)/
    );
  });

  it("o avatar pequeno NÃO recebe a cor por uma regra larga", () => {
    for (const [nome, css] of [
      ["perfil.css", folha],
      ["index.css", global],
    ]) {
      expect(
        css,
        `${nome}: uma regra larga em .perfil-avatar-circle pinta o avatar de ` +
          `cada AMIGO listado no perfil com a cor do dono da página`
      ).not.toMatch(/\.tem-acento \.perfil-avatar-circle/);
    }
  });

  // A prévia da configuração é a exceção, e ela é explícita: lá o avatar
  // pequeno é o SEU, com a SUA cor.
  it("a prévia da configuração continua colorindo o seu próprio avatar", () => {
    expect(global).toMatch(/\.tem-acento\.aparencia-previa \.perfil-avatar-circle/);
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
    expect(pagina.classList.contains("tem-acento")).toBe(false);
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
