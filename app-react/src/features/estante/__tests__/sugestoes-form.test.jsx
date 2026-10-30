import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";
import { inteiro } from "./obraFormInteiro";

const buscarSugestoes = vi.fn(async () => []);
const esperaDoAniList = vi.fn(() => 0);
const vincular = vi.fn(async () => null);
const buscarCapitulos = vi.fn(async () => null);
vi.mock("../../../services/midiasService", () => ({ vincular: (...a) => vincular(...a) }));
const registrarEscolha = vi.fn();
vi.mock("../../../services/buscaCompartilhadaService", () => ({
  registrarEscolha: (...a) => registrarEscolha(...a),
}));
const salvarObra = vi.fn(async () => {});
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: (...a) => buscarCapitulos(...a),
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
  useStore.setState({ formAberto: {}, user: { id: "u1" }, salvarObra });
  inteiro(render(<ObraForm />));
  if (tipo !== "manga") fireEvent.click(document.querySelector(`.chip-tipo[data-tipo="${tipo}"]`));
  fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), { target: { value: nome } });
};

// 600ms de espera antes de ir à rede: o padrão de 1s do waitFor fica
// apertado demais para caber a busca depois disso.
const ate = (fn) => waitFor(fn, { timeout: 3000 });

const sugestao = (extra = {}) => ({
  id: "1",
  titulo: "Chainsaw Man",
  total: 97,
  pub: "finalizada",
  capa: null,
  ano: 2018,
  sinopse: "Denji é um jovem endividado que vive com Pochita, um demônio-motosserra.",
  generos: ["Action", "Horror", "Comedy", "Drama"],
  altTitles: ["チェンソーマン"],
  adulto: false,
  ids: { anilist: "105778" },
  ...extra,
});

beforeEach(() => {
  cleanup();
  localStorage.clear();
  // `mockReset` e não `mockClear` nos dois que recebem `...Once` neste
  // arquivo: `mockClear` zera as chamadas e DEIXA a fila de respostas
  // enfileiradas. Um teste que enfileira e não consome entrega a resposta
  // ao teste seguinte — aconteceu no useSugestoes.test.jsx, e lá um teste
  // passou por acidente com a resposta do vizinho.
  buscarSugestoes.mockReset();
  buscarSugestoes.mockResolvedValue([]);
  esperaDoAniList.mockReturnValue(0);
  vincular.mockReset();
  vincular.mockResolvedValue(null);
  buscarCapitulos.mockClear();
  buscarCapitulos.mockResolvedValue(null);
  registrarEscolha.mockClear();
  salvarObra.mockClear();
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

  // ---------- filme e série chegavam sem gênero nenhum ----------
  // O dono relatou isso, e o caminho é OUTRO: não passa pelo importador,
  // passa pelo catálogo. A lista de sugestões do TMDB manda `generos: []`
  // de propósito — a busca dele só devolve `genre_ids` numérico. Os
  // gêneros por extenso existem no DETALHE, que é a busca disparada ao
  // escolher a obra, e a `buscar-tmdb` já os entrega por nome e em
  // português. Quem lia essa resposta aproveitava total, situação e
  // temporadas, e passava direto pelo `generos`.
  it("o gênero que só vem no detalhe também é oferecido", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ titulo: "Arcane", total: 0, generos: [] })]);
    buscarCapitulos.mockResolvedValue({
      titulo: "Arcane",
      total: 18,
      pub: "finalizada",
      estadoTxt: "finalizada",
      generos: ["Animação", "Ação"],
      temporadas: [],
    });
    abrir("serie", "Arcane");

    await ate(() => expect(screen.getByText("Arcane")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    await ate(() => expect(document.querySelector(".tags-sugeridas")).toBeTruthy());
    expect(screen.getByRole("button", { name: "+ Animação" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "+ Ação" })).toBeTruthy();
  });

  // Filme cai no ramo "a fonte não sabe o total": o total dele são
  // MINUTOS, e o TMDB nem sempre traz a duração. O gênero vem assim
  // mesmo, e antes era largado junto com o resto da resposta.
  it("filme sem duração conhecida ainda oferece o gênero", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ titulo: "Duna", total: 0, generos: [] })]);
    buscarCapitulos.mockResolvedValue({
      titulo: "Duna",
      total: 0,
      pub: "finalizada",
      generos: ["Ficção científica"],
      temporadas: [],
    });
    abrir("filme", "Duna");

    await ate(() => expect(screen.getByText("Duna")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    await ate(() =>
      expect(screen.getByRole("button", { name: "+ Ficção científica" })).toBeTruthy()
    );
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

// ---------- a busca que não respondeu é dita ----------
// Desde 25/09 a falha do TMDB não cai para o catálogo de anime (era de
// onde vinha o "Mr. Robot" de 2025): a busca LANÇA. Sem aviso, série e
// filme ficariam mudos, e "não achei" seria mentira sobre a obra.
describe("a busca que não respondeu é explicada", () => {
  it("diz que não deu para buscar, e não que a obra não existe", async () => {
    buscarSugestoes.mockRejectedValue(new Error("tmdb indisponível (401)"));
    abrir("serie", "Mr. Robot");

    await ate(() => expect(screen.getByText(/Não foi possível buscar agora/)).toBeTruthy());
    expect(screen.queryByText(/Não achei/)).toBeNull();
    expect(screen.getByText(/preencha à mão/)).toBeTruthy();
  });

  it("digitar de novo tira o aviso enquanto a busca nova anda", async () => {
    buscarSugestoes.mockRejectedValueOnce(new Error("tmdb indisponível (401)"));
    abrir("serie", "Mr. Robot");
    await ate(() => expect(screen.getByText(/Não foi possível buscar agora/)).toBeTruthy());

    buscarSugestoes.mockResolvedValue([sugestao({ titulo: "Mr. Robot", ano: 2015 })]);
    fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), {
      target: { value: "Mr. Robot " },
    });
    expect(screen.queryByText(/Não foi possível buscar agora/)).toBeNull();
    await ate(() => expect(screen.getByText("Mr. Robot")).toBeTruthy());
  });

  it("resposta vazia continua sendo «não achei», e não falha", async () => {
    abrir("serie", "Obra Que Não Existe");
    await ate(() => expect(screen.getByText(/Não achei/)).toBeTruthy());
    expect(screen.queryByText(/Não foi possível buscar agora/)).toBeNull();
  });
});

// A obra é vinculada ao catálogo canônico ao escolher uma sugestão. O
// vínculo é enfeite: nada na tela depende dele, e nada pode quebrar por
// causa dele.
describe("vínculo com o catálogo", () => {
  const escolher = async (s = sugestao()) => {
    buscarSugestoes.mockResolvedValue([s]);
    abrir();
    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));
  };

  const salvar = async () => {
    fireEvent.click(screen.getByRole("button", { name: /Adicionar/i }));
    await ate(() => expect(salvarObra).toHaveBeenCalled());
    return salvarObra.mock.calls[0][0];
  };

  it("manda o midia_id quando o catálogo respondeu", async () => {
    vincular.mockResolvedValue("uuid-do-catalogo");
    await escolher();
    await ate(() => expect(vincular).toHaveBeenCalled());
    expect((await salvar()).midia_id).toBe("uuid-do-catalogo");
  });

  // Esta é a que importa de verdade: se o supabase/midias.sql ainda não
  // foi rodado, a coluna `obras.midia_id` NÃO existe, e mandar o campo
  // (mesmo nulo) faria o PostgREST recusar o salvamento inteiro.
  it("sem vínculo, o campo nem aparece no que é salvo", async () => {
    vincular.mockResolvedValue(null);
    await escolher();
    const salvo = await salvar();
    expect("midia_id" in salvo).toBe(false);
  });

  it("obra digitada à mão, sem escolher sugestão, também não manda o campo", async () => {
    abrir();
    expect("midia_id" in (await salvar())).toBe(false);
    expect(vincular).not.toHaveBeenCalled();
  });

  it("catálogo demorando não impede de salvar", async () => {
    vincular.mockReturnValue(new Promise(() => {})); // nunca responde
    await escolher();
    const salvo = await salvar();
    expect(salvo.name).toBe("Chainsaw Man");
    expect("midia_id" in salvo).toBe(false);
  });

  it("o tipo escolhido vai junto para o catálogo", async () => {
    vincular.mockResolvedValue("uuid-1");
    buscarSugestoes.mockResolvedValue([sugestao({ titulo: "Frieren" })]);
    abrir("anime", "Frieren");
    await ate(() => expect(screen.getByText("Frieren")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    await ate(() => expect(vincular).toHaveBeenCalled());
    expect(vincular.mock.calls[0][1]).toBe("anime");
  });
});

// Escolher uma sugestão é o momento de maior sinal que existe: não é
// "estas cinco apareceram", é "esta é a que a pessoa queria". É isso que
// faz a próxima pessoa que procurar o mesmo nome não ir à API.
describe("a escolha alimenta o cache compartilhado", () => {
  const escolher = async (s = sugestao(), nome = "Chainsaw Man") => {
    buscarSugestoes.mockResolvedValue([s]);
    abrir("manga", nome);
    await ate(() => expect(screen.getByText(s.titulo)).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));
  };

  it("manda o termo, o tipo e o que se sabe da obra", async () => {
    vincular.mockResolvedValue("uuid-do-catalogo");
    await escolher();

    await ate(() => expect(registrarEscolha).toHaveBeenCalled());
    expect(registrarEscolha.mock.calls[0][0]).toEqual({
      midiaId: "uuid-do-catalogo",
      termo: "chainsaw man",
      tipo: "manga",
      total: 97,
      pub: "finalizada",
    });
  });

  // O termo é o MESMO que o `lerDoCatalogo` vai perguntar depois. Se os
  // dois lados normalizassem diferente, ninguém acharia o que foi
  // gravado — e nada avisaria, porque cache que erra só parece lento.
  it("o termo vai normalizado, como a leitura vai perguntar", async () => {
    vincular.mockResolvedValue("uuid-1");
    await escolher(sugestao(), "  Chainsaw   Man!  ");

    await ate(() => expect(registrarEscolha).toHaveBeenCalled());
    expect(registrarEscolha.mock.calls[0][0].termo).toBe("chainsaw man");
  });

  // Sem linha no catálogo não há a que apontar o termo. Gravar assim
  // mesmo seria gravar uma busca que leva a lugar nenhum.
  it("sem vínculo, não registra nada", async () => {
    vincular.mockResolvedValue(null);
    await escolher();

    await ate(() => expect(vincular).toHaveBeenCalled());
    expect(registrarEscolha).not.toHaveBeenCalled();
  });

  // De propósito FORA do controle de vez que protege o `midia_id`:
  // aquele decide o que o formulário mostra agora, e este registra um
  // fato que aconteceu. A pessoa procurou "Chainsaw Man" e escolheu
  // aquela obra — trocar de ideia depois não desfaz isso.
  it("a escolha antiga é registrada mesmo com outra por cima", async () => {
    const a = sugestao({ id: "a", titulo: "Chainsaw Man", ids: { anilist: "1" } });
    const b = sugestao({ id: "b", titulo: "Berserk", ids: { anilist: "2" } });
    buscarSugestoes.mockResolvedValue([a]);
    abrir();
    await ate(() => expect(screen.getByText("Chainsaw Man")).toBeTruthy());

    let responderPrimeira;
    vincular.mockReturnValueOnce(
      new Promise((r) => {
        responderPrimeira = r;
      })
    );
    fireEvent.click(document.querySelector(".sug-item"));
    await ate(() => expect(vincular).toHaveBeenCalledTimes(1));

    buscarSugestoes.mockResolvedValue([b]);
    fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), {
      target: { value: "Berserk" },
    });
    await ate(() => expect(screen.getByText("Berserk")).toBeTruthy());

    vincular.mockResolvedValueOnce("uuid-do-berserk");
    fireEvent.click(document.querySelector(".sug-item"));
    await ate(() => expect(registrarEscolha).toHaveBeenCalledTimes(1));

    responderPrimeira("uuid-do-chainsaw");
    await ate(() => expect(registrarEscolha).toHaveBeenCalledTimes(2));
    expect(registrarEscolha.mock.calls.map((c) => c[0].midiaId).sort()).toEqual([
      "uuid-do-berserk",
      "uuid-do-chainsaw",
    ]);
  });
});

// Trocar de ideia no meio do caminho. Sem cuidado, a obra sai gravada
// com o vínculo da sugestão ERRADA — que é pior do que sair sem vínculo
// nenhum, porque ninguém percebe.
describe("trocar de sugestão não deixa o vínculo antigo", () => {
  const listar = async (...s) => {
    buscarSugestoes.mockResolvedValue(s);
    abrir();
    await ate(() => expect(document.querySelectorAll(".sug-item").length).toBe(s.length));
  };

  const salvar = async () => {
    fireEvent.click(screen.getByRole("button", { name: /Adicionar/i }));
    await ate(() => expect(salvarObra).toHaveBeenCalled());
    return salvarObra.mock.calls[0][0];
  };

  it("segunda escolha sem vínculo NÃO herda o da primeira", async () => {
    const a = sugestao({ id: "a", titulo: "Chainsaw Man", ids: { anilist: "1" } });
    const b = sugestao({ id: "b", titulo: "Berserk", ids: {} });
    await listar(a, b);

    vincular.mockResolvedValueOnce("uuid-do-chainsaw");
    fireEvent.click(document.querySelectorAll(".sug-item")[0]);
    await ate(() => expect(vincular).toHaveBeenCalledTimes(1));

    buscarSugestoes.mockResolvedValue([b]);
    fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), {
      target: { value: "Berserk" },
    });
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());

    vincular.mockResolvedValueOnce(null);
    fireEvent.click(document.querySelector(".sug-item"));
    await ate(() => expect(vincular).toHaveBeenCalledTimes(2));

    const salvo = await salvar();
    expect(salvo.name).toBe("Berserk");
    expect("midia_id" in salvo).toBe(false);
  });

  // A resposta da primeira escolha chegando DEPOIS da segunda. Sem o
  // controle de vez, ela sobrescreveria o vínculo certo.
  it("resposta atrasada da escolha antiga é ignorada", async () => {
    const a = sugestao({ id: "a", titulo: "Chainsaw Man", ids: { anilist: "1" } });
    const b = sugestao({ id: "b", titulo: "Berserk", ids: { anilist: "2" } });
    await listar(a, b);

    let responderPrimeira;
    vincular.mockReturnValueOnce(
      new Promise((r) => {
        responderPrimeira = r;
      })
    );
    fireEvent.click(document.querySelectorAll(".sug-item")[0]);
    await ate(() => expect(vincular).toHaveBeenCalledTimes(1));

    buscarSugestoes.mockResolvedValue([b]);
    fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), {
      target: { value: "Berserk" },
    });
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());

    vincular.mockResolvedValueOnce("uuid-do-berserk");
    fireEvent.click(document.querySelector(".sug-item"));
    await ate(() => expect(vincular).toHaveBeenCalledTimes(2));

    // só agora a primeira responde, atrasada
    responderPrimeira("uuid-do-chainsaw");
    await new Promise((r) => setTimeout(r, 0));

    expect((await salvar()).midia_id).toBe("uuid-do-berserk");
  });
});

// O MangaDex deixa `lastChapter` nulo enquanto a obra está saindo, então
// "Lookism" — no capítulo 618 — aparecia na lista como "sem contagem".
// A lista não pode consertar isso (seriam 5 requisições por pausa de
// digitação), mas o toque pode: uma só.
describe("sugestão sem contagem completa no toque", () => {
  const escolher = async (s) => {
    buscarSugestoes.mockResolvedValue([s]);
    abrir();
    await ate(() => expect(screen.getByText(s.titulo)).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));
  };

  it("busca a contagem e preenche", async () => {
    buscarCapitulos.mockResolvedValue({
      titulo: "Lookism",
      total: 618,
      aprox: true,
      pub: "lancamento",
      estadoTxt: "em lançamento",
    });
    await escolher(sugestao({ titulo: "Lookism", total: 0 }));

    await ate(() => expect(buscarCapitulos).toHaveBeenCalledWith("Lookism", "manga"));
    await ate(() => expect(screen.getByDisplayValue("618")).toBeTruthy());
  });

  it("sugestão que JÁ tem contagem não gasta requisição nenhuma", async () => {
    await escolher(sugestao({ titulo: "Chainsaw Man", total: 97 }));
    expect(buscarCapitulos).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("97")).toBeTruthy();
  });

  it("fonte sem o número explica, em vez de deixar a pessoa esperando", async () => {
    buscarCapitulos.mockResolvedValue(null);
    await escolher(sugestao({ titulo: "Obra Obscura", total: 0 }));
    await ate(() => expect(screen.getByText(/preencha à mão/)).toBeTruthy());
  });

  it("busca que estoura não derruba o formulário", async () => {
    buscarCapitulos.mockRejectedValue(new Error("sem rede"));
    await escolher(sugestao({ titulo: "Obra Obscura", total: 0 }));
    await ate(() => expect(screen.getByText(/A contagem não veio/)).toBeTruthy());
  });
});

// ---------- "não achei" e "ainda não procurei" eram iguais na tela ----------
// A lista de sugestões simplesmente não aparecia, e nada distinguia os
// dois casos. O botão de buscar capa, logo abaixo, sempre disse o que
// aconteceu — era a lista que ficava muda.
describe("o catálogo respondeu e não tinha nada", () => {
  const semSugestao = () => screen.queryByText(/Não achei "/i);

  it("diz que não achou, com o nome procurado", async () => {
    buscarSugestoes.mockResolvedValue([]);
    abrir("manga", "Obra Que Não Existe");
    await ate(() => expect(semSugestao()).toBeTruthy());
    expect(semSugestao().textContent).toContain("Obra Que Não Existe");
  });

  it("e diz que dá para seguir à mão", async () => {
    buscarSugestoes.mockResolvedValue([]);
    abrir("manga", "Obra Que Não Existe");
    await ate(() => expect(semSugestao()).toBeTruthy());
    expect(semSugestao().textContent).toMatch(/à mão/i);
  });

  it("com sugestões, a mensagem não aparece", async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());
    expect(semSugestao()).toBe(null);
  });

  // O nome ainda está curto: não houve busca, então não há o que dizer.
  it("com menos de 3 letras, não diz nada", async () => {
    abrir("manga", "ob");
    await new Promise((r) => setTimeout(r, 900));
    expect(semSugestao()).toBe(null);
    expect(buscarSugestoes).not.toHaveBeenCalled();
  });

  // ---------- a pausa vem antes ----------
  // Quando o catálogo pede espera, o motivo de não haver lista é o 429 —
  // não a obra faltar. As duas mensagens juntas se contradiriam.
  it("com pausa pedida, só a mensagem da pausa aparece", async () => {
    buscarSugestoes.mockResolvedValue([]);
    esperaDoAniList.mockReturnValue(30);
    abrir("manga", "Obra Que Não Existe");
    await ate(() => expect(screen.getByText(/pediu uma pausa/i)).toBeTruthy());
    expect(semSugestao()).toBe(null);
  });

  // ---------- o caso que derruba a versão ingênua ----------
  // Escolher uma sugestão esvazia a lista de propósito. Se a mensagem
  // saísse de "lista vazia", ela apareceria logo depois de a obra ter
  // sido ACHADA e escolhida — o oposto do que ela diz.
  it("escolher uma sugestão não faz surgir o 'não achei'", async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    abrir();
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    // O título escolhido vai para o campo, o hook reconhece a pergunta que
    // ele mesmo respondeu e some com a lista. Passado o atraso inteiro,
    // nada pode ter surgido no lugar dela.
    await new Promise((r) => setTimeout(r, 900));
    expect(document.querySelector(".sug-item")).toBe(null);
    expect(semSugestao()).toBe(null);
  });
});

// ---------- vincular uma obra que JÁ existe ----------
// As sugestões nasceram só para obra nova, e a consequência não era
// óbvia: `midia_id` só podia ser gravado no instante da criação. Toda
// obra cadastrada à mão, e toda obra anterior ao catálogo, ficava
// impossível de vincular para sempre.
describe("vincular obra já existente ao catálogo", () => {
  const editar = (extra = {}) => {
    useStore.setState({
      formAberto: {
        id: "o1",
        name: "Solo Leveling",
        tipo: "manga",
        chapter: 100,
        status: "lendo",
        tags: [],
        cover_url: "https://minha.capa/x.jpg",
        last_chapter: 179,
        ...extra,
      },
      user: { id: "u1" },
      salvarObra,
    });
    inteiro(render(<ObraForm />));
  };

  const botaoVincular = () => screen.queryByRole("button", { name: /vincular ao catálogo/i });

  it("obra sem vínculo oferece o botão", () => {
    editar();
    expect(botaoVincular()).toBeTruthy();
  });

  // Sem mostrar o estado não haveria como saber se a obra tem vínculo, e
  // o botão reapareceria como se nada tivesse acontecido.
  it("obra já vinculada mostra o estado, não o botão", () => {
    editar({ midia_id: "uuid-catalogo" });
    expect(botaoVincular()).toBeNull();
    expect(screen.getByText(/vinculada ao catálogo/i)).toBeTruthy();
  });

  it("em obra NOVA o botão não existe — ali a lista já aparece sozinha", () => {
    abrir();
    expect(botaoVincular()).toBeNull();
  });

  // A lista fica desligada na edição por padrão: quem edita já escolheu o
  // título, e ela aparecendo sozinha por cima de um formulário
  // preenchido é o defeito que o `jaEscolhido` do hook existe para
  // evitar.
  it("a lista só aparece depois de pedir", async () => {
    buscarSugestoes.mockResolvedValue([sugestao({ titulo: "Solo Leveling" })]);
    editar();
    await new Promise((r) => setTimeout(r, 900));
    expect(document.querySelector(".sug-item")).toBeNull();

    fireEvent.click(botaoVincular());
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());
  });

  // ---------- o ponto inteiro desta tela ----------
  // Quem edita já corrigiu o nome, escolheu a capa e ajustou o capítulo
  // final. Sobrescrever isso porque a pessoa quis LIGAR a obra ao
  // catálogo seria trocar o trabalho dela pelo palpite da fonte.
  it("vincular grava o vínculo e não reescreve mais nada", async () => {
    vincular.mockResolvedValueOnce("uuid-do-catalogo");
    buscarSugestoes.mockResolvedValue([
      sugestao({ titulo: "Solo Leveling: Outro Nome", total: 999, capa: "https://outra/capa.jpg" }),
    ]);
    editar();
    fireEvent.click(botaoVincular());
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    await ate(() => expect(screen.getByText(/Vinculada a "/)).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));
    await ate(() => expect(salvarObra).toHaveBeenCalled());

    const salvo = salvarObra.mock.calls[0][0];
    expect(salvo.midia_id).toBe("uuid-do-catalogo");
    expect(salvo.name).toBe("Solo Leveling"); // o nome NÃO virou o da sugestão
    expect(salvo.cover_url).toBe("https://minha.capa/x.jpg"); // nem a capa
    expect(salvo.last_chapter).toBe(179); // nem a contagem
  });

  // `vincular` devolve null em toda falha (offline, catálogo fora do ar,
  // SQL não rodado) e nunca estoura. Sem aviso, o toque não faria nada e
  // pareceria defeito.
  it("falha ao vincular avisa, e a obra continua salvável", async () => {
    vincular.mockResolvedValueOnce(null);
    buscarSugestoes.mockResolvedValue([sugestao()]);
    editar();
    fireEvent.click(botaoVincular());
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());
    fireEvent.click(document.querySelector(".sug-item"));

    await ate(() => expect(screen.getByText(/não consegui vincular/i)).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));
    await ate(() => expect(salvarObra).toHaveBeenCalled());
    expect("midia_id" in salvarObra.mock.calls[0][0]).toBe(false);
  });

  it("dá para desistir sem escolher nada", async () => {
    buscarSugestoes.mockResolvedValue([sugestao()]);
    editar();
    fireEvent.click(botaoVincular());
    await ate(() => expect(document.querySelector(".sug-item")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /fechar sugestões/i }));
    expect(document.querySelector(".sug-item")).toBeNull();
    expect(botaoVincular()).toBeTruthy();
  });
});

// ---------- obra nova começa pela busca no catálogo ----------
describe("a obra nova começa pela busca", () => {
  const abrirEmBranco = () => {
    useStore.setState({ formAberto: {}, user: { id: "u1" }, salvarObra });
    render(<ObraForm />);
  };

  it("em branco, mostra o nome e esconde os campos manuais", () => {
    abrirEmBranco();
    expect(screen.getByPlaceholderText(/Solo Leveling/i)).toBeTruthy();
    expect(screen.queryByLabelText("Link do site")).toBeNull();
    expect(screen.getByRole("button", { name: "Preencher à mão" })).toBeTruthy();
  });

  it("em branco, já mostra onde a pessoa está e o total", () => {
    abrirEmBranco();
    expect(screen.getByLabelText(/atual/)).toBeTruthy();
    expect(screen.getByLabelText(/ativa a barra de progresso/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Preencher à mão" }));
    // aberto o resto, cada campo continua aparecendo uma vez só
    expect(screen.getAllByLabelText(/atual/)).toHaveLength(1);
    expect(screen.getAllByLabelText(/ativa a barra de progresso/)).toHaveLength(1);
  });

  it("escolher uma sugestão abre o resto, já preenchido", async () => {
    buscarSugestoes.mockResolvedValueOnce([
      { id: "s1", titulo: "Chainsaw Man", capa: null, total: 160, fonte: "anilist" },
    ]);
    abrirEmBranco();
    fireEvent.change(screen.getByPlaceholderText(/Solo Leveling/i), {
      target: { value: "Chainsaw" },
    });
    const sug = await ate(() => screen.getByRole("button", { name: /Chainsaw Man/ }));
    fireEvent.click(sug);
    expect(screen.getByLabelText("Link do site")).toBeTruthy();
  });

  it("“Preencher à mão” mostra tudo", () => {
    abrirEmBranco();
    fireEvent.click(screen.getByRole("button", { name: "Preencher à mão" }));
    expect(screen.getByLabelText("Link do site")).toBeTruthy();
  });

  it("editar uma obra abre o formulário inteiro", () => {
    useStore.setState({
      formAberto: {
        id: "o1",
        name: "Berserk",
        tipo: "manga",
        chapter: 3,
        status: "lendo",
        tags: [],
      },
      user: { id: "u1" },
      salvarObra,
    });
    render(<ObraForm />);
    expect(screen.getByLabelText("Link do site")).toBeTruthy();
  });
});
