import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const criarObra = vi.hoisted(() => vi.fn(async (o) => ({ ...o, id: "nova" })));
const publicarAtividades = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: (...a) => criarObra(...a),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
  NotaNaoSalva: class NotaNaoSalva extends Error {},
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
vi.mock("../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
vi.mock("../services/capaService", () => ({ apagarCapa: vi.fn() }));
// O vínculo com o catálogo canônico: `null` é o padrão porque é o que ele
// devolve offline, com o catálogo fora do ar ou com o SQL ainda não
// rodado — e a obra tem de nascer do mesmo jeito.
const vincular = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../services/midiasService", () => ({ vincular: (...a) => vincular(...a) }));
vi.mock("../services/feedService", () => ({
  publicarAtividades: (...a) => publicarAtividades(...a),
  emAltaAgora: vi.fn(async () => []),
  popularesDeSempre: vi.fn(async () => []),
}));

import { useStore } from "./useStore";
import { filaLer, filaLimpar } from "../lib/fila";

const semRede = (v) => Object.defineProperty(navigator, "onLine", { value: v, configurable: true });

// ---------- a ponte entre a tira e a estante ----------
// A tira das populares mostra MÍDIA (a linha do catálogo); a estante
// guarda OBRA (a sua cópia). Esta é a única porta do app onde uma obra
// nasce já com `midia_id` sem passar pelo formulário — e é por isso que
// ela tem teste próprio.

const MIDIA = {
  midia_id: "m1",
  titulo: "Jujutsu Kaisen",
  capa_url: "https://exemplo/capa.jpg",
  tipo: "manga",
  n_pessoas: 3,
  total: 271,
};

const aviso = () => {
  const t = useStore.getState().toast;
  return String(t?.msg || t || "");
};

beforeEach(() => {
  localStorage.clear();
  filaLimpar();
  semRede(true);
  criarObra.mockReset();
  criarObra.mockImplementation(async (o) => ({ ...o, id: "nova" }));
  publicarAtividades.mockReset();
  publicarAtividades.mockResolvedValue();
  vincular.mockReset();
  vincular.mockResolvedValue(null);
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    toast: null,
    perfil: null,
    secao: "alta",
    formAberto: null,
  });
});

afterEach(() => {
  semRede(true);
  vi.restoreAllMocks();
});

describe("adicionarDoCatalogo", () => {
  it("cria a obra com o vínculo do catálogo já no lugar", async () => {
    await useStore.getState().adicionarDoCatalogo(MIDIA);

    expect(criarObra).toHaveBeenCalledTimes(1);
    expect(criarObra.mock.calls[0][0]).toMatchObject({
      user_id: "u1",
      name: "Jujutsu Kaisen",
      tipo: "manga",
      status: "comecar",
      chapter: 0,
      cover_url: "https://exemplo/capa.jpg",
      midia_id: "m1",
    });
    expect(useStore.getState().obras).toHaveLength(1);
    // O aviso diz a ABA em que a obra está: "fila de leitura" descrevia o
    // mesmo lugar com um nome que não existe em tela nenhuma.
    expect(aviso()).toBe("Adicionado na Fila");
  });

  // ---------- o total do cartão NÃO vira o total da pessoa ----------
  // O número da tira é a mediana entre quem tem a obra, e ela erra em
  // obra em lançamento (medido: 11 onde o valor mais fresco era 19).
  // Gravado como `last_chapter`, um total errado marca como terminada
  // uma obra que não está. O botão de buscar capítulos acerta depois.
  it("não copia o total do cartão para a obra", async () => {
    await useStore.getState().adicionarDoCatalogo(MIDIA);
    expect(criarObra.mock.calls[0][0].last_chapter).toBeUndefined();
  });

  // Mesmo evento que uma obra criada pelo formulário gera — e é o que
  // faz a tira alimentar o "Em alta esta semana" de volta.
  it("publica o mesmo evento de criação do formulário", async () => {
    useStore.setState({ perfil: { feed_tipos: ["adicionou"] } });
    await useStore.getState().adicionarDoCatalogo(MIDIA);

    expect(publicarAtividades).toHaveBeenCalledTimes(1);
    expect(publicarAtividades.mock.calls[0][0][0]).toMatchObject({
      tipo: "adicionou",
      obra_id: "nova",
    });
  });

  describe("não duplica o que já está na estante", () => {
    it("reconhece pelo `midia_id`, mesmo com outro nome", async () => {
      useStore.setState({ obras: [{ id: "o1", name: "Kimetsu no Yaiba", midia_id: "m1" }] });
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      expect(criarObra).not.toHaveBeenCalled();
      expect(aviso()).toContain("já está na sua estante");
    });

    // 756 das 886 obras do banco de hoje não têm vínculo: sem esta
    // conferência, quem já tem a obra à moda antiga ganharia uma cópia.
    it("reconhece pelo nome quando não há vínculo", async () => {
      useStore.setState({ obras: [{ id: "o1", name: "jujutsu kaisen", midia_id: null }] });
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      expect(criarObra).not.toHaveBeenCalled();
    });
  });

  // ---------- dois toques rápidos ----------
  // As duas chamadas leem `obras` antes de qualquer resposta chegar, e
  // as duas passam pela conferência de repetido. `obras` não tem
  // unicidade em (user_id, midia_id): sem a trava, os dois inserts
  // entram e a estante fica com a obra duplicada.
  it("o segundo toque durante a espera não cria uma segunda obra", async () => {
    let soltar;
    criarObra.mockImplementation(
      () => new Promise((resolve) => (soltar = () => resolve({ ...MIDIA, id: "nova" })))
    );

    const primeira = useStore.getState().adicionarDoCatalogo(MIDIA);
    const segunda = useStore.getState().adicionarDoCatalogo(MIDIA);
    soltar();
    await Promise.all([primeira, segunda]);

    expect(criarObra).toHaveBeenCalledTimes(1);
  });

  // E a trava sai quando a resposta chega: um toque depois, na mesma
  // obra, tem de ser barrado pela conferência de repetido — não por um
  // resto da trava, que travaria a obra para sempre.
  it("a trava sai depois da resposta", async () => {
    await useStore.getState().adicionarDoCatalogo(MIDIA);
    criarObra.mockClear();

    await useStore.getState().adicionarDoCatalogo(MIDIA);
    expect(criarObra).not.toHaveBeenCalled();
    expect(aviso()).toContain("já está na sua estante");
  });

  // ---------- a resposta que chega depois da troca de conta ----------
  // Ver lib/conta.js: entre o "vai" e o "escreve" a pessoa pode ter
  // saído e entrado com outra conta, e o `definirObras` poria a obra de
  // quem saiu na estante de quem entrou — e o cache guardaria a mistura.
  it("trocou de conta durante a espera: a obra não entra na estante nova", async () => {
    let soltar;
    criarObra.mockImplementation(
      () => new Promise((resolve) => (soltar = () => resolve({ ...MIDIA, id: "nova" })))
    );

    const voando = useStore.getState().adicionarDoCatalogo(MIDIA);
    useStore.setState({ user: { id: "u2" }, obras: [], toast: null });
    soltar();
    await voando;

    expect(useStore.getState().obras).toHaveLength(0);
    expect(aviso()).toBe("");
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  // ---------- sem rede ----------
  // O app inteiro é construído para não perder o que a pessoa fez
  // offline. Um "não foi possível" aqui perderia a obra.
  describe("sem conexão, a obra vai para a fila", () => {
    it("navegador offline: nem tenta o banco, e guarda", async () => {
      semRede(false);
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      expect(criarObra).not.toHaveBeenCalled();
      expect(filaLer()).toHaveLength(1);
      expect(filaLer()[0]).toMatchObject({ t: "insert" });
      expect(filaLer()[0].obra).toMatchObject({ name: "Jujutsu Kaisen", midia_id: "m1" });
      // E a obra aparece na tela na hora, com id temporário.
      expect(useStore.getState().obras).toHaveLength(1);
      expect(aviso()).toContain("Sem conexão");
    });

    it("rede que cai no meio também guarda, em vez de virar aviso", async () => {
      criarObra.mockRejectedValue(Object.assign(new TypeError("Failed to fetch")));
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      expect(filaLer()).toHaveLength(1);
      expect(useStore.getState().obras).toHaveLength(1);
      expect(aviso()).toContain("Sem conexão");
    });
  });

  it("erro do banco vira aviso, e não obra fantasma na tela", async () => {
    criarObra.mockRejectedValue(new Error("recusado"));
    await useStore.getState().adicionarDoCatalogo(MIDIA);

    expect(useStore.getState().obras).toHaveLength(0);
    expect(aviso()).toContain("Não foi possível adicionar");
    // Recusa do banco não é falha de rede: enfileirar mandaria de novo
    // exatamente o que já foi recusado, para sempre.
    expect(filaLer()).toHaveLength(0);
  });

  // ---------- títulos iguais NÃO são a mesma obra ----------
  // O mangá e o anime de "Jujutsu Kaisen" são duas obras, com dois
  // progressos, em duas unidades (cap. e ep.). Fundi-los pelo nome faria
  // o app recusar a adaptação dizendo que ela já está na estante — sem
  // tela nenhuma onde desfazer isso.
  it("mesmo título, tipo diferente: adiciona, e não funde", async () => {
    useStore.setState({
      obras: [{ id: "o1", name: "Jujutsu Kaisen", tipo: "manga", midia_id: null }],
    });
    await useStore.getState().adicionarDoCatalogo({ ...MIDIA, midia_id: "m9", tipo: "anime" });

    expect(criarObra).toHaveBeenCalledTimes(1);
    expect(criarObra.mock.calls[0][0]).toMatchObject({ tipo: "anime", midia_id: "m9" });
  });

  // ---------- o aviso não é só um aviso: é o caminho ----------
  // Adicionar acontece numa seção que NÃO é a estante, então quem
  // adicionou fica longe do que acabou de guardar — voltar na mão é
  // seção, aba e rolagem.
  describe("o atalho para a obra", () => {
    it("depois de adicionar, o aviso leva para a obra na estante", async () => {
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      const { acao } = useStore.getState().toast;
      expect(acao.label).toBe("Ver na estante");

      acao.onClick();
      const depois = useStore.getState();
      expect(depois.secao).toBe("lib");
      // A ficha da obra é o que "ir para uma obra" significa neste app
      // (ver `irParaObra`), e a aba acompanha o status para a obra estar
      // à vista quando a ficha fechar.
      expect(depois.formAberto).toMatchObject({ id: "nova", name: "Jujutsu Kaisen" });
      expect(depois.aba).toBe("comecar");
    });

    it("obra que já estava lá: o aviso abre a obra que existe", async () => {
      const minha = { id: "o1", name: "Jujutsu Kaisen", tipo: "manga", status: "lendo" };
      useStore.setState({ obras: [minha] });
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      const { acao } = useStore.getState().toast;
      acao.onClick();
      const depois = useStore.getState();
      expect(depois.formAberto).toBe(minha);
      expect(depois.secao).toBe("lib");
      expect(depois.aba).toBe("lendo");
    });

    it("sem rede, o atalho abre a obra salva no aparelho", async () => {
      semRede(false);
      await useStore.getState().adicionarDoCatalogo(MIDIA);

      const { msg, acao } = useStore.getState().toast;
      // O texto do aparelho é diferente do texto do servidor de
      // propósito: aqui a obra ainda não subiu.
      expect(msg).toContain("Sem conexão");
      expect(msg).not.toContain("Adicionado na Fila");

      acao.onClick();
      expect(useStore.getState().formAberto.name).toBe("Jujutsu Kaisen");
      expect(useStore.getState().secao).toBe("lib");
    });
  });

  // ---------- vínculo é enfeite; título é indispensável ----------
  // A tira das populares sempre traz `midia_id`, mas a busca no catálogo
  // não: um resultado do AniList ainda não tem linha em `midias`.
  // Recusá-lo contrariaria a regra que o `midiasService` escreve no
  // próprio cabeçalho — nada pode impedir alguém de salvar uma obra.
  describe("mídia sem vínculo", () => {
    const resultado = (titulo = "Chainsaw Man") => ({
      titulo,
      tipo: "manga",
      sugestao: { titulo, ids: { anilist: "105778" } },
    });

    it.each([true, false])(
      "troca de conta durante o vínculo não grava nem enfileira na conta nova (online: %s)",
      async (online) => {
        let resolver;
        vincular.mockImplementationOnce(
          () =>
            new Promise((r) => {
              resolver = r;
            })
        );
        const pendente = useStore.getState().adicionarDoCatalogo(resultado());
        useStore.setState({ user: { id: "u2" }, obras: [], toast: null });
        semRede(online);
        resolver("m1");
        await pendente;
        expect(criarObra).not.toHaveBeenCalled();
        expect(filaLer()).toHaveLength(0);
        expect(useStore.getState().obras).toEqual([]);
        expect(aviso()).toBe("");
        expect(publicarAtividades).not.toHaveBeenCalled();
      }
    );

    it("logout durante o vínculo também abandona a operação", async () => {
      let resolver;
      vincular.mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolver = r;
          })
      );
      const pendente = useStore.getState().adicionarDoCatalogo(resultado());
      useStore.setState({ user: null });
      resolver(null);
      await pendente;
      expect(criarObra).not.toHaveBeenCalled();
      expect(filaLer()).toHaveLength(0);
    });

    it("uma adição pendente não bloqueia a mesma obra de outra conta", async () => {
      let resolver;
      vincular.mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolver = r;
          })
      );
      const primeira = useStore.getState().adicionarDoCatalogo(resultado());
      useStore.setState({ user: { id: "u2" }, obras: [] });
      await useStore.getState().adicionarDoCatalogo(resultado());
      resolver("m1");
      await primeira;
      expect(criarObra).toHaveBeenCalledTimes(1);
      expect(criarObra.mock.calls[0][0].user_id).toBe("u2");
    });

    it("reconfere a estante pelo vínculo resolvido, mesmo com outro título", async () => {
      const existente = { id: "o1", midia_id: "m1", name: "チェンソーマン", tipo: "manga" };
      useStore.setState({ obras: [existente] });
      vincular.mockResolvedValue("m1");
      await useStore.getState().adicionarDoCatalogo(resultado());
      expect(criarObra).not.toHaveBeenCalled();
      expect(aviso()).toContain("já está na sua estante");
      useStore.getState().toast.acao.onClick();
      expect(useStore.getState().formAberto).toBe(existente);
    });

    it("reconfere uma obra que entrou na estante durante o vínculo, mesmo se ele falhar", async () => {
      let resolver;
      vincular.mockImplementationOnce(
        () =>
          new Promise((r) => {
            resolver = r;
          })
      );
      const pendente = useStore.getState().adicionarDoCatalogo(resultado());
      const existente = { id: "o1", name: "Chainsaw Man", tipo: "manga" };
      useStore.setState({ obras: [existente] });
      resolver(null);
      await pendente;
      expect(criarObra).not.toHaveBeenCalled();
      expect(useStore.getState().obras).toEqual([existente]);
    });

    it("duas buscas por títulos diferentes seguram o mesmo vínculo antes do insert terminar", async () => {
      let resolver;
      vincular.mockResolvedValue("m1");
      criarObra.mockImplementationOnce(
        (o) =>
          new Promise((r) => {
            resolver = () => r({ ...o, id: "nova" });
          })
      );
      const primeira = useStore.getState().adicionarDoCatalogo(resultado());
      await Promise.resolve();
      await useStore.getState().adicionarDoCatalogo(resultado("チェンソーマン"));
      resolver();
      await primeira;
      expect(criarObra).toHaveBeenCalledTimes(1);
      expect(useStore.getState().obras).toHaveLength(1);
    });

    it("libera as travas de título e vínculo após recusa para permitir nova tentativa", async () => {
      vincular.mockResolvedValue("m1");
      criarObra.mockRejectedValueOnce(new Error("recusado"));
      await useStore.getState().adicionarDoCatalogo(resultado());
      expect(useStore.getState().obras).toHaveLength(0);
      await useStore.getState().adicionarDoCatalogo(resultado());
      expect(criarObra).toHaveBeenCalledTimes(2);
      expect(useStore.getState().obras).toHaveLength(1);
    });

    it("busca e lista que resolvem para o mesmo vínculo compartilham a trava", async () => {
      let resolver;
      criarObra.mockImplementationOnce(
        (o) =>
          new Promise((r) => {
            resolver = () => r({ ...o, id: "nova" });
          })
      );
      const primeira = useStore
        .getState()
        .adicionarDoCatalogo({ ...MIDIA, titulo: "チェンソーマン" });
      vincular.mockResolvedValue("m1");
      await useStore.getState().adicionarDoCatalogo(resultado());
      resolver();
      await primeira;
      expect(criarObra).toHaveBeenCalledTimes(1);
      expect(useStore.getState().obras).toHaveLength(1);
    });

    it("sem `midia_id` e sem sugestão: salva a obra sem vínculo", async () => {
      await useStore.getState().adicionarDoCatalogo({
        titulo: "Sem id",
        tipo: "anime",
        capa_url: "https://exemplo/capa.jpg",
      });

      expect(criarObra).toHaveBeenCalledTimes(1);
      expect(criarObra.mock.calls[0][0]).toMatchObject({
        name: "Sem id",
        tipo: "anime",
        midia_id: null,
      });
      expect(vincular).not.toHaveBeenCalled();
      expect(aviso()).toBe("Adicionado na Fila");
    });

    // ---------- o vínculo acontece na ESCOLHA ----------
    // Resultado de busca traz a sugestão junto. Vincular aqui — e não ao
    // listar — é a diferença entre cadastrar a obra que a pessoa escolheu
    // e cadastrar as vinte que passaram na frente dela.
    it("com sugestão: vincula no catálogo e guarda o id", async () => {
      vincular.mockResolvedValue("uuid-novo");
      await useStore.getState().adicionarDoCatalogo({
        titulo: "Chainsaw Man",
        tipo: "manga",
        capa_url: null,
        sugestao: { id: "1", titulo: "Chainsaw Man", ids: { anilist: "105778" } },
      });

      expect(vincular).toHaveBeenCalledTimes(1);
      expect(vincular.mock.calls[0][1]).toBe("manga");
      expect(criarObra.mock.calls[0][0].midia_id).toBe("uuid-novo");
    });

    // O `vincular` devolve null para offline, catálogo fora do ar ou SQL
    // não rodado — e a obra tem de entrar do mesmo jeito.
    it("vínculo que falha não impede a obra de nascer", async () => {
      vincular.mockResolvedValue(null);
      await useStore.getState().adicionarDoCatalogo({
        titulo: "Chainsaw Man",
        tipo: "manga",
        sugestao: { id: "1", titulo: "Chainsaw Man", ids: {} },
      });

      expect(criarObra).toHaveBeenCalledTimes(1);
      expect(criarObra.mock.calls[0][0].midia_id).toBe(null);
    });

    // A trava contra o toque dobrado precisa valer também aqui, e o
    // vínculo é a janela mais larga que esta ação tem (até 8s).
    it("o segundo toque durante o vínculo não cria uma segunda obra", async () => {
      let soltar;
      vincular.mockImplementation(() => new Promise((r) => (soltar = () => r("uuid-novo"))));
      const midia = {
        titulo: "Chainsaw Man",
        tipo: "manga",
        sugestao: { id: "1", titulo: "Chainsaw Man", ids: {} },
      };

      const primeira = useStore.getState().adicionarDoCatalogo(midia);
      const segunda = useStore.getState().adicionarDoCatalogo(midia);
      soltar();
      await Promise.all([primeira, segunda]);

      expect(criarObra).toHaveBeenCalledTimes(1);
    });
  });

  // ---------- falta o indispensável: sobra o formulário ----------
  // Sem título não há obra nenhuma para criar. Antes o caminho morria em
  // silêncio: o botão piscava e nada acontecia.
  describe("mídia sem o que é indispensável", () => {
    it("sem título: oferece o cadastro com o que se sabe", async () => {
      await useStore.getState().adicionarDoCatalogo({
        midia_id: "m1",
        titulo: "   ",
        tipo: "anime",
        capa_url: "https://exemplo/capa.jpg",
      });
      expect(criarObra).not.toHaveBeenCalled();

      const { msg, acao } = useStore.getState().toast;
      expect(msg).toContain("Faltam dados");
      acao.onClick();
      // Os dados disponíveis chegam preenchidos: sem isso a pessoa
      // redigita o que está à vista na tela.
      expect(useStore.getState().formAberto).toMatchObject({
        tipo: "anime",
        cover_url: "https://exemplo/capa.jpg",
        status: "comecar",
      });
      // E é obra NOVA: sem id, o formulário não está editando nada.
      expect(useStore.getState().formAberto.id).toBeUndefined();
    });

    // Sem sessão não há estante para receber a obra, e um formulário
    // aberto ali não teria onde salvar.
    it("sem sessão, nada acontece", async () => {
      useStore.setState({ user: null });
      await useStore.getState().adicionarDoCatalogo(MIDIA);
      expect(criarObra).not.toHaveBeenCalled();
      expect(aviso()).toBe("");
    });
  });
});

// ---------- "Já assisti": o filme que se cataloga depois ----------
describe("adicionarDoCatalogo com jaVisto", () => {
  it("o filme nasce Finalizado e carimbado, e o aviso diz isso", async () => {
    await useStore
      .getState()
      .adicionarDoCatalogo({ ...MIDIA, titulo: "Parasita", tipo: "filme" }, { jaVisto: true });
    const criada = criarObra.mock.calls[0][0];
    expect(criada.status).toBe("finalizado");
    expect(criada.finalizacoes).toHaveLength(1);
    expect(aviso()).toBe("Marcado como assistido");
  });

  it("sem a opção, continua indo para a Fila", async () => {
    await useStore.getState().adicionarDoCatalogo({ ...MIDIA, tipo: "filme" });
    expect(criarObra.mock.calls[0][0].status).toBe("comecar");
  });
});

// ---------- terminou: o aviso oferece "Dar nota" ----------
describe("o aviso de fim", () => {
  it("chegar ao último capítulo oferece dar nota, sem perder o Desfazer", async () => {
    useStore.setState({
      obras: [
        {
          id: "o1",
          name: "Monster",
          tipo: "manga",
          status: "lendo",
          chapter: 161,
          last_chapter: 162,
        },
      ],
    });
    await useStore.getState().finalizarSozinha("o1");
    const toast = useStore.getState().toast;
    expect(typeof toast.desfazer).toBe("function");
    expect(toast.acao.label).toBe("Dar nota");
    toast.acao.onClick();
    expect(useStore.getState().conclusaoObra?.id).toBe("o1");
  });
});
