import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const buscarSugestoes = vi.fn(async () => []);
const esperaDoAniList = vi.fn(() => 0);
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: (...a) => buscarSugestoes(...a),
  esperaDoAniList: (...a) => esperaDoAniList(...a),
}));

// Sugestão só aparece em obra NOVA (quem edita já escolheu o título), e
// obra nova nasce com o campo vazio — o nome precisa ser DIGITADO, senão
// o hook nem chega a procurar. É o mesmo caminho da pessoa de verdade.
const abrir = (tipo = "manga", nome = "Chainsaw Man") => {
  // formAberto sem `id` é obra nova — e obra nova ignora o que vier aqui:
  // o tipo nasce "manga" e o nome, vazio. Escolher e digitar é o único
  // caminho, e é o mesmo da pessoa de verdade.
  useStore.setState({ formAberto: {}, user: { id: "u1" } });
  render(<ObraForm />);
  if (tipo !== "manga") fireEvent.click(document.querySelector(`.chip-tipo[data-tipo="${tipo}"]`));
  fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), { target: { value: nome } });
};

// 600ms de espera antes de ir à rede: o padrão de 1s do waitFor fica
// apertado demais para caber a busca depois disso.
const ate = (fn) => waitFor(fn, { timeout: 3000 });

const sugestao = (extra = {}) => ({
  id: "1", titulo: "Chainsaw Man", total: 97, pub: "finalizada", capa: null, ano: 2018,
  sinopse: "Denji é um jovem endividado que vive com Pochita, um demônio-motosserra.",
  generos: ["Action", "Horror", "Comedy", "Drama"],
  altTitles: ["チェンソーマン"], adulto: false, ids: { anilist: "105778" },
  ...extra,
});

beforeEach(() => {
  cleanup();
  buscarSugestoes.mockClear();
  buscarSugestoes.mockResolvedValue([]);
  esperaDoAniList.mockReturnValue(0);
  useStore.setState({ formAberto: null });
});

describe("a sugestão mostra o que ajuda a escolher", () => {
  // O app é em português; o catálogo devolve em inglês. Mostrar
  // "Slice of Life" deixaria a estante bilíngue sem ninguém pedir.
  it("sinopse curta e gêneros — em português — aparecem na linha", async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();

    await ate(() => expect(screen.getByText(/Denji é um jovem endividado/)).toBeTruthy());
    expect(screen.getByText("Ação")).toBeTruthy();
    expect(screen.getByText("Terror")).toBeTruthy();
    expect(screen.queryByText("Action")).toBeNull();
  });

  // Cinco gêneros empurrariam a linha para fora da tela no celular, que é
  // onde o app mais é usado.
  it("no máximo três gêneros", async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();

    await ate(() => expect(screen.getByText("Ação")).toBeTruthy());
    expect(document.querySelectorAll(".sug-genero")).toHaveLength(3);
    expect(screen.queryByText("Drama")).toBeNull();
  });

  // Era "caps" fixo no JSX: escolher um anime mostrava a unidade de mangá.
  it("a unidade é a do tipo, não 'caps' para tudo", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ titulo: "Frieren", total: 28 })]);
    abrir("anime", "Frieren");

    await ate(() => expect(screen.getByText(/28 ep\./)).toBeTruthy());
  });

  it("a nota da comunidade sai na escala das estrelas", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ nota: 8.94 })]);
    abrir();

    await ate(() => expect(screen.getByText(/★ 8\.9/)).toBeTruthy());
  });

  it("obra sem sinopse nem gênero não deixa buraco na linha", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ sinopse: "", generos: [] })]);
    abrir();

    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());
    expect(document.querySelector(".sug-sinopse")).toBeNull();
    expect(document.querySelector(".sug-generos")).toBeNull();
  });
});

// Tag é campo da PESSOA. Despejar oito rótulos do catálogo dentro dele
// misturaria os dois eixos que o filtro combinado existe para separar —
// por isso o gênero é oferecido, um toque de cada vez, nunca preenchido.
describe("gêneros oferecidos como tag", () => {
  const escolher = async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();
    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));
  };

  it("escolher a obra NÃO preenche as tags sozinho", async () => {
    await escolher();
    expect(screen.getByLabelText(/Tags/i).value).toBe("");
    // mas oferece, e oferece traduzido
    expect(screen.getByRole("button", { name: "+ Ação" })).toBeTruthy();
  });

  it("um toque põe o gênero nas tags", async () => {
    await escolher();
    fireEvent.click(screen.getByRole("button", { name: "+ Ação" }));
    expect(screen.getByLabelText(/Tags/i).value).toBe("Ação");

    fireEvent.click(screen.getByRole("button", { name: "+ Terror" }));
    expect(screen.getByLabelText(/Tags/i).value).toBe("Ação, Terror");
  });

  it("o que já virou tag sai da lista de oferecidos", async () => {
    await escolher();
    fireEvent.click(screen.getByRole("button", { name: "+ Ação" }));
    expect(screen.queryByRole("button", { name: "+ Ação" })).toBeNull();
    expect(screen.getByRole("button", { name: "+ Terror" })).toBeTruthy();
  });

  it("gênero que a pessoa já tinha digitado não é oferecido", async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();
    fireEvent.click(screen.getByText(/Mais detalhes/i));
    fireEvent.change(screen.getByLabelText(/Tags/i), { target: { value: "ação" } });

    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    expect(screen.queryByRole("button", { name: "+ Ação" })).toBeNull();
    expect(screen.getByRole("button", { name: "+ Terror" })).toBeTruthy();
  });

  it("obra sem gênero não mostra a linha de oferta", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ generos: [] })]);
    abrir();
    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    expect(document.querySelector(".tags-sugeridas")).toBeNull();
  });
});

// Limite de requisição chegava na tela igual a "não achei nada" — e a
// pessoa digitava de novo, que é exatamente o que empurra o limite.
describe("a pausa do catálogo é explicada", () => {
  it("diz quantos segundos faltam quando a lista veio vazia por limite", async () => {
    esperaDoAniList.mockReturnValue(42);
    abrir();

    await ate(() => expect(screen.getByText(/O catálogo pediu uma pausa/)).toBeTruthy());
    expect(screen.getByText(/42s/)).toBeTruthy();
    // continua dando para cadastrar à mão: o aviso não bloqueia nada
    expect(screen.getByText(/preencha à mão/)).toBeTruthy();
  });

  it("lista vazia sem limite não inventa aviso nenhum", async () => {
    abrir();
    await ate(() => expect(buscarSugestoes).toHaveBeenCalled());
    expect(screen.queryByText(/O catálogo pediu uma pausa/)).toBeNull();
  });

  it("com sugestões na tela, o aviso não aparece", async () => {
    esperaDoAniList.mockReturnValue(42);
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();

    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());
    expect(screen.queryByText(/O catálogo pediu uma pausa/)).toBeNull();
  });
});
