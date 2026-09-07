import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, act } from "@testing-library/react";

const emAltaAgora = vi.hoisted(() => vi.fn(async () => []));
const popularesDeSempre = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/feedService", () => ({
  emAltaAgora: (...a) => emAltaAgora(...a),
  popularesDeSempre: (...a) => popularesDeSempre(...a),
}));

const buscarMidia = vi.hoisted(() => vi.fn(async () => null));
const vincular = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../../../services/midiasService", () => ({
  buscarMidia: (...a) => buscarMidia(...a),
  vincular: (...a) => vincular(...a),
}));

const notasDaComunidade = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("../../../services/notasService", () => ({
  notasDaComunidade: (...a) => notasDaComunidade(...a),
}));

// No PC o modal não tem alça de arrastar, e o teste não depende disso —
// mas o `ehCelular` lê `matchMedia`, que o jsdom não tem por padrão.
vi.mock("../../../lib/media", () => ({
  ehCelular: () => false,
  prefereMenosMovimento: () => true,
  prefereTemaEscuro: () => false,
  focoAutomatico: () => false,
}));

import { useStore } from "../../../store/useStore";
import EmAlta from "../EmAlta";

const LISTA = [
  { midia_id: "m1", titulo: "Berserk", capa_url: null, tipo: "manga", n_pessoas: 12 },
  { midia_id: "m2", titulo: "Vinland Saga", capa_url: null, tipo: "anime", n_pessoas: 7 },
];

const DETALHES = {
  id: "m1",
  tipo: "manga",
  titulo: "Berserk",
  titulo_alt: ["ベルセルク", "Berserk"],
  sinopse: "Guts é um espadachim que viaja pelo mundo.\n\nE isso muda tudo.",
  capa_url: "https://exemplo/berserk.jpg",
  generos: ["Action", "Fantasy"],
  ano: 1989,
  adulto: false,
  total: 370,
  pub: "pausada",
};

const adicionarDoCatalogo = vi.fn();
const irParaObra = vi.fn();

const montar = async (obras = []) => {
  emAltaAgora.mockResolvedValue(LISTA);
  useStore.setState({ obras, adicionarDoCatalogo, irParaObra, fichaAberta: null });
  const tela = render(<EmAlta />);
  await waitFor(() => expect(tela.container.textContent).toContain("Berserk"));
  return tela;
};

const abrir = async (tela, nome = "Ver a ficha de Berserk") => {
  fireEvent.click(tela.getByRole("button", { name: nome }));
  await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeTruthy());
  return tela.container.querySelector(".ficha-midia");
};

beforeEach(() => {
  vi.clearAllMocks();
  emAltaAgora.mockResolvedValue([]);
  popularesDeSempre.mockResolvedValue([]);
  buscarMidia.mockReset();
  buscarMidia.mockResolvedValue(null);
  notasDaComunidade.mockReset();
  notasDaComunidade.mockResolvedValue({});
  adicionarDoCatalogo.mockReset();
  irParaObra.mockReset();
  useStore.setState({ obras: [], fichaAberta: null, notasComunidade: {} });
});
afterEach(cleanup);

// ---------- a ficha existe para responder "o que é isso?" ----------
// A lista mostra capa, nome e um número. Quem não conhece o título vê um
// retângulo — e adicionar às cegas é o que a ficha vem evitar.
describe("abrir e fechar", () => {
  it("o corpo do item abre a ficha; o botão de adicionar NÃO", async () => {
    const tela = await montar();

    fireEvent.click(tela.getByRole("button", { name: "Adicionar Berserk em Começar" }));
    expect(tela.container.querySelector(".ficha-midia")).toBeNull();
    expect(adicionarDoCatalogo).toHaveBeenCalledTimes(1);

    await abrir(tela);
    // E abrir a ficha não adicionou nada de brinde.
    expect(adicionarDoCatalogo).toHaveBeenCalledTimes(1);
  });

  it("a tira das populares abre a mesma ficha", async () => {
    popularesDeSempre.mockResolvedValue([
      { midia_id: "p1", titulo: "One Piece", capa_url: null, tipo: "manga", n_pessoas: 34 },
    ]);
    const tela = await montar();
    await waitFor(() => expect(tela.container.textContent).toContain("One Piece"));

    await abrir(tela, "Ver a ficha de One Piece");
    expect(tela.container.querySelector(".ficha-midia h2").textContent).toBe("One Piece");
  });

  // Consulta, e só: quem escreve em `midias` é a `vincular_midia`, quando
  // alguém ESCOLHE uma sugestão no formulário. Olhar não é escolher.
  it("abrir uma ficha não cadastra nada no catálogo compartilhado", async () => {
    const tela = await montar();
    await abrir(tela);
    expect(vincular).not.toHaveBeenCalled();
  });

  it("fecha pelo botão Fechar", async () => {
    const tela = await montar();
    await abrir(tela);

    fireEvent.click(tela.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeNull());
  });

  it("fecha no Escape", async () => {
    const tela = await montar();
    await abrir(tela);

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeNull());
  });

  // ---------- a lista continua onde estava ----------
  // A ficha é desenhada POR CIMA: a lista não é desmontada nem
  // recarregada, então a posição da rolagem e as consultas já feitas
  // sobrevivem ao ir e voltar.
  it("ao fechar, a lista é a MESMA — não remontou", async () => {
    const tela = await montar();
    const listaAntes = tela.container.querySelector(".em-alta");

    await abrir(tela);
    expect(tela.container.querySelector(".em-alta")).toBe(listaAntes);

    fireEvent.click(tela.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeNull());
    expect(tela.container.querySelector(".em-alta")).toBe(listaAntes);
    expect(emAltaAgora).toHaveBeenCalledTimes(1);
  });

  // O `useFocoPreso` guarda quem estava focado na abertura e devolve o
  // foco no fim. Sem isso, quem navega por teclado volta para o começo
  // da página a cada ficha fechada.
  it("o foco volta para o controle que abriu", async () => {
    const tela = await montar();
    const origem = tela.getByRole("button", { name: "Ver a ficha de Berserk" });
    origem.focus();
    fireEvent.click(origem);
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeTruthy());

    fireEvent.click(tela.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeNull());
    // A devolução é adiada um quadro de propósito (ver `useFocoPreso`).
    await waitFor(() => expect(document.activeElement).toBe(origem));
  });

  it("o controle que abre é um botão de verdade, com nome próprio", async () => {
    const tela = await montar();
    const abre = tela.getByRole("button", { name: "Ver a ficha de Berserk" });
    expect(abre.tagName).toBe("BUTTON");
    // Enter e espaço saem de graça daí; o rótulo diferencia os dez
    // controles iguais da tela.
    expect(tela.getByRole("button", { name: "Ver a ficha de Vinland Saga" })).toBeTruthy();
  });
});

describe("o que a ficha mostra", () => {
  // Ela abre CHEIA: o item da lista já tem título, capa e tipo, e isso é
  // desenhado antes de a consulta responder.
  it("mostra título e tipo antes de a consulta voltar", async () => {
    let soltar;
    buscarMidia.mockImplementation(() => new Promise((r) => (soltar = () => r(DETALHES))));
    const tela = await montar();
    const ficha = await abrir(tela);

    expect(ficha.querySelector("h2").textContent).toBe("Berserk");
    expect(ficha.textContent).toContain("Mangá/Manhwa");
    expect(ficha.textContent).toMatch(/carregando detalhes/i);
    soltar();
    await waitFor(() => expect(ficha.textContent).not.toMatch(/carregando detalhes/i));
  });

  it("com os detalhes, mostra ano, situação, total, gêneros e sinopse", async () => {
    buscarMidia.mockResolvedValue(DETALHES);
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("1989"));
    expect(ficha.textContent).toContain("Em hiato");
    expect(ficha.textContent).toContain("370 cap.");
    // Os gêneros vêm em inglês do catálogo e são escritos em português,
    // pela mesma tabela que o formulário usa.
    expect(ficha.textContent).toContain("Ação");
    expect(ficha.textContent).toContain("Fantasia");
    expect(ficha.textContent).toContain("Guts é um espadachim");
    // O outro nome da obra, para quem a conhece pelo título original.
    expect(ficha.textContent).toContain("ベルセルク");
  });

  // ---------- só o que foi confirmado ----------
  // Na `midias` a situação é nullable: nulo quer dizer que ninguém
  // confirmou. Escrever "Em lançamento" por cima disso seria inventar.
  it("sem situação confirmada, não escreve nenhuma", async () => {
    buscarMidia.mockResolvedValue({ ...DETALHES, pub: null, ano: null, total: null });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("Guts é um espadachim"));
    expect(ficha.textContent).not.toMatch(/em lançamento|finalizada|em hiato/i);
    expect(ficha.textContent).not.toMatch(/cap\./);
  });

  it("o título alternativo igual ao título não vira repetição", async () => {
    buscarMidia.mockResolvedValue({ ...DETALHES, titulo_alt: ["berserk", "BERSERK"] });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("1989"));
    expect(ficha.querySelector(".ficha-alt")).toBeNull();
  });

  // ---------- "Ler mais" ----------
  it("a sinopse longa abre e fecha pelo `Ler mais`", async () => {
    const longa = `${"Uma frase comprida sobre a obra. ".repeat(30)}FIM DA SINOPSE`;
    buscarMidia.mockResolvedValue({ ...DETALHES, sinopse: longa });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.querySelector(".ficha-sinopse")).toBeTruthy());
    expect(ficha.textContent).not.toContain("FIM DA SINOPSE");

    fireEvent.click(tela.getByRole("button", { name: "Ler mais" }));
    expect(ficha.textContent).toContain("FIM DA SINOPSE");

    fireEvent.click(tela.getByRole("button", { name: "Ler menos" }));
    expect(ficha.textContent).not.toContain("FIM DA SINOPSE");
  });

  it("sinopse curta não oferece `Ler mais`", async () => {
    buscarMidia.mockResolvedValue({ ...DETALHES, sinopse: "Uma linha só." });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("Uma linha só."));
    expect(tela.queryByRole("button", { name: "Ler mais" })).toBeNull();
  });

  // ---------- a sinopse é texto, sempre ----------
  // Quem escreve na `midias` é o navegador de quem vinculou (ver o
  // cabeçalho do midias.sql), então a limpeza acontece também na LEITURA.
  it("limpa marcação e spoiler da sinopse antes de desenhar", async () => {
    buscarMidia.mockResolvedValue({
      ...DETALHES,
      sinopse: "Come&#039;ça <b>aqui</b>.<br>~!o vilão morre!~ Fim.",
    });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("Come'ça"));
    expect(ficha.textContent).not.toContain("<b>");
    expect(ficha.textContent).not.toContain("o vilão morre");
    expect(ficha.innerHTML).not.toContain("<b>aqui</b>");
  });

  // As listas já excluem adulto no BANCO. A guarda existe porque a ficha
  // é reutilizável, e a regra não pode depender de quem a abriu.
  it("obra marcada como adulta não é descrita", async () => {
    buscarMidia.mockResolvedValue({ ...DETALHES, adulto: true });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toMatch(/não descreve esse conteúdo/i));
    expect(ficha.textContent).not.toContain("Guts é um espadachim");
    expect(ficha.querySelector(".ficha-genero")).toBeNull();
  });
});

// ---------- as três respostas possíveis, e cada uma é diferente ----------
describe("dados que faltam e consulta que falha", () => {
  it("sem linha no catálogo, a ficha continua utilizável", async () => {
    buscarMidia.mockResolvedValue(null);
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toMatch(/ainda não tem descrição/i));
    // O que a lista sabia continua na tela, e a ação também. Buscado
    // DENTRO da ficha: o mesmo rótulo existe na linha atrás dela.
    expect(ficha.querySelector("h2").textContent).toBe("Berserk");
    expect(ficha.querySelector(".ficha-add").textContent).toBe("＋ Quero começar");
  });

  it("consulta que falha diz que falhou, e oferece tentar de novo", async () => {
    buscarMidia.mockRejectedValueOnce(new Error("sem rede"));
    buscarMidia.mockResolvedValueOnce(DETALHES);
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toMatch(/não foi possível carregar/i));
    // "Não deu para buscar" e "não existe descrição" são coisas
    // diferentes: só a primeira tem o que tentar de novo.
    expect(ficha.textContent).not.toMatch(/ainda não tem descrição/i);

    fireEvent.click(tela.getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(ficha.textContent).toContain("Guts é um espadachim"));
    expect(buscarMidia).toHaveBeenCalledTimes(2);
  });

  it("uma ficha sem capa e sem detalhes ainda mostra nome e ação", async () => {
    buscarMidia.mockResolvedValue({ ...DETALHES, capa_url: null, sinopse: null, generos: [] });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("1989"));
    expect(ficha.querySelector("h2").textContent).toBe("Berserk");
    expect(ficha.querySelector(".ficha-genero")).toBeNull();
  });
});

// ---------- as notas dizem de onde vêm ----------
describe("avaliações", () => {
  it("a média da comunidade vem com fonte, escala e quanta gente", async () => {
    notasDaComunidade.mockResolvedValue({ m1: { media: 9.2, n: 14 } });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("9.2"));
    expect(ficha.textContent).toContain("de 10");
    expect(ficha.textContent).toContain("14 usuários do Estanty");
  });

  it("a SUA nota aparece separada, e identificada", async () => {
    const minha = { id: "o1", name: "Berserk", tipo: "manga", midia_id: "m1", rating: 8 };
    notasDaComunidade.mockResolvedValue({ m1: { media: 9.2, n: 14 } });
    const tela = await montar([minha]);
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("Sua nota"));
    expect(ficha.textContent).toContain("Sua nota: ★ 8 de 10");
    expect(ficha.textContent).toContain("14 usuários do Estanty");
  });

  // A média já vem carregada com a estante para as obras que são suas —
  // pedir de novo seria uma consulta a troco de nada.
  it("reaproveita a nota que a estante já tinha", async () => {
    useStore.setState({ notasComunidade: { m1: { media: 7.4, n: 5 } } });
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("7.4"));
    expect(notasDaComunidade).not.toHaveBeenCalled();
  });

  // ---------- a nota externa só existe na ficha de um RESULTADO ----------
  // Ela chega junto com a busca (o `averageScore` do AniList) e não é
  // gravada: a `midias` não tem coluna para ela. Por isso a ficha de uma
  // obra das listas não a mostra, e a de um resultado mostra — sempre com
  // a fonte escrita ao lado, para não virar mais uma estrela sem dono.
  it("resultado de busca mostra a nota externa, com fonte e escala", async () => {
    const tela = await montar();
    act(() =>
      useStore.getState().abrirFicha({
        midia_id: null,
        titulo: "Chainsaw Man",
        tipo: "manga",
        detalhes: {
          tipo: "manga",
          titulo: "Chainsaw Man",
          titulo_alt: [],
          sinopse: "Denji quer uma vida simples.",
          generos: ["Action"],
          ano: 2018,
          adulto: false,
          total: 97,
          pub: "finalizada",
          nota_externa: { valor: 8.4, fonte: "AniList" },
        },
      })
    );
    await waitFor(() => expect(tela.container.querySelector(".ficha-midia")).toBeTruthy());
    const ficha = tela.container.querySelector(".ficha-midia");

    expect(ficha.textContent).toContain("Nota 8.4 de 10 no AniList");
    // E sem consultar o banco: os dados já vieram com o resultado.
    expect(buscarMidia).not.toHaveBeenCalled();
    expect(ficha.textContent).toContain("Denji quer uma vida simples.");
    expect(ficha.textContent).not.toMatch(/carregando detalhes/i);
  });

  it("sem nota nenhuma, não escreve nada sobre nota", async () => {
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("Berserk"));
    expect(ficha.querySelector(".ficha-notas")).toBeNull();
  });

  // Média é enfeite informativo: falhar não pode escrever nada na tela.
  it("falha na média não aparece e não derruba a ficha", async () => {
    notasDaComunidade.mockRejectedValue(new Error("caiu"));
    const tela = await montar();
    const ficha = await abrir(tela);

    await waitFor(() => expect(ficha.textContent).toContain("Berserk"));
    expect(ficha.querySelector(".ficha-notas")).toBeNull();
  });
});

// ---------- a ação da ficha é a MESMA da lista ----------
describe("adicionar pela ficha", () => {
  it("chama a mesma ação, com a mídia da ficha", async () => {
    const tela = await montar();
    await abrir(tela);

    // Dois botões com este nome enquanto a ficha está aberta (o da linha
    // e o da ficha): o da ficha é o que está dentro dela.
    const naFicha = tela.container.querySelector(".ficha-add");
    expect(naFicha.getAttribute("aria-label")).toBe("Adicionar Berserk em Começar");
    fireEvent.click(naFicha);
    expect(adicionarDoCatalogo).toHaveBeenCalledWith(LISTA[0]);
  });

  it("obra que já está na estante abre a obra, e não adiciona", async () => {
    const minha = { id: "o1", name: "Berserk", tipo: "manga", midia_id: "m1" };
    const tela = await montar([minha]);
    await abrir(tela);

    const naFicha = tela.container.querySelector(".ficha-add");
    expect(naFicha.textContent).toBe("Abrir na minha estante");
    fireEvent.click(naFicha);
    expect(irParaObra).toHaveBeenCalledWith(minha);
    expect(adicionarDoCatalogo).not.toHaveBeenCalled();
  });
});
