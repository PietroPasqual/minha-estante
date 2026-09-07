import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, act } from "@testing-library/react";

const emAltaAgora = vi.hoisted(() => vi.fn(async () => []));
const popularesDeSempre = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/feedService", () => ({
  emAltaAgora: (...a) => emAltaAgora(...a),
  popularesDeSempre: (...a) => popularesDeSempre(...a),
}));

const buscarSugestoes = vi.hoisted(() => vi.fn(async () => []));
const esperaDoAniList = vi.hoisted(() => vi.fn(() => 0));
vi.mock("../../../services/capitulosService", () => ({
  buscarSugestoes: (...a) => buscarSugestoes(...a),
  esperaDoAniList: (...a) => esperaDoAniList(...a),
  // A seção "Para você" mora na mesma tela e chama este serviço quando a
  // estante tem gênero. Aqui ela nunca tem — mas o dublê precisa existir,
  // senão o dia em que um teste puser uma tag na estante vira um
  // `undefined is not a function` longe da causa.
  popularesPorGenero: vi.fn(async () => []),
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
import { POR_VEZ } from "../../../hooks/useBuscaCatalogo";

const sug = (n, extra = {}) => ({
  id: `s${n}`,
  titulo: `Obra ${n}`,
  total: 10 + n,
  pub: "lancamento",
  capa: null,
  ano: 2000 + n,
  sinopse: `Sinopse da obra ${n}.`,
  generos: ["Action"],
  altTitles: [],
  adulto: false,
  ids: { anilist: String(n) },
  ...extra,
});

const varios = (quantos) => Array.from({ length: quantos }, (_, i) => sug(i + 1));

const adicionarDoCatalogo = vi.fn();
const irParaObra = vi.fn();

// O hook espera 600ms parado antes de ir à rede (ver `ATRASO`). Os testes
// usam relógio falso para não somar meio segundo por caso.
const correrOAtraso = async () => {
  await act(async () => {
    vi.advanceTimersByTime(700);
  });
};

const montar = (estado = {}) => {
  useStore.setState({
    obras: [],
    adicionarDoCatalogo,
    irParaObra,
    fichaAberta: null,
    buscaCatalogo: "",
    tipoCatalogo: "manga",
    formAberto: null,
    ...estado,
  });
  return render(<EmAlta />);
};

const digitar = async (tela, texto) => {
  fireEvent.change(tela.container.querySelector(".bcat-input"), { target: { value: texto } });
  await correrOAtraso();
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
  emAltaAgora.mockResolvedValue([]);
  popularesDeSempre.mockResolvedValue([]);
  buscarSugestoes.mockReset();
  buscarSugestoes.mockResolvedValue([]);
  esperaDoAniList.mockReturnValue(0);
  adicionarDoCatalogo.mockReset();
  irParaObra.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// ---------- a pergunta que faltava na descoberta ----------
// A lupa do topo procura nas SUAS obras. Esta procura nas que você ainda
// não tem, e é a diferença que a tela precisa deixar clara.
describe("o campo", () => {
  it("aparece sempre, e diz que procura fora da estante", async () => {
    const tela = montar();
    await waitFor(() => expect(tela.container.querySelector(".bcat-input")).toBeTruthy());
    expect(tela.container.textContent).toContain("Encontrar novas obras");
    expect(tela.container.textContent).toMatch(/não na sua estante/i);
  });

  // Menos de três letras devolve o catálogo inteiro; o `MINIMO` é o mesmo
  // das sugestões do formulário, e mora num lugar só.
  it("com menos de três letras, não vai à rede", async () => {
    const tela = montar();
    await digitar(tela, "be");
    expect(buscarSugestoes).not.toHaveBeenCalled();
    expect(tela.container.textContent).toMatch(/ao menos três letras/i);
  });

  it("com três letras, procura no catálogo", async () => {
    buscarSugestoes.mockResolvedValue([sug(1)]);
    const tela = montar();
    await digitar(tela, "ber");

    expect(buscarSugestoes).toHaveBeenCalledTimes(1);
    expect(buscarSugestoes.mock.calls[0][0]).toBe("ber");
    expect(buscarSugestoes.mock.calls[0][1]).toBe("manga");
    await waitFor(() => expect(tela.container.textContent).toContain("Obra 1"));
  });

  // Uma busca por tecla afogaria a API: sete letras seriam sete
  // requisições para a mesma pergunta.
  it("digitar rápido dispara UMA consulta, a da última tecla", async () => {
    buscarSugestoes.mockResolvedValue([sug(1)]);
    const tela = montar();
    const campo = tela.container.querySelector(".bcat-input");
    for (const t of ["ber", "bers", "berse", "berserk"]) {
      fireEvent.change(campo, { target: { value: t } });
      await act(async () => {
        vi.advanceTimersByTime(100);
      });
    }
    await correrOAtraso();

    expect(buscarSugestoes).toHaveBeenCalledTimes(1);
    expect(buscarSugestoes.mock.calls[0][0]).toBe("berserk");
  });

  // ---------- o tipo é a PERGUNTA, não um filtro ----------
  // Ele decide a fonte: mangá vai ao MangaDex e ao AniList, série ao
  // TMDB, livro à Open Library. Trocar de tipo é perguntar de novo.
  it("trocar o tipo refaz a consulta na fonte daquele tipo", async () => {
    buscarSugestoes.mockResolvedValue([sug(1)]);
    const tela = montar();
    await digitar(tela, "vinland");
    expect(buscarSugestoes.mock.calls[0][1]).toBe("manga");

    fireEvent.click(tela.getByRole("button", { name: /Anime/ }));
    await correrOAtraso();

    expect(buscarSugestoes).toHaveBeenCalledTimes(2);
    expect(buscarSugestoes.mock.calls[1][1]).toBe("anime");
    expect(useStore.getState().tipoCatalogo).toBe("anime");
  });

  // A resposta de uma busca antiga pode chegar DEPOIS da nova. Sem
  // descartar, ela sobrescreveria o resultado certo.
  it("resposta atrasada da busca anterior não entra na tela", async () => {
    let soltarVelha;
    buscarSugestoes.mockImplementationOnce(
      () => new Promise((r) => (soltarVelha = () => r([sug(9, { titulo: "Resultado velho" })])))
    );
    buscarSugestoes.mockImplementationOnce(async () => [sug(1, { titulo: "Resultado novo" })]);

    const tela = montar();
    await digitar(tela, "aaa");
    await digitar(tela, "bbb");
    await waitFor(() => expect(tela.container.textContent).toContain("Resultado novo"));

    await act(async () => {
      soltarVelha();
    });
    expect(tela.container.textContent).not.toContain("Resultado velho");
    expect(tela.container.textContent).toContain("Resultado novo");
  });

  // Enquanto há pergunta, a tela é sobre a pergunta.
  it("procurando, as listas prontas saem da frente", async () => {
    emAltaAgora.mockResolvedValue([
      { midia_id: "m1", titulo: "Berserk", capa_url: null, tipo: "manga", n_pessoas: 9 },
    ]);
    buscarSugestoes.mockResolvedValue([sug(1)]);
    const tela = montar();
    await waitFor(() => expect(tela.container.textContent).toContain("Berserk"));

    await digitar(tela, "obra");
    await waitFor(() => expect(tela.container.querySelector(".em-alta")).toBeNull());

    fireEvent.click(tela.getByRole("button", { name: "Limpar" }));
    await waitFor(() => expect(tela.container.querySelector(".em-alta")).toBeTruthy());
  });
});

// ---------- cada estado com a sua resposta ----------
describe("os estados da busca", () => {
  it("sem resultado, oferece o cadastro manual com o termo preenchido", async () => {
    buscarSugestoes.mockResolvedValue([]);
    const tela = montar();
    await digitar(tela, "obra que não existe");

    await waitFor(() => expect(tela.container.textContent).toMatch(/Nada como/));
    fireEvent.click(tela.getByRole("button", { name: "Cadastrar à mão" }));

    expect(useStore.getState().formAberto).toMatchObject({
      name: "obra que não existe",
      tipo: "manga",
      status: "comecar",
    });
  });

  // O texto é o mesmo das duas listas de baixo (ver `EstadoDaSecao`): uma
  // falha por tela, uma frase por falha.
  it("falha da consulta não vira `nada encontrado`, e tem nova tentativa", async () => {
    buscarSugestoes.mockRejectedValueOnce(new Error("caiu"));
    buscarSugestoes.mockResolvedValueOnce([sug(1)]);
    const tela = montar();
    await digitar(tela, "berserk");

    await waitFor(() =>
      expect(tela.container.textContent).toMatch(/não foi possível carregar os resultados/i)
    );
    expect(tela.container.textContent).not.toMatch(/Nada como/);

    fireEvent.click(tela.getByRole("button", { name: "Tentar novamente" }));
    await correrOAtraso();
    await waitFor(() => expect(tela.container.textContent).toContain("Obra 1"));
  });

  // Um 429 chegava igualzinho a "não achei nada" — e a reação natural a
  // isso, procurar de novo, é o pior momento possível.
  it("limite do catálogo é dito como pausa, e não como vazio", async () => {
    buscarSugestoes.mockResolvedValue([]);
    esperaDoAniList.mockReturnValue(42);
    const tela = montar();
    await digitar(tela, "berserk");

    await waitFor(() => expect(tela.container.textContent).toMatch(/pediu uma pausa de 42s/));
    expect(tela.container.textContent).not.toMatch(/Nada como/);
  });

  // Uma fonte pode ter batido no limite enquanto a outra respondeu:
  // esconder resultados bons atrás do aviso seria pior que o aviso.
  it("com resultados, a pausa não esconde a lista", async () => {
    buscarSugestoes.mockResolvedValue([sug(1)]);
    esperaDoAniList.mockReturnValue(30);
    const tela = montar();
    await digitar(tela, "berserk");

    await waitFor(() => expect(tela.container.textContent).toContain("Obra 1"));
    expect(tela.container.textContent).not.toMatch(/pediu uma pausa/);
  });
});

describe("os resultados", () => {
  it("mostram o que distingue obras parecidas", async () => {
    buscarSugestoes.mockResolvedValue([
      sug(1, { titulo: "Vinland Saga", ano: 2005, total: 211, nota: 8.9, pub: "finalizada" }),
    ]);
    const tela = montar();
    await digitar(tela, "vinland");

    await waitFor(() => expect(tela.container.textContent).toContain("Vinland Saga"));
    const meta = tela.container.querySelector(".bcat-meta").textContent;
    expect(meta).toContain("211 cap.");
    expect(meta).toContain("2005");
    expect(meta).toContain("★ 8.9");
    expect(meta).toContain("finalizada");
    // Gênero em português, pela mesma tabela que o formulário usa.
    expect(tela.container.textContent).toContain("Ação");
  });

  // Os mesmos dois controles das listas: o corpo abre a ficha, o botão
  // adiciona, e um nunca é filho do outro.
  it("cada resultado tem dois controles irmãos", async () => {
    buscarSugestoes.mockResolvedValue([sug(1)]);
    const tela = montar();
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.querySelector(".bcat-item")).toBeTruthy());
    expect(tela.container.querySelectorAll(".bcat-abrir")).toHaveLength(1);
    expect(tela.container.querySelectorAll(".bcat-add")).toHaveLength(1);
    expect(tela.container.querySelectorAll(".bcat-item button button")).toHaveLength(0);
  });

  // ---------- o que já está na estante aparece como tal ----------
  // O resultado não tem vínculo, então a conferência é por nome e tipo —
  // exatamente o caso que o `vinculoCatalogo` cobre.
  // ---------- os rótulos encurtaram ----------
  // "＋ Quero começar" e "Abrir na minha estante" quebravam em duas
  // linhas dentro do botão a 390px, cinco vezes na mesma rolagem. O
  // porquê da troca (e por que ela é no rótulo, e não no CSS) está no
  // cabeçalho do BotaoQueroComecar.jsx. Os rótulos ACESSÍVEIS continuam
  // sendo a frase inteira, e é isso que os `getByRole` abaixo usam.
  it("obra que já é sua mostra `Abrir na estante`", async () => {
    const minha = { id: "o1", name: "Obra 1", tipo: "manga", midia_id: null };
    buscarSugestoes.mockResolvedValue([sug(1), sug(2)]);
    const tela = montar({ obras: [minha] });
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.textContent).toContain("Obra 2"));
    const botoes = [...tela.container.querySelectorAll(".bcat-add")];
    expect(botoes[0].textContent).toBe("Abrir na estante");
    expect(botoes[1].textContent).toBe("＋ Começar");

    fireEvent.click(botoes[0]);
    expect(irParaObra).toHaveBeenCalledWith(minha);
  });

  // ---------- adicionar é a MESMA ação de sempre ----------
  // Com a sugestão junto: é ela que o vínculo com o catálogo precisa, e é
  // na hora de escolher que a linha em `midias` nasce.
  it("adicionar usa a ação da estante, com a sugestão a tiracolo", async () => {
    buscarSugestoes.mockResolvedValue([sug(1)]);
    const tela = montar();
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.querySelector(".bcat-add")).toBeTruthy());
    fireEvent.click(tela.container.querySelector(".bcat-add"));

    expect(adicionarDoCatalogo).toHaveBeenCalledTimes(1);
    const midia = adicionarDoCatalogo.mock.calls[0][0];
    expect(midia).toMatchObject({ midia_id: null, titulo: "Obra 1", tipo: "manga" });
    expect(midia.sugestao.id).toBe("s1");
  });

  it("tocar no resultado abre a ficha, já com os dados do catálogo", async () => {
    buscarSugestoes.mockResolvedValue([sug(1, { titulo: "Berserk", sinopse: "Guts anda." })]);
    const tela = montar();
    await digitar(tela, "berserk");

    await waitFor(() => expect(tela.container.querySelector(".bcat-abrir")).toBeTruthy());
    fireEvent.click(tela.getByRole("button", { name: "Ver a ficha de Berserk" }));

    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeTruthy());
    const ficha = tela.container.querySelector(".ficha-midia");
    // Sem consultar o banco: a ficha de um resultado já vem pronta.
    expect(ficha.textContent).toContain("Guts anda.");
    expect(ficha.textContent).not.toMatch(/carregando detalhes/i);
  });

  // A busca e o tipo moram na loja, e a ficha é desenhada por cima: ir e
  // voltar não pode custar a pergunta.
  it("abrir e fechar a ficha preserva termo, tipo e resultados", async () => {
    buscarSugestoes.mockResolvedValue([sug(1, { titulo: "Berserk" })]);
    const tela = montar();
    fireEvent.click(tela.getByRole("button", { name: /Anime/ }));
    await digitar(tela, "berserk");
    await waitFor(() => expect(tela.container.querySelector(".bcat-abrir")).toBeTruthy());
    const listaAntes = tela.container.querySelector(".bcat-lista");

    fireEvent.click(tela.getByRole("button", { name: "Ver a ficha de Berserk" }));
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeTruthy());
    fireEvent.click(tela.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeNull());

    expect(tela.container.querySelector(".bcat-input").value).toBe("berserk");
    expect(useStore.getState().tipoCatalogo).toBe("anime");
    expect(tela.container.querySelector(".bcat-lista")).toBe(listaAntes);
    // E nenhuma consulta a mais por causa do passeio.
    expect(buscarSugestoes).toHaveBeenCalledTimes(1);
  });
});

// ---------- o filtro de gênero, e o alcance dele ----------
// Nenhuma das fontes aceita gênero junto com o termo, então o filtro
// peneira o que JÁ VEIO — e a tela tem de dizer isso, senão a pessoa
// conclui que não existe fantasia nenhuma com aquele nome quando o que
// não existe é nos doze primeiros resultados.
describe("filtrar por gênero", () => {
  const comGeneros = [
    sug(1, { titulo: "Um", generos: ["Action", "Fantasy"] }),
    sug(2, { titulo: "Dois", generos: ["Action"] }),
    sug(3, { titulo: "Três", generos: ["Romance"] }),
  ];

  it("os chips saem dos próprios resultados, em português e por frequência", async () => {
    buscarSugestoes.mockResolvedValue(comGeneros);
    const tela = montar();
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.querySelector(".bcat-filtros")).toBeTruthy());
    const chips = [...tela.container.querySelectorAll(".bcat-genero-filtro")].map(
      (b) => b.textContent
    );
    // "Ação" aparece em duas obras, "Fantasia" e "Romance" em uma: a
    // ordem é por uso, e os nomes vêm da mesma tabela do formulário.
    expect(chips[0]).toContain("Ação");
    expect(chips.join(" ")).toContain("Fantasia");
    expect(chips.join(" ")).toContain("Romance");
  });

  it("escolher um gênero recorta a lista e diz o alcance do recorte", async () => {
    buscarSugestoes.mockResolvedValue(comGeneros);
    const tela = montar();
    await digitar(tela, "obra");
    await waitFor(() => expect(tela.container.textContent).toContain("Três"));

    fireEvent.click(tela.getByRole("button", { name: /Romance/ }));

    expect(tela.container.textContent).toContain("Três");
    expect(tela.container.textContent).not.toContain("Dois");
    // O alcance é a metade que importa: o filtro vale para o que veio.
    expect(tela.container.textContent).toMatch(/de 3 resultados carregados/);
    expect(tela.container.textContent).toMatch(/não para o catálogo inteiro/i);
  });

  it("o mesmo chip desliga o filtro, e `Limpar filtros` também", async () => {
    buscarSugestoes.mockResolvedValue(comGeneros);
    const tela = montar();
    await digitar(tela, "obra");
    await waitFor(() => expect(tela.container.textContent).toContain("Três"));

    const chip = tela.getByRole("button", { name: /Romance/ });
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(chip);
    expect(tela.container.textContent).toContain("Dois");

    fireEvent.click(tela.getByRole("button", { name: /Romance/ }));
    fireEvent.click(tela.getByRole("button", { name: "Limpar filtros" }));
    expect(tela.container.textContent).toContain("Dois");
    expect(tela.container.textContent).not.toMatch(/resultados carregados/);
  });

  // Filtrar até não sobrar nada não é "o catálogo não tem": é este
  // recorte, nestes N carregados.
  it("recorte vazio é diferente de catálogo vazio", async () => {
    buscarSugestoes.mockResolvedValue([
      sug(1, { generos: ["Action"] }),
      sug(2, { generos: ["Romance"] }),
    ]);
    const tela = montar();
    await digitar(tela, "obra");
    await waitFor(() => expect(tela.container.textContent).toContain("Obra 1"));

    fireEvent.click(tela.getByRole("button", { name: /Romance/ }));
    fireEvent.click(tela.getByRole("button", { name: /Ação/ }));
    // Sobrou a de ação; nenhuma tem os dois, então o recorte tem uma só.
    expect(tela.container.textContent).toContain("Obra 1");
    expect(tela.container.textContent).not.toContain("Obra 2");
    // E o "não achei nada no catálogo" NÃO aparece: o catálogo achou.
    expect(tela.container.textContent).not.toMatch(/Nada como/);
  });

  // Trocar a pergunta descarta o recorte: o chip da busca anterior nem
  // existe mais na lista nova.
  it("mudar o termo limpa o filtro", async () => {
    buscarSugestoes.mockResolvedValue(comGeneros);
    const tela = montar();
    await digitar(tela, "obra");
    await waitFor(() => expect(tela.container.textContent).toContain("Três"));
    fireEvent.click(tela.getByRole("button", { name: /Romance/ }));
    expect(tela.container.textContent).not.toContain("Dois");

    await digitar(tela, "outra busca");
    await waitFor(() => expect(tela.container.textContent).toContain("Dois"));
    expect(tela.container.textContent).not.toMatch(/resultados carregados/);
  });

  // A busca do TMDB devolve gênero como número, sem os nomes: chip que
  // não filtra nada é pior que chip nenhum.
  it("sem gêneros na resposta, não existe filtro", async () => {
    buscarSugestoes.mockResolvedValue([sug(1, { generos: [] }), sug(2, { generos: [] })]);
    const tela = montar({ tipoCatalogo: "serie" });
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.textContent).toContain("Obra 1"));
    expect(tela.container.querySelector(".bcat-filtros")).toBeNull();
  });

  // Com um gênero só não há escolha: o filtro mostraria tudo ou tudo.
  it("um gênero só também não vira filtro", async () => {
    buscarSugestoes.mockResolvedValue([
      sug(1, { generos: ["Action"] }),
      sug(2, { generos: ["Action"] }),
    ]);
    const tela = montar();
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.textContent).toContain("Obra 1"));
    expect(tela.container.querySelector(".bcat-filtros")).toBeNull();
  });
});

// ---------- mais resultados, sem inventar paginação ----------
// As fontes suportam pedir MAIS itens da mesma consulta; não suportam uma
// "página 2" coerente depois da fusão de dois catálogos.
describe("ver mais resultados", () => {
  it("pede mais itens da mesma consulta, e diz o alcance do que mostra", async () => {
    buscarSugestoes.mockResolvedValue(varios(POR_VEZ));
    const tela = montar();
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.textContent).toMatch(/Mostrando os 12 primeiros/));
    expect(buscarSugestoes.mock.calls[0][2]).toBe(POR_VEZ);

    fireEvent.click(tela.getByRole("button", { name: "Ver mais resultados" }));
    await correrOAtraso();

    expect(buscarSugestoes).toHaveBeenCalledTimes(2);
    expect(buscarSugestoes.mock.calls[1][2]).toBe(POR_VEZ * 2);
  });

  // Lista menor que o pedido é o catálogo dizendo que acabou.
  it("resposta curta não oferece `ver mais`", async () => {
    buscarSugestoes.mockResolvedValue(varios(3));
    const tela = montar();
    await digitar(tela, "obra");

    await waitFor(() => expect(tela.container.textContent).toContain("Obra 3"));
    expect(tela.queryByRole("button", { name: "Ver mais resultados" })).toBeNull();
  });

  // Trocar a pergunta recomeça do primeiro punhado: manter 24 pedidos da
  // busca anterior faria a consulta nova demorar sem ninguém ter pedido.
  it("mudar o termo volta ao tamanho inicial", async () => {
    buscarSugestoes.mockResolvedValue(varios(POR_VEZ));
    const tela = montar();
    await digitar(tela, "obra");
    fireEvent.click(tela.getByRole("button", { name: "Ver mais resultados" }));
    await correrOAtraso();

    await digitar(tela, "outra coisa");
    expect(buscarSugestoes.mock.calls.at(-1)[2]).toBe(POR_VEZ);
  });
});
