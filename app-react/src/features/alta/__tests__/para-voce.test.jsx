import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, within, act } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  emAltaAgora: vi.fn(async () => []),
  popularesDeSempre: vi.fn(async () => []),
}));

const popularesPorGenero = vi.hoisted(() => vi.fn(async () => []));
const popularesPorGeneroTmdb = vi.hoisted(() => vi.fn(async () => []));
const parecidasCom = vi.hoisted(() => vi.fn(async () => []));
const esperaDoAniList = vi.hoisted(() => vi.fn(() => 0));
vi.mock("../../../services/capitulosService", () => ({
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: (...a) => esperaDoAniList(...a),
  popularesPorGenero: (...a) => popularesPorGenero(...a),
  popularesPorGeneroTmdb: (...a) => popularesPorGeneroTmdb(...a),
  parecidasCom: (...a) => parecidasCom(...a),
}));

// O catálogo devolve o id do AniList de cada obra vinculada — é dele
// que sai a pergunta "quem gostou desta, gostou de quê?".
const idsDoAniList = vi.hoisted(() => vi.fn(async () => new Map()));
vi.mock("../../../services/midiasService", () => ({
  buscarMidia: vi.fn(async () => null),
  vincular: vi.fn(async () => null),
  idsDoAniList: (...a) => idsDoAniList(...a),
}));
vi.mock("../../../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
vi.mock("../../../lib/media", () => ({
  ehCelular: () => false,
  prefereMenosMovimento: () => true,
  prefereTemaEscuro: () => false,
  focoAutomatico: () => false,
}));

import { useStore } from "../../../store/useStore";
import { gravarPreferencias } from "../../../lib/gostos";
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

// `carregando` é o sinal da estante a caminho (ver `carregarObras`), e o
// padrão do store é `true`. Aqui a estante já chegou; o caso de ela
// ainda estar vindo tem o bloco dele, no fim do arquivo.
const montar = (obras = [], user = { id: "u1" }, { carregando = false } = {}) => {
  useStore.setState({
    user,
    obras,
    carregando,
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
  popularesPorGeneroTmdb.mockReset();
  popularesPorGeneroTmdb.mockResolvedValue([]);
  parecidasCom.mockReset();
  parecidasCom.mockResolvedValue([]);
  idsDoAniList.mockReset();
  // Sem vínculo por padrão: a estante de teste recomenda por gênero, que
  // é o caminho de quem não tem obra vinculada — a maioria hoje.
  idsDoAniList.mockResolvedValue(new Map());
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
      sug(1, { titulo: "Fate/stay night" }),
      sug(2, { titulo: "Fate/Zero" }),
      sug(3),
    ]);
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
    expect(container.textContent).toContain("Fate/stay night");
    expect(container.textContent).not.toContain("Fate/Zero");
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

// ---------- e os OUTROS tipos, não só o mais frequente ----------
// Uma estante de mangá e anime travava na recomendação de mangá — o
// tipo mais frequente engolia o resto. Este bloco é a queixa virando
// teste: com dois tipos na estante, a seção pergunta pelos dois.
describe("estante de mais de um tipo", () => {
  const ESTANTE_MISTA = [
    obra(1, { tipo: "manga", tags: ["Fantasia"], rating: 9 }),
    obra(2, { tipo: "manga", tags: ["Fantasia"], rating: 8 }),
    obra(3, { tipo: "manga", tags: ["Fantasia"], rating: 10 }),
    obra(4, { tipo: "anime", tags: ["Fantasia"], rating: 9 }),
  ];

  it("pergunta pelo gênero nos DOIS tipos, não só no mais frequente", async () => {
    montar(ESTANTE_MISTA);
    await waitFor(() => expect(popularesPorGenero).toHaveBeenCalledTimes(2));

    const tipos = popularesPorGenero.mock.calls.map((c) => c[1]).sort();
    expect(tipos).toEqual(["anime", "manga"]);
  });

  it("cada card mostra a unidade do SEU tipo, mesmo misturados", async () => {
    popularesPorGenero.mockImplementation(async (_g, tipo) =>
      tipo === "manga" ? [sug(1, { total: 50 })] : [sug(2, { total: 12 })]
    );
    const { container } = montar(ESTANTE_MISTA);

    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
    const metas = [...container.querySelectorAll(".pv-meta")].map((e) => e.textContent);
    expect(metas.some((m) => m.includes("50 cap."))).toBe(true);
    expect(metas.some((m) => m.includes("12 ep."))).toBe(true);
  });

  it("o subtítulo nomeia os dois tipos", async () => {
    const { container } = montar(ESTANTE_MISTA);
    await waitFor(() => expect(popularesPorGenero).toHaveBeenCalledTimes(2));
    expect(container.textContent).toMatch(/de mangá\/manhwa e anime/i);
  });

  // Com três, "mangá e anime e livro" é o que ninguém escreve — a
  // vírgula entra nos do meio, e só o último ganha o "e".
  it("com três tipos, o subtítulo usa vírgula e um só «e»", async () => {
    const { container } = montar([
      obra(1, { tipo: "manga", tags: ["Fantasia"], rating: 9 }),
      obra(2, { tipo: "manga", tags: ["Fantasia"], rating: 8 }),
      obra(3, { tipo: "manga", tags: ["Fantasia"], rating: 10 }),
      obra(4, { tipo: "anime", tags: ["Fantasia"], rating: 9 }),
      obra(5, { tipo: "livro", tags: ["Fantasia"], rating: 9 }),
    ]);
    await waitFor(() => expect(popularesPorGenero).toHaveBeenCalledTimes(3));
    expect(container.textContent).toMatch(/de mangá\/manhwa, anime e livro/i);
  });

  it("adicionar um card de anime chama a mesma ação, com o tipo certo", async () => {
    popularesPorGenero.mockImplementation(async (_g, tipo) =>
      tipo === "anime" ? [sug(9, { titulo: "Só anime" })] : []
    );
    const { container } = montar(ESTANTE_MISTA);
    await waitFor(() => expect(container.textContent).toContain("Só anime"));

    fireEvent.click(container.querySelector(".pv-add"));
    expect(adicionarDoCatalogo).toHaveBeenCalledTimes(1);
    expect(adicionarDoCatalogo.mock.calls[0][0]).toMatchObject({
      titulo: "Só anime",
      tipo: "anime",
    });
  });

  // Um tipo só na estante continua pedindo só um — sem inflar o número
  // de consultas para quem não tem base nenhuma para o segundo.
  it("estante de um tipo só continua com uma pergunta por gênero", async () => {
    montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(popularesPorGenero).toHaveBeenCalled());
    expect(popularesPorGenero.mock.calls.every((c) => c[1] === "manga")).toBe(true);
  });

  // Três tipos na estante, não só dois: o teto que existia era de
  // gêneros, não de tipos, e travar em dois tipos deixaria o livro de
  // fora mesmo quando a estante o tem.
  it("estante de mangá, anime e livro pergunta pelos três", async () => {
    montar([
      obra(1, { tipo: "manga", tags: ["Fantasia"], rating: 9 }),
      obra(2, { tipo: "manga", tags: ["Fantasia"], rating: 8 }),
      obra(3, { tipo: "manga", tags: ["Fantasia"], rating: 10 }),
      obra(4, { tipo: "anime", tags: ["Fantasia"], rating: 9 }),
      obra(5, { tipo: "livro", tags: ["Fantasia"], rating: 9 }),
    ]);
    await waitFor(() => expect(popularesPorGenero).toHaveBeenCalledTimes(3));
    const tipos = popularesPorGenero.mock.calls.map((c) => c[1]).sort();
    expect(tipos).toEqual(["anime", "livro", "manga"]);
  });

  // ---------- o filtro é NA TELA, sem pedir de novo ao catálogo ----------
  // Primeiras palavras diferentes de propósito — ver o comentário junto
  // de `NOMES`: títulos que começam igual são a MESMA franquia para o
  // `diversificar`, e um dos dois sairia cortado antes do filtro nem
  // entrar em cena.
  it("filtrar por tipo mostra só aquele tipo, sem nova consulta", async () => {
    popularesPorGenero.mockImplementation(async (_g, tipo) =>
      tipo === "manga"
        ? [sug(1, { titulo: "Mangá exclusivo" })]
        : [sug(2, { titulo: "Anime exclusivo" })]
    );
    const { container } = montar(ESTANTE_MISTA);
    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
    const chamadas = popularesPorGenero.mock.calls.length;
    // Escopado ao filtro DESTA seção: "Anime" também é o nome de um chip
    // da busca no catálogo, logo acima na mesma tela.
    const filtro = within(container.querySelector(".pv-filtro-tipos"));

    fireEvent.click(filtro.getByRole("button", { name: /^Anime$/ }));
    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(1));
    expect(container.textContent).toContain("Anime exclusivo");
    expect(container.textContent).not.toContain("Mangá exclusivo");
    // Nenhum clique de filtro pergunta de novo ao catálogo — os dois
    // tipos já tinham chegado juntos.
    expect(popularesPorGenero.mock.calls.length).toBe(chamadas);

    fireEvent.click(filtro.getByRole("button", { name: "Todos" }));
    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
  });

  it("sem mais de um tipo, não aparece filtro nenhum", async () => {
    const { container } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.querySelector(".pv-filtro-tipos")).toBeNull();
  });
});

// ---------- dispensou tudo? tem como pedir mais ----------
// "Tentar novamente" com a MESMA pergunta bate no cache de 24h (ver
// `comCache`) e devolve a MESMA lista — que, toda dispensada, é uma
// lista vazia de novo. O botão de recarregar aqui PEDE MAIS (um `limite`
// maior é uma chave de cache diferente), que é o que de fato pode trazer
// candidato novo.
describe("trocar sugestões", () => {
  // A PÁGINA é o que muda: pedir de novo o mesmo lote bateria no mesmo
  // cache de 24h e devolveria a mesma lista — dispensada, é uma lista
  // vazia de novo.
  it("depois de dispensar tudo, buscar novas pede a página seguinte", async () => {
    popularesPorGenero.mockImplementation(async (_g, _tipo, _n, pagina) =>
      pagina > 1 ? [sug(2)] : [sug(1)]
    );
    const { container, getByRole } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));

    fireEvent.click(getByRole("button", { name: "Não tenho interesse em Alfa candidata" }));
    await waitFor(() => expect(container.textContent).toMatch(/sem sugestão nova por ora/i));

    fireEvent.click(getByRole("button", { name: "Buscar novas sugestões" }));

    await waitFor(() => expect(popularesPorGenero.mock.calls.some((c) => c[3] > 1)).toBe(true));
    await waitFor(() => expect(container.textContent).toContain("Beta candidata"));
  });

  // ---------- e sem precisar dispensar nada ----------
  // O botão do cabeçalho existe para quem só quer ver outra coisa.
  it("o «trocar» do cabeçalho está sempre à mão", async () => {
    popularesPorGenero.mockImplementation(async (_g, _tipo, _n, pagina) =>
      pagina > 1 ? [sug(3)] : [sug(1)]
    );
    const { container, getByRole } = montar(ESTANTE_DE_FANTASIA);
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));

    fireEvent.click(getByRole("button", { name: /Trocar/ }));
    await waitFor(() => expect(container.textContent).toContain("Gama candidata"));
    expect(container.textContent).not.toContain("Alfa candidata");
  });
});

// ---------- a recomendação boa: "quem gostou desta, gostou daquela" ----------
// Gênero diz pouco: "Fantasia" cabe em Berserk e em Sailor Moon. A obra
// que você deu 9 não cabe em qualquer coisa, e é o sinal mais forte que
// este app tem.
describe("recomendação por semente", () => {
  const COM_VINCULO = [
    obra(1, { name: "Berserk", midia_id: "m1", tags: ["Fantasia"], rating: 10 }),
    obra(2, { tags: ["Fantasia"], rating: 9 }),
    obra(3, { tags: ["Fantasia"], rating: 8 }),
  ];

  it("pergunta ao catálogo pelo id da obra que você gostou", async () => {
    idsDoAniList.mockResolvedValue(new Map([["m1", 30002]]));
    parecidasCom.mockResolvedValue([sug(4, { titulo: "Delta parecida" })]);
    const { container } = montar(COM_VINCULO);

    await waitFor(() => expect(parecidasCom).toHaveBeenCalled());
    expect(parecidasCom.mock.calls[0][0]).toBe(30002);
    expect(parecidasCom.mock.calls[0][1]).toBe("manga");
    await waitFor(() => expect(container.textContent).toContain("Delta parecida"));
  });

  // A frase é verificável: você deu 10 para Berserk.
  it("a justificativa nomeia a obra, não o gênero", async () => {
    idsDoAniList.mockResolvedValue(new Map([["m1", 30002]]));
    parecidasCom.mockResolvedValue([sug(4, { titulo: "Delta parecida" })]);
    popularesPorGenero.mockResolvedValue([]);
    const { container } = montar(COM_VINCULO);

    await waitFor(() => expect(container.textContent).toContain("Delta parecida"));
    expect(container.textContent).toContain("Porque você gostou de Berserk");
  });

  // Sem vínculo não há id, e sem id não há pergunta — mas a seção não
  // fica vazia: o caminho por gênero continua existindo para ela.
  it("sem obra vinculada, cai no gênero sem reclamar", async () => {
    idsDoAniList.mockResolvedValue(new Map());
    const { container } = montar(ESTANTE_DE_FANTASIA);

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(parecidasCom).not.toHaveBeenCalled();
    expect(popularesPorGenero).toHaveBeenCalled();
  });

  // ---------- uma fonte que cai não apaga as outras ----------
  // O id externo do catálogo vem de fontes variadas e pode estar velho:
  // o AniList responde 404 a `Media(id:)` que não existe. Um id ruim
  // derrubava a seção INTEIRA, inclusive as sugestões por gênero que
  // estavam boas — era isso que deixava o "Para você" sem buscar nada.
  it("semente que falha deixa as sugestões por gênero de pé", async () => {
    idsDoAniList.mockResolvedValue(new Map([["m1", 30002]]));
    parecidasCom.mockRejectedValue(new Error("404 no AniList"));
    popularesPorGenero.mockResolvedValue([sug(1)]);
    const { container } = montar(COM_VINCULO);

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.textContent).not.toMatch(/não foi possível carregar/i);
  });

  it("catálogo fora do ar para ler os ids também não derruba o gênero", async () => {
    idsDoAniList.mockRejectedValue(new Error("banco caiu"));
    popularesPorGenero.mockResolvedValue([sug(1)]);
    const { container } = montar(COM_VINCULO);

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(container.textContent).not.toMatch(/não foi possível carregar/i);
  });

  // O erro fica reservado para quando não sobrou NADA: dizer "não foi
  // possível" ao lado de seis cards seria mentira, e dizer "você já viu
  // tudo" quando na verdade caiu também.
  it("com TUDO caído, aí sim a seção diz que falhou", async () => {
    idsDoAniList.mockResolvedValue(new Map([["m1", 30002]]));
    parecidasCom.mockRejectedValue(new Error("caiu"));
    popularesPorGenero.mockRejectedValue(new Error("caiu"));
    const { container } = montar(COM_VINCULO);

    await waitFor(() =>
      expect(container.textContent).toMatch(/não foi possível carregar as sugestões/i)
    );
  });

  // Nada caiu e nada sobrou: é outra frase, e não a de falha.
  it("sem candidato e sem queda, diz que acabou — não que falhou", async () => {
    idsDoAniList.mockResolvedValue(new Map());
    popularesPorGenero.mockResolvedValue([]);
    const { container } = montar(COM_VINCULO);

    await waitFor(() => expect(container.textContent).toMatch(/sem sugestão nova por ora/i));
    expect(container.textContent).not.toMatch(/não foi possível carregar/i);
  });

  // Semente e gênero na mesma lista: a de semente abre, porque é a mais
  // forte — `diversificar` intercala pela ordem das listas.
  it("a sugestão da semente vem antes da do gênero", async () => {
    idsDoAniList.mockResolvedValue(new Map([["m1", 30002]]));
    parecidasCom.mockResolvedValue([sug(4, { titulo: "Delta parecida" })]);
    popularesPorGenero.mockResolvedValue([sug(1)]);
    const { container } = montar(COM_VINCULO);

    await waitFor(() => expect(container.querySelectorAll(".pv-item")).toHaveLength(2));
    const nomes = [...container.querySelectorAll(".pv-nome")].map((e) => e.textContent);
    expect(nomes[0]).toBe("Delta parecida");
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

  // ---------- série e filme deixaram de ficar de fora ----------
  // O AniList não os cobre, e por isso a seção inteira calava para quem
  // só tinha esses tipos. Quem responde por eles é o TMDB, pelo
  // /discover — e o gênero vai como NÚMERO, que é como ele fala.
  it("estante de série e filme recomenda pelo TMDB, e não pelo AniList", async () => {
    popularesPorGeneroTmdb.mockResolvedValue([sug(1)]);
    const { container } = montar([
      obra(1, { tipo: "serie", tags: ["Drama"], rating: 9 }),
      obra(2, { tipo: "serie", tags: ["Drama"], rating: 9 }),
      obra(3, { tipo: "filme", tags: ["Drama"], rating: 9 }),
    ]);

    await waitFor(() => expect(popularesPorGeneroTmdb).toHaveBeenCalled());
    // 18 é "Drama" no TMDB, nas duas listas (filme e série).
    expect(popularesPorGeneroTmdb.mock.calls[0][0]).toBe(18);
    expect(["serie", "filme"]).toContain(popularesPorGeneroTmdb.mock.calls[0][1]);
    expect(popularesPorGenero).not.toHaveBeenCalled();
    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
  });

  // Gênero que o TMDB não tem naquele catálogo não vira consulta: pedir
  // o id errado traria uma lista que não é do gênero pedido.
  it("gênero sem equivalente no TMDB não vira consulta", async () => {
    const { container } = montar([
      // "Terror" existe em filme (27) e NÃO existe em série.
      obra(1, { tipo: "serie", tags: ["Terror"], rating: 9 }),
      obra(2, { tipo: "serie", tags: ["Terror"], rating: 9 }),
      obra(3, { tipo: "serie", tags: ["Terror"], rating: 9 }),
    ]);

    await waitFor(() => expect(container.querySelector(".pv")).toBeTruthy());
    expect(popularesPorGeneroTmdb).not.toHaveBeenCalled();
  });

  // ---------- o gênero se escolhe POR TIPO ----------
  // Este é o defeito que apareceu em uso, e ele não parecia defeito: as
  // fichinhas mostravam "Filme" e "Série/TV", a pessoa apertava, e a
  // lista vinha vazia dizendo "você já tem (ou já dispensou) o que este
  // gênero devolveu" — uma frase sobre a estante dela, dita porque
  // pergunta nenhuma tinha sido feita.
  //
  // A causa: os dois gêneros mais fortes iam para todos os tipos. Uma
  // estante de mangá ranqueia "Sobrenatural" e "Psicológico", que são
  // palavras do AniList; a lista de gêneros do TMDB não tem nenhuma das
  // duas, então série e filme viravam zero consulta.
  const ESTANTE_DE_MANGA_COM_SERIE = [
    obra(1, { tags: ["Sobrenatural"], rating: 10 }),
    obra(2, { tags: ["Sobrenatural"], rating: 10 }),
    obra(3, { tags: ["Sobrenatural"], rating: 10 }),
    obra(4, { tags: ["Psicológico"], rating: 9 }),
    obra(5, { tags: ["Psicológico"], rating: 9 }),
    obra(6, { tags: ["Psicológico"], rating: 9 }),
    obra(7, { tags: ["Ação"], rating: 8 }),
    obra(8, { tags: ["Ação"], rating: 8 }),
    obra(9, { tags: ["Ação"], rating: 8 }),
    obra(10, { tipo: "serie" }),
  ];

  it("série desce o ranking até um gênero que o TMDB conhece", async () => {
    popularesPorGeneroTmdb.mockResolvedValue([sug(1)]);
    montar(ESTANTE_DE_MANGA_COM_SERIE);

    await waitFor(() => expect(popularesPorGeneroTmdb).toHaveBeenCalled());
    // 10759 é "Action & Adventure", a lista de SÉRIE do TMDB. Ele só
    // chega aqui porque "Ação" está em terceiro no ranking — as duas
    // primeiras o TMDB não conhece.
    expect(popularesPorGeneroTmdb.mock.calls.map((c) => c[0])).toContain(10759);
    expect(popularesPorGeneroTmdb.mock.calls.every((c) => c[1] === "serie")).toBe(true);

    // E mangá continua perguntando o que É o gosto da pessoa, sem
    // rebaixar nada por causa do TMDB.
    const doAniList = popularesPorGenero.mock.calls.map((c) => c[0]);
    expect(doAniList).toContain("Supernatural");
    expect(doAniList).toContain("Psychological");
  });

  // ---------- "não perguntei nada" não é "não sobrou nada" ----------
  // Quando NEM descendo o ranking há gênero em comum, a lista vazia
  // continua certa — mas a frase de quem já viu tudo, não. E oferecer
  // "Buscar novas sugestões" seria oferecer repetir uma pergunta que
  // nunca foi feita.
  it("tipo sem gênero em comum diz que não houve o que perguntar", async () => {
    popularesPorGenero.mockResolvedValue([sug(1)]);
    const { container } = montar([
      obra(1, { tags: ["Sobrenatural"], rating: 10 }),
      obra(2, { tags: ["Sobrenatural"], rating: 10 }),
      obra(3, { tags: ["Sobrenatural"], rating: 10 }),
      obra(4, { tipo: "serie" }),
    ]);

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(popularesPorGeneroTmdb).not.toHaveBeenCalled();

    const filtro = within(container.querySelector(".pv-filtro-tipos"));
    fireEvent.click(filtro.getByRole("button", { name: /Série/ }));

    await waitFor(() => expect(container.textContent).toMatch(/não houve o que perguntar/i));
    expect(container.textContent).not.toMatch(/já tem \(ou já dispensou\)/i);
    expect(container.querySelector(".pv .alta-tentar")).toBeNull();
  });

  // ---------- a semente também precisa CABER na fonte ----------
  // Uma série bem avaliada e vinculada entra em `sementesParaVoce` como
  // qualquer outra obra — mas a pergunta "quem gostou desta gostou de
  // quê?" só existe no AniList, e o `candidatosDeSemente` descarta as
  // sementes de série, dorama e filme. Contar essa semente como pergunta
  // feita devolvia a frase errada justamente para quem tem série boa na
  // estante, que é o caso deste PR inteiro.
  it("semente de série não conta como pergunta feita", async () => {
    popularesPorGenero.mockResolvedValue([sug(1)]);
    idsDoAniList.mockResolvedValue(new Map([["m9", 42]]));
    const { container } = montar([
      obra(1, { tags: ["Sobrenatural"], rating: 10 }),
      obra(2, { tags: ["Sobrenatural"], rating: 10 }),
      obra(3, { tags: ["Sobrenatural"], rating: 10 }),
      // Vinculada e nota 10: vira semente, e mesmo assim nenhuma
      // consulta sai por ela.
      obra(9, { tipo: "serie", midia_id: "m9", rating: 10 }),
    ]);

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    expect(parecidasCom).not.toHaveBeenCalled();

    const filtro = within(container.querySelector(".pv-filtro-tipos"));
    fireEvent.click(filtro.getByRole("button", { name: /Série/ }));

    await waitFor(() => expect(container.textContent).toMatch(/não houve o que perguntar/i));
  });

  // `erro` e `espera` são da SEÇÃO. Nenhum dos dois descreve um tipo
  // para o qual requisição nenhuma saiu — e os dois oferecem tentar de
  // novo, que ali não pode dar em nada.
  it("tipo sem pergunta não herda a falha de outro tipo", async () => {
    popularesPorGenero.mockRejectedValue(new Error("caiu"));
    const { container } = montar([
      obra(1, { tags: ["Sobrenatural"], rating: 10 }),
      obra(2, { tags: ["Sobrenatural"], rating: 10 }),
      obra(3, { tags: ["Sobrenatural"], rating: 10 }),
      obra(4, { tipo: "serie" }),
    ]);

    // A consulta de mangá caiu, e a seção inteira está em erro.
    await waitFor(() => expect(container.querySelector(".pv .alta-tentar")).toBeTruthy());

    const filtro = within(container.querySelector(".pv-filtro-tipos"));
    fireEvent.click(filtro.getByRole("button", { name: /Série/ }));

    await waitFor(() => expect(container.textContent).toMatch(/não houve o que perguntar/i));
    // E sem oferecer um "tentar de novo" que não tem o que tentar.
    expect(container.querySelector(".pv .alta-tentar")).toBeNull();
  });

  // Girar a rodada sobre zero combinações devolve o mesmo vazio: um
  // controle que não pode mudar o resultado é pior que controle nenhum.
  it('sem pergunta em tipo nenhum, o "Trocar" do cabeçalho some', async () => {
    const { container } = montar([
      obra(1, { tipo: "serie", tags: ["Sobrenatural"], rating: 10 }),
      obra(2, { tipo: "serie", tags: ["Sobrenatural"], rating: 10 }),
      obra(3, { tipo: "serie", tags: ["Sobrenatural"], rating: 10 }),
    ]);

    await waitFor(() => expect(container.textContent).toMatch(/não houve o que perguntar/i));
    expect(container.querySelector(".pv-trocar")).toBeNull();
  });

  // ...mas com OUTRO tipo tendo o que trocar, ele fica: o filtro é da
  // tela, e o botão é da seção.
  it("com filtro num tipo sem pergunta, o Trocar continua lá", async () => {
    popularesPorGenero.mockResolvedValue([sug(1)]);
    const { container } = montar([
      obra(1, { tags: ["Sobrenatural"], rating: 10 }),
      obra(2, { tags: ["Sobrenatural"], rating: 10 }),
      obra(3, { tags: ["Sobrenatural"], rating: 10 }),
      obra(4, { tipo: "serie" }),
    ]);

    await waitFor(() => expect(container.textContent).toContain("Alfa candidata"));
    const filtro = within(container.querySelector(".pv-filtro-tipos"));
    fireEvent.click(filtro.getByRole("button", { name: /Série/ }));

    await waitFor(() => expect(container.textContent).toMatch(/não houve o que perguntar/i));
    expect(container.querySelector(".pv-trocar")).toBeTruthy();
  });
});

// ---------- a estante a caminho NÃO é estante vazia ----------
// Em 24/09 a estante do dono (mangá, anime, filme e série) levou 68 s
// para chegar a um celular de sinal fraco. Nesse meio-tempo a seção leu
// `obras: []` como conta nova: com os gêneros escolhidos à mão, pediu só
// mangá e recomendou JoJo a quem já tinha JoJo.
describe("a estante ainda a caminho", () => {
  it("não pergunta nada ao catálogo, nem com gênero escolhido à mão", async () => {
    gravarPreferencias("u1", { generos: ["Ação"], dispensadas: [] });
    const { container } = montar([], { id: "u1" }, { carregando: true });

    await waitFor(() => expect(container.textContent).toMatch(/carregando as sugestões/i));
    // nem a lista do tipo padrão, nem o convite de conta nova (a busca
    // de catálogo, acima, tem os tipos dela: a conferência é na seção)
    const secao = container.querySelector(".pv");
    expect(secao.textContent).not.toMatch(/mangá\/manhwa/i);
    expect(secao.textContent).not.toMatch(/o que você quer ver/i);
    expect(container.querySelector(".pv-item")).toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    expect(popularesPorGenero).not.toHaveBeenCalled();
    expect(popularesPorGeneroTmdb).not.toHaveBeenCalled();
  });

  it("quando ela chega, a lista sai com os tipos dela e sem o que já está lá", async () => {
    gravarPreferencias("u1", { generos: ["Ação"], dispensadas: [] });
    // "Minha 1" volta como MANGÁ, que é como ela está na estante
    popularesPorGenero.mockImplementation(async (_g, tipo) =>
      tipo === "manga" ? [sug(1, { titulo: "Minha 1" }), sug(2)] : [sug(3)]
    );
    const { container } = montar([], { id: "u1" }, { carregando: true });
    await waitFor(() => expect(container.textContent).toMatch(/carregando as sugestões/i));
    await new Promise((r) => setTimeout(r, 30));
    expect(popularesPorGenero).not.toHaveBeenCalled();

    act(() => {
      useStore.setState({
        obras: [
          obra(1, { tipo: "manga", tags: ["Ação"] }),
          obra(2, { tipo: "anime", tags: ["Ação"] }),
        ],
        carregando: false,
      });
    });

    await waitFor(() => expect(container.textContent).toContain("Beta candidata"));
    expect(container.textContent).toMatch(/de mangá\/manhwa e anime/i);
    // "Minha 1" é a obra 1 da estante: não volta como sugestão
    const nomes = [...container.querySelectorAll(".pv-nome")].map((e) => e.textContent);
    expect(nomes).not.toContain("Minha 1");
    // toda pergunta saiu com a estante já na mão: nos dois tipos dela
    const tipos = [...new Set(popularesPorGenero.mock.calls.map((c) => c[1]))].sort();
    expect(tipos).toEqual(["anime", "manga"]);
  });
});
