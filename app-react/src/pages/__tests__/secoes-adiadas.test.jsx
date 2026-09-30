import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
// O módulo inteiro, e não só o que eu lembrei de listar: a primeira
// versão deste mock tinha 8 funções e faltavam `obrasDoAmigo`,
// `curtidasDe` e `contarSeguidores` — as telas que montam por último
// estouravam ao chamar o que não existia no mock, e o erro aparecia como
// falha da SEÇÃO, não do mock.
vi.mock("../../services/socialService", () => ({
  // A `MaratonaCard` do Perfil pergunta por ela. O dublê tem de ter a
  // mesma superfície do módulo: uma chave a menos aqui não é "não
  // usada", é `undefined()` derrubando a árvore inteira.
  estatisticasDe: vi.fn(async () => null),
  outroLado: (a, id) => (a.de === id ? a.para : a.de),
  listarAmizades: vi.fn(async () => []),
  nomesDe: vi.fn(async () => ({})),
  convidarPorNick: vi.fn(async () => ({})),
  aceitarAmizade: vi.fn(async () => ({})),
  removerAmizade: vi.fn(async () => ({})),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  criarGrupo: vi.fn(async () => ({})),
  sairDoGrupo: vi.fn(async () => ({})),
  obrasDoAmigo: vi.fn(async () => []),
  obrasDeVarios: vi.fn(async () => []),
  sugestoesDePerfil: vi.fn(async () => []),
  curtidasDe: vi.fn(async () => ({})),
  alternarCurtida: vi.fn(async () => ({})),
  totalVisitas: vi.fn(async () => 0),
  registrarVisita: vi.fn(() => {}),
  registrarVisitaShare: vi.fn(() => {}),
  estantesDe: vi.fn(async () => []),
  quemEuSigo: vi.fn(async () => new Set()),
  listarIdsPublicos: vi.fn(async () => []),
  seguir: vi.fn(async () => ({})),
  deixarDeSeguir: vi.fn(async () => ({})),
  contarSeguidores: vi.fn(async () => 0),
}));
vi.mock("../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
  // A que faltava quando "Em alta" virou seção — e o sintoma foi
  // exatamente o que o comentário do mock social acima descreve: a
  // seção estourava, e o erro parecia dela, não do mock.
  emAltaAgora: vi.fn(async () => []),
  // ---------- e mordeu de novo, na tira de populares ----------
  // Segunda vez que uma função nova do `feedService` derruba esta
  // suíte parecendo defeito da SEÇÃO. Duas vezes é padrão, não azar: se
  // acontecer uma terceira, o conserto não é acrescentar mais uma linha
  // aqui — é montar o mock a partir das exportações reais do módulo
  // (todas viram `async () => []`), para uma função nova nascer dublada.
  popularesDeSempre: vi.fn(async () => []),
}));

import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

const base = {
  user: { id: "u1", email: "p@x.com" },
  obras: [],
  carregando: false,
  aba: "todos",
  secao: "lib",
  abaSocial: "amigos",
  busca: "",
  filtroTipo: "",
  ordem: "recent",
  tagsAtivas: [],
  modoTag: "e",
  notaMin: 0,
  viewMode: "lista",
  selecionadas: [],
  novidades: {},
  confirmarId: null,
  pastaAberta: null,
  mostrarArquivadas: false,
  amizades: [],
  nomes: {},
  grupos: [],
  membrosGrupo: {},
  naoLidas: [],
  amigoAberto: null,
  amigoPerfilAberto: null,
  chatAberto: null,
  perfil: null,
  pendentes: 0,
};

beforeEach(() => useStore.setState(base));
afterEach(cleanup);

// ---------- por que este arquivo existe ----------
// Social, Perfil, EstanteAmigo e PerfilAmigo passaram a ser baixados só
// quando abertos. A suíte inteira continuou verde com a mudança aplicada
// — e isso NÃO era prova de nada: o `tela-cheia.test.jsx` monta a
// HomePage com `secao: "social"`, mas só confere a classe do elemento
// raiz, que fica FORA do `<Suspense>`. Nenhum teste chegava a renderizar
// o conteúdo dessas seções.
//
// Ou seja: dava para quebrar as quatro telas e a suíte não notaria. Este
// arquivo fecha esse buraco, e por isso ele espera o conteúdo aparecer
// em vez de olhar o invólucro.
describe("as seções adiadas realmente montam", () => {
  it("a estante aparece sem esperar nada", () => {
    render(<HomePage />);
    // o ramo da estante não tem componente adiado: nada de fallback
    // `.card-editorial` e `.vazio` são os dois estados vazios da
    // estante (o convite da primeira visita e o vazio curto de uma
    // aba); o `.empty` que estava aqui era a classe antiga dos dois.
    expect(document.querySelector("#lista-obras, .card-editorial, .vazio")).toBeTruthy();
    expect(screen.queryByText(/^carregando…$/)).toBeNull();
  });

  it("o Perfil monta quando a seção abre", async () => {
    useStore.setState({ secao: "perfil" });
    render(<HomePage />);
    // ---------- o prazo é de montar, e não de velocidade ----------
    // O pedaço do Perfil é o primeiro `import()` desta suíte a puxar a
    // arte das molduras vivas (MolduraArte.jsx, ~2 mil linhas), e o
    // vitest transforma tudo isso na primeira vez: medido em 24/09, de
    // 1,24 a 1,42 s — com ou sem a mudança do dia. O padrão do `waitFor`
    // é 1 s, e o teste passava ou não conforme a carga da máquina. O que
    // se prova aqui é que a seção MONTA; um prazo que depende da CPU
    // dizia outra coisa.
    await waitFor(() => expect(document.querySelector(".perfil-card")).toBeTruthy(), {
      timeout: 5000,
    });
  });

  it("o Social monta quando a seção abre", async () => {
    useStore.setState({ secao: "social" });
    render(<HomePage />);
    await waitFor(() => expect(document.querySelector(".conexoes")).toBeTruthy());
  });

  // O nome aparece MAIS DE UMA VEZ nas duas telas desde que elas
  // passaram a explicar a estante fechada em vez de mostrar uma lista
  // vazia (ver EstanteAmigo.jsx e PerfilAmigo.jsx). Como o que este
  // arquivo cobre é "a seção adiada monta", a busca aponta para o
  // cabeçalho de cada uma, que é único e não some.
  it("a estante do amigo monta", async () => {
    useStore.setState({ amigoAberto: { id: "u2", nome: "Fulano" } });
    render(<HomePage />);
    await waitFor(() => expect(screen.getByText("Estante de Fulano")).toBeTruthy());
  });

  // Seção própria desde que saiu das abas sociais: o ramo dela na
  // HomePage é o que a torna alcançável, e é o que este teste guarda.
  it("o Em alta monta como seção, sem passar pelo social", async () => {
    useStore.setState({ secao: "alta" });
    render(<HomePage />);
    // O estado vazio, que é o que a lista mostra sem nada em alta —
    // prova que o ramo montou e chegou a consultar.
    await waitFor(() => expect(screen.getByText(/ainda sem nada em alta/i)).toBeTruthy());
  });

  it("o perfil do amigo monta", async () => {
    useStore.setState({ amigoPerfilAberto: { id: "u2", nome: "Beltrano" } });
    render(<HomePage />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Beltrano" })).toBeTruthy());
  });

  // ---------- e o Feed monta de novo ----------
  // Este teste dizia o contrário: o ramo do Feed tinha saído daqui por
  // segurança, e o que ele guardava era que `secao: "feed"` — o valor
  // que uma aba velha ainda podia estar segurando na memória — caía na
  // estante em vez de deixar a página em branco.
  //
  // O ramo voltou quando o banco fechou o buraco
  // (supabase/feed-desligado.sql), e o que se guarda agora é que ele
  // MONTA: como as outras seções, o FeedCard é adiado, então a prova
  // precisa esperar o pedaço chegar.
  it("o Feed monta quando a seção abre", async () => {
    useStore.setState({ secao: "feed" });
    render(<HomePage />);
    await waitFor(() => expect(document.querySelector(".feed-card")).toBeTruthy());
  });

  // A promessa que o teste antigo fazia continua valendo, e passou a
  // precisar de outro valor para ser provada: uma seção que não existe
  // não pode deixar a página em branco.
  it("com uma secao desconhecida, a página cai na estante", () => {
    useStore.setState({ secao: "kanban" });
    render(<HomePage />);
    expect(document.querySelector(".feed-card")).toBeNull();
    // `.card-editorial` e `.vazio` são os dois estados vazios da
    // estante (o convite da primeira visita e o vazio curto de uma
    // aba); o `.empty` que estava aqui era a classe antiga dos dois.
    expect(document.querySelector("#lista-obras, .card-editorial, .vazio")).toBeTruthy();
  });
});

// ---------- as abas sociais (Amigos/Trilha) só dentro do social ----------
// Chegar ao social pelo PC virou o botão "Social" do Masthead; a fileira
// aqui dentro da estante ficou um segundo caminho para o mesmo lugar, e
// saiu. Ela continua existindo — só que agora só nasce em `secao: "social"`.
describe("as abas sociais não aparecem mais na estante", () => {
  it("na estante, não há Amigos/Trilha", () => {
    render(<HomePage />);
    expect(document.querySelector(".tabs-social-row")).toBeNull();
  });

  it("no social, Amigos/Trilha continuam lá", async () => {
    useStore.setState({ secao: "social" });
    render(<HomePage />);
    await waitFor(() => expect(document.querySelector(".tabs-social-row")).toBeTruthy());
  });
});

// ---------- e continuam FORA do pedaço principal ----------
// Um `import` normal acrescentado por engano em qualquer uma das quatro
// desfaz o ganho inteiro, sem quebrar teste nenhum e sem aparecer na
// tela. O sintoma seria só o bundle voltando a crescer, que ninguém
// percebe olhando o app.
//
// Eram cinco: o `FeedCard` saiu com o Feed (ver uiSlice.js). Se ele
// voltar, volta para as duas listas abaixo junto.
describe("as quatro continuam sendo baixadas sob demanda", () => {
  const fonte = readFileSync(resolve(process.cwd(), "src/pages/HomePage.jsx"), "utf8");

  for (const nome of ["Social", "EstanteAmigo", "PerfilAmigo", "Perfil"]) {
    it(`${nome} entra por lazy(), não por import direto`, () => {
      expect(fonte).toMatch(new RegExp(`const ${nome} = lazy\\(`));
      expect(fonte, `${nome} voltou a ser importado no topo`).not.toMatch(
        new RegExp(`^import ${nome} from`, "m")
      );
    });
  }

  // A estante é a primeira tela: adiá-la trocaria tamanho de download por
  // espera na cara de quem abre o app.
  it("a Estante NÃO é adiada", () => {
    expect(fonte).toMatch(/^import Estante from/m);
  });

  // ---------- o boundary, que este ambiente não consegue exercitar ----------
  // Sem `<Suspense>` em volta, um componente `lazy` que suspende derruba a
  // árvore em produção. Aqui não: apagar o boundary e rodar tudo de novo
  // não produziu erro nenhum, porque no vitest os módulos já estão no
  // grafo e resolvem antes de o React precisar suspender — a suspensão de
  // verdade só acontece quando o pedaço vem da REDE.
  //
  // Ou seja, é um caso em que o teste de comportamento não existe, e
  // fingir que existe seria pior. Sobra a conferência de que o boundary
  // não sumiu — e este comentário, para quem apagar entender por que a
  // suíte não reclamou.
  it("as seções adiadas ficam dentro de um Suspense", () => {
    expect(fonte).toMatch(/<Suspense fallback=/);
    const dentro = fonte.slice(fonte.indexOf("<Suspense"), fonte.indexOf("</Suspense>"));
    for (const nome of ["Social", "EstanteAmigo", "PerfilAmigo", "Perfil"]) {
      expect(dentro, `${nome} ficou fora do Suspense`).toContain(`<${nome} />`);
    }
  });
});
