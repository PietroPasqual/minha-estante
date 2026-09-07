import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  emAltaAgora: vi.fn(async () => []),
  popularesDeSempre: vi.fn(async () => []),
}));

const popularesPorGenero = vi.hoisted(() => vi.fn(async () => []));
const esperaDoAniList = vi.hoisted(() => vi.fn(() => 0));
vi.mock("../../../services/capitulosService", () => ({
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: (...a) => esperaDoAniList(...a),
  popularesPorGenero: (...a) => popularesPorGenero(...a),
}));

vi.mock("../../../services/midiasService", () => ({
  buscarMidia: vi.fn(async () => null),
  vincular: vi.fn(async () => null),
}));
vi.mock("../../../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
vi.mock("../../../lib/media", () => ({
  ehCelular: () => false,
  prefereMenosMovimento: () => true,
  prefereTemaEscuro: () => false,
  focoAutomatico: () => false,
}));

import { useStore } from "../../../store/useStore";
import EmAlta from "../EmAlta";

const obra = (n, extra = {}) => ({
  id: `o${n}`,
  name: `Minha ${n}`,
  tipo: "manga",
  tags: [],
  ...extra,
});

// Três avaliadas do mesmo gênero: o mínimo que o lib/estatisticas.js pede
// para "melhor avaliado" significar alguma coisa.
const ESTANTE_DE_FANTASIA = [
  obra(1, { tags: ["Fantasia"], rating: 9 }),
  obra(2, { tags: ["Fantasia"], rating: 8 }),
  obra(3, { tags: ["Fantasia"], rating: 10 }),
];

// Primeiras palavras DIFERENTES de propósito: a franquia sai da primeira
// palavra do título (ver `franquiaDe`), e três "Candidata N" seriam a
// mesma franquia — a lista inteira viraria um card só, por acerto do
// corte e não por defeito.
const NOMES = ["Alfa", "Beta", "Gama", "Delta", "Épsilon"];
const sug = (n, extra = {}) => ({
  id: `s${n}`,
  titulo: `${NOMES[n - 1]} candidata`,
  total: 100 + n,
  pub: "lancamento",
  capa: null,
  ano: 2010 + n,
  sinopse: "",
  generos: ["Fantasy"],
  altTitles: [],
  adulto: false,
  ids: { anilist: String(n) },
  ...extra,
});

const adicionarDoCatalogo = vi.fn();
const irParaObra = vi.fn();

const montar = (obras = [], user = { id: "u1" }) => {
  useStore.setState({
    user,
    obras,
    adicionarDoCatalogo,
    irParaObra,
    fichaAberta: null,
    buscaCatalogo: "",
    tipoCatalogo: "manga",
    toast: null,
  });
  return render(<EmAlta />);
};

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  popularesPorGenero.mockReset();
  popularesPorGenero.mockResolvedValue([sug(1), sug(2)]);
  esperaDoAniList.mockReset();
  esperaDoAniList.mockReturnValue(0);
  adicionarDoCatalogo.mockReset();
  irParaObra.mockReset();
});
afterEach(cleanup);

// ---------- a recomendação diz de onde veio ----------
// A regra que ordena a lista é a mesma frase que aparece no card. Se as
// duas se separarem, o app passa a explicar uma coisa e fazer outra.
describe("com histórico suficiente", () => {
  it("pede ao catálogo o gênero que a estante mostra, no tipo certo", async () => {
    const { container } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(popularesPorGenero).toHaveBeenCalled());

    // "Fantasia" vira "Fantasy": é o nome que a fonte conhece.
    expect(popularesPorGenero.mock.calls[0][0]).toBe("Fantasy");
    expect(popularesPorGenero.mock.calls[0][1]).toBe("manga");
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
  });

  it("cada card carrega a justificativa da regra que o trouxe", async () => {
    const { container } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.querySelector(".pv-motivo").textContent).toBe(
      "Porque você avaliou bem obras de Fantasia"
    );
  });

  // Sem nota suficiente a regra é outra, e a frase acompanha.
  it("sem notas, a justificativa fala da estante", async () => {
    const { container } = montar([obra(1, { tags: ["Terror"] }), obra(2, { tags: ["Terror"] })]);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.querySelector(".pv-motivo").textContent).toBe(
      "Porque você tem 2 obras de Terror"
    );
  });

  // A recomendação não pode oferecer o que a pessoa já tem.
  it("o que já está na estante não é recomendado", async () => {
    popularesPorGenero.mockResolvedValue([sug(1, { titulo: "Minha 1" }), sug(2)]);
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() => expect(container.textContent).toContain("Beta candidata"));
    expect(container.querySelectorAll(".pv-item")).toHaveLength(1);
  });

  it("o card abre a ficha e adiciona com a mesma ação das outras listas", async () => {
    const { container, getByRole } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));

    fireEvent.click(container.querySelector(".pv-add"));
    expect(adicionarDoCatalogo).toHaveBeenCalledTimes(1);
    expect(adicionarDoCatalogo.mock.calls[0][0]).toMatchObject({ titulo: "Alfa candidata" });

    fireEvent.click(getByRole("button", { name: "Ver a ficha de Alfa candidata" }));
    await waitFor(() => expect(container.querySelector(".ficha-midia")).toBeTruthy());
  });

  // Um gênero favorito devolve a franquia inteira, e sem corte a seção
  // vira uma prateleira só. O embrulho `{ sug, motivo }` já escondeu o
  // título de `diversificar` uma vez — este teste é o que segura isso.
  it("a mesma franquia não ocupa a lista inteira", async () => {
    popularesPorGenero.mockResolvedValue([
      sug(1, { titulo: "Fate stay night" }),
      sug(2, { titulo: "Fate Zero" }),
      sug(3),
    ]);
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
    expect(container.textContent).toContain("Fate stay night");
    expect(container.textContent).not.toContain("Fate Zero");
  });

  // Dois gêneros intercalados: aí a frase do topo seria verdadeira para
  // metade da lista, e cada card carrega a sua.
  it("com dois gêneros, cada card diz de onde veio", async () => {
    popularesPorGenero.mockImplementation(async (genero) =>
      genero === "Fantasy" ? [sug(1)] : [sug(2)]
    );
    const { container } = montar([
      obra(1, { tags: ["Fantasia"], rating: 9 }),
      obra(2, { tags: ["Fantasia"], rating: 9 }),
      obra(3, { tags: ["Fantasia"], rating: 9 }),
      obra(4, { tags: ["Terror"], rating: 9 }),
      obra(5, { tags: ["Terror"], rating: 9 }),
      obra(6, { tags: ["Terror"], rating: 9 }),
    ]);

    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
    const frases = [...container.querySelectorAll(".pv-motivo")].map((e) => e.textContent);
    expect(frases).toEqual([
      "Porque você avaliou bem obras de Fantasia",
      "Porque você avaliou bem obras de Terror",
    ]);
  });

  // Com um gênero só, a mesma frase em cada card é ruído: ela vale para
  // a lista, e é dita uma vez.
  it("justificativa igual para todos aparece uma vez só", async () => {
    const { container } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.querySelectorAll(".pv-motivo")).toHaveLength(1);
  });

  it("falha na fonte de candidatos não derruba a seção", async () => {
    popularesPorGenero.mockRejectedValue(new Error("caiu"));
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() =>
      expect(container.textContent).toMatch(/não foi possível carregar as sugestões/i)
    );
  });

  it("sem candidato sobrando, diz isso — e não some", async () => {
    popularesPorGenero.mockResolvedValue([]);
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() => expect(container.textContent).toMatch(/sem sugestão nova por ora/i));
  });

  // A falha tem volta, e ela é a mesma das outras duas listas da tela.
  it("o «tentar novamente» pergunta de novo", async () => {
    popularesPorGenero.mockRejectedValueOnce(new Error("caiu"));
    const { container, getByRole } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() =>
      expect(container.textContent).toMatch(/não foi possível carregar as sugestões/i)
    );

    fireEvent.click(getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
  });

  // ---------- a pausa do catálogo não vira frase sobre a sua estante ----------
  // O 429 chega como lista vazia (ver `porGeneroNaRede`), e sem esta
  // distinção a seção diria "você já tem (ou já dispensou) as populares
  // desses gêneros" por causa de um limite de requisição.
  it("na pausa do catálogo, diz que é pausa", async () => {
    popularesPorGenero.mockResolvedValue([]);
    esperaDoAniList.mockReturnValue(30);
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() => expect(container.textContent).toMatch(/pediu uma pausa de 30s/i));
    expect(container.textContent).not.toMatch(/sem sugestão nova por ora/i);
  });
});

// ---------- dispensar, e desfazer ----------
describe("não tenho interesse", () => {
  it("tira o card e oferece desfazer", async () => {
    const { container, getByRole } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));

    fireEvent.click(getByRole("button", { name: "Não tenho interesse em Alfa candidata" }));
    await waitFor(() => expect(container.textContent).not.toContain("Alfa candidata"));
    expect(container.textContent).toContain("Beta candidata");

    // A volta é o mesmo desenho da exclusão de obra: acontece na hora, e
    // o aviso traz o desfazer.
    const { desfazer } = useStore.getState().toast;
    expect(desfazer).toBeTruthy();
    desfazer();
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
  });

  it("a dispensa fica guardada na conta, e não vaza para outra", async () => {
    const { container, getByRole } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    fireEvent.click(getByRole("button", { name: "Não tenho interesse em Alfa candidata" }));
    await waitFor(() => expect(container.textContent).not.toContain("Alfa candidata"));

    cleanup();
    // Mesma conta: continua dispensada.
    const volta = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(volta.container.textContent).toContain("Beta candidata"));
    expect(volta.container.textContent).not.toContain("Alfa candidata");

    cleanup();
    // Outra conta: gaveta diferente.
    const outra = montar(ESTANTE_DE_FANTASIA, { id: "u2" });
    await waitFor(() => expect(outra.container.textContent).toContain("Alfa candidata"));
  });
});

// ---------- sem base, a seção NÃO finge que recomenda ----------
describe("conta nova", () => {
  it("convida a escolher gêneros, sem prometer o que não há", async () => {
    const { container } = montar([]);
    await waitFor(() => expect(container.textContent).toMatch(/o que você quer ver por aqui/i));

    expect(container.textContent).not.toContain("Para você");
    expect(popularesPorGenero).not.toHaveBeenCalled();
    // Pular é opção: nada na tela depende da escolha.
    expect(container.textContent).toMatch(/dá para pular/i);
  });

  it("escolher um gênero liga a lista, com a justificativa certa", async () => {
    const { container, getByRole } = montar([]);
    await waitFor(() => expect(container.textContent).toMatch(/o que você quer ver/i));

    fireEvent.click(getByRole("button", { name: "Fantasia" }));

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.querySelector(".pv-motivo").textContent).toBe("Porque você escolheu Fantasia");
    expect(popularesPorGenero.mock.calls[0][0]).toBe("Fantasy");
  });

  // A fonte de candidatos é o AniList, que não cobre série ocidental nem
  // filme. Recomendar anime com rótulo de série seria pior que não
  // recomendar.
  it("estante só de série e filme não vira recomendação individual", async () => {
    const { container } = montar([
      obra(1, { tipo: "serie", tags: ["Drama"], rating: 9 }),
      obra(2, { tipo: "serie", tags: ["Drama"], rating: 9 }),
      obra(3, { tipo: "filme", tags: ["Drama"], rating: 9 }),
    ]);

    await waitFor(() => expect(container.textContent).toMatch(/o que você quer ver por aqui/i));
    expect(popularesPorGenero).not.toHaveBeenCalled();
  });
});
