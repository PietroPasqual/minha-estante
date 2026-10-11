import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// vi.hoisted porque o vi.mock sobe para o topo do arquivo: sem isso, a
// fábrica rodaria antes de `invoke` existir.
const { invoke, rpc } = vi.hoisted(() => ({
  invoke: vi.fn(async () => ({ error: 1 })),
  // O catálogo compartilhado responde por `rpc`. O padrão é lista vazia:
  // sem isso, TODO teste deste arquivo passaria a depender de a chamada
  // ao banco falhar por acidente para chegar na rede — que é o que se
  // quer medir aqui.
  rpc: vi.fn(async () => ({ data: [], error: null })),
}));
vi.mock("../lib/supabase", () => ({ sb: { functions: { invoke }, rpc } }));

// O cache de busca é por termo e sobrevive entre testes deste arquivo —
// e vários deles procuram o MESMO nome esperando ir à rede de novo. Sem
// limpar, o segundo recebia a resposta do primeiro. Ver
// services/buscaCacheService.js.
import { limparBuscas, guardarBusca } from "./buscaCacheService";
beforeEach(() => {
  limparBuscas();
  // O catálogo compartilhado volta a ser "não sei" a cada teste. Um
  // mockResolvedValue de um teste vale para o arquivo inteiro, e um
  // catálogo que responde é justamente o que impede a rede de acontecer.
  rpc.mockClear();
  rpc.mockResolvedValue({ data: [], error: null });
  rotearInvoke();
});

// ---------- o MangaDex passou a ser Edge Function, e só ----------
// Antes ele saía por três proxies CORS públicos, e o dublê do `fetch`
// respondia por eles. Os proxies saíram do app (ver `mangadexFetch`), e
// agora as TRÊS Edge Functions passam pelo mesmo `invoke` — o dublê
// precisa responder por NOME, senão a resposta de uma volta para a
// chamada da outra e o teste passa por acidente.
let respostaMangaUpdates = { error: 1 };
// O padrão do TMDB é "sem chave cadastrada": fonte não configurada, que
// cai para o AniList. `{ error: 1 }` era isso até 25/09; desde então
// erro é FALHA, e falha não cai para catálogo de anime (ver `tmdbBruto`).
const TMDB_SEM_CHAVE = { data: { semChave: true }, error: null };
let respostaTmdb = TMDB_SEM_CHAVE;
const soMangaUpdates = (dados) => {
  respostaMangaUpdates = dados;
};

// Um roteador só, reinstalável: vários blocos deste arquivo chamam
// `invoke.mockReset()`, e sem reinstalar o MangaDex ficaria mudo.
function rotearInvoke() {
  respostaMangaUpdates = { error: 1 };
  respostaTmdb = TMDB_SEM_CHAVE;
  invoke.mockReset();
  invoke.mockImplementation(async (fn) => {
    if (fn === "buscar-mangaupdates") return respostaMangaUpdates;
    if (fn === "buscar-tmdb") return respostaTmdb;
    if (fn !== "buscar-mangadex") return { error: 1 };
    // Fila vazia é função indisponível — que é o que o `mangadexFetch`
    // agora trata como erro, sem reserva nenhuma.
    const r = filaManga.shift();
    return r === undefined ? { error: 1 } : { data: r, error: null };
  });
}
rotearInvoke();

// O AniList vai direto para graphql.anilist.co, e a Open Library
// também. Roteamos pela URL porque buscarCapitulos consulta as fontes ao
// mesmo tempo — a ordem das chamadas não é previsível.
let filaManga = [];
let filaAniList = [];
let filaOpenLibrary = [];
let urlsOpenLibrary = []; // para conferir o que foi PEDIDO, e não só a resposta
let corpos = []; // o body de cada chamada ao AniList, para conferir a query
global.fetch = vi.fn(async (url, opcoes) => {
  if (typeof url === "string" && url.includes("anilist.co")) {
    corpos.push(JSON.parse(opcoes.body));
    const r = filaAniList.shift();
    return { ok: true, json: async () => r };
  }
  // A Open Library vai DIRETO do navegador (sem proxy, sem Edge
  // Function): a API é aberta e responde com CORS liberado.
  if (typeof url === "string" && url.includes("openlibrary.org")) {
    urlsOpenLibrary.push(url);
    const r = filaOpenLibrary.shift();
    return { ok: true, json: async () => r };
  }
  // Nada mais sai pelo `fetch`: o MangaDex agora vai pela Edge Function.
  throw new Error(`chamada inesperada de rede: ${url}`);
});

const chamouMangaDex = () => invoke.mock.calls.some(([fn]) => fn === "buscar-mangadex");

import {
  buscarViaMangaDex,
  buscarCapitulos,
  buscarSugestoes,
  popularesPorGenero,
  popularesPorGeneroTmdb,
  parecidasCom,
  fonteDe,
  buscarVolumes,
  esperaDoAniList,
  buscarCapasDe,
} from "./capitulosService";

// Obras em lançamento não têm "lastChapter" preenchido. Escolher a obra
// por esse campo (em vez da relevância que a própria API já ordena)
// fazia o app pegar uma obra ERRADA quando a certa ainda estava saindo.
describe("busca de capítulos em obras ainda lançando", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
  });

  it("escolhe a obra mais relevante, mesmo sem lastChapter", async () => {
    filaManga.push({
      data: [
        {
          id: "certa",
          attributes: { title: { en: "Ragnarok" }, lastChapter: null, status: "ongoing" },
          relationships: [],
        },
        {
          id: "errada",
          attributes: { title: { en: "Outra Coisa" }, lastChapter: "50", status: "completed" },
          relationships: [],
        },
      ],
    });
    filaManga.push({ data: [] }); // feed vazio nesse teste
    const r = await buscarViaMangaDex("Ragnarok");
    expect(r.titulo).toBe("Ragnarok");
  });

  it("obra finalizada continua pegando o total certo", async () => {
    filaManga.push({
      data: [
        {
          id: "x",
          attributes: { title: { en: "Completa" }, lastChapter: "120", status: "completed" },
          relationships: [],
        },
      ],
    });
    const r = await buscarViaMangaDex("Completa");
    expect(r.total).toBe(120);
    expect(r.aprox).toBe(false);
  });

  it("obra em lançamento busca o total pelo feed (aproximado)", async () => {
    filaManga.push({
      data: [
        {
          id: "y",
          attributes: { title: { en: "Lançando" }, lastChapter: null, status: "ongoing" },
          relationships: [],
        },
      ],
    });
    filaManga.push({ data: [{ attributes: { chapter: "87" } }] });
    const r = await buscarViaMangaDex("Lançando");
    expect(r.titulo).toBe("Lançando");
    expect(r.total).toBe(87);
    expect(r.aprox).toBe(true);
  });

  it("sem nenhum resultado, devolve null", async () => {
    filaManga.push({ data: [] });
    expect(await buscarViaMangaDex("Não existe")).toBeNull();
  });

  it("obra em hiato usa o texto certo", async () => {
    filaManga.push({
      data: [
        {
          id: "z",
          attributes: { title: { en: "Pausada" }, lastChapter: null, status: "hiatus" },
          relationships: [],
        },
      ],
    });
    filaManga.push({ data: [] });
    const r = await buscarViaMangaDex("Pausada");
    expect(r.pub).toBe("pausada");
    expect(r.estadoTxt).toBe("em hiato");
  });
});

// buscarCapitulos cruza MangaDex e AniList: só confia na contagem quando
// o título achado bate com o que foi buscado, e só preenche sozinho
// quando as fontes concordam — caso contrário devolve null/"incerto"
// para o formulário deixar em branco em vez de arriscar um número errado.
const mdManga = (titulo, lastChapter) => ({
  data: [
    {
      id: "m1",
      attributes: { title: { en: titulo }, lastChapter: String(lastChapter), status: "completed" },
      relationships: [],
    },
  ],
});
const alManga = (titulo, chapters) => ({
  data: {
    Media: {
      title: { english: titulo, romaji: titulo },
      chapters,
      status: "FINISHED",
      coverImage: null,
    },
  },
});

describe("buscarCapitulos: cruza MangaDex e AniList", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
  });

  it("as duas fontes concordam: preenche com confiança", async () => {
    filaManga.push(mdManga("Solo Leveling", 179));
    filaAniList.push(alManga("Solo Leveling", 179));
    const r = await buscarCapitulos("Solo Leveling");
    expect(r.total).toBe(179);
    expect(r.incerto).toBeFalsy();
  });

  it("as fontes discordam: devolve incerto, sem preencher um total sozinho", async () => {
    filaManga.push(mdManga("One Piece", 1050));
    filaAniList.push(alManga("One Piece", 1120));
    const r = await buscarCapitulos("One Piece");
    expect(r.incerto).toBe(true);
    expect(r.total).toBe(0);
    expect(r.opcoes.sort()).toEqual([1050, 1120]);
  });

  it("só uma fonte acha o título certo: usa só essa", async () => {
    filaManga.push(mdManga("Vinland Saga", 210));
    filaAniList.push(alManga("Um Anime Bem Diferente", 12));
    const r = await buscarCapitulos("Vinland Saga");
    expect(r.total).toBe(210);
  });

  it("nenhuma fonte confirma o título: devolve null (fica em branco)", async () => {
    filaManga.push(mdManga("Algo Parecido Mas Não É", 300));
    filaAniList.push(alManga("Outra Coisa Completamente Diferente", 5));
    const r = await buscarCapitulos("Nome Buscado");
    expect(r).toBeNull();
  });
});

// ---------- A camada do meio: o catálogo compartilhado ----------
// Entre o cache do aparelho e a rede. O que outra pessoa já procurou e
// escolheu está na `midias`; a conferida de novidades roda todo dia, uma
// busca por obra em leitura, e o mesmo mangá popular está na estante de
// muita gente.
const doCatalogo = (extra = {}) => ({
  data: [
    { id: "uuid-1", titulo: "Berserk", total: 374, pub: "finalizada", capa_url: "c.jpg", ...extra },
  ],
  error: null,
});

describe("o catálogo compartilhado entra antes da rede", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    global.fetch.mockClear();
    rpc.mockClear();
    rpc.mockResolvedValue({ data: [], error: null });
  });

  it.each([false, true])(
    "ignora contagem antiga guardada antes da proteção (capa: %s)",
    async (precisaCapa) => {
      guardarBusca("Berserk", "manga", precisaCapa ? "capa" : 0, {
        titulo: "Berserk",
        total: 99999,
        capa: "antiga.jpg",
        doCatalogo: true,
      });
      rpc.mockResolvedValue(doCatalogo());
      const r = await buscarCapitulos("Berserk", "manga", precisaCapa);
      expect(r.total).not.toBe(99999);
      expect(rpc).toHaveBeenCalled();
    }
  );

  it("achou no catálogo: nem sai para a rede", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.total).toBe(374);
    expect(r.doCatalogo).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("a linha do catálogo vira o mesmo formato que a rede devolveria", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const r = await buscarCapitulos("Berserk", "manga");
    expect(r).toMatchObject({
      titulo: "Berserk",
      total: 374,
      aprox: false,
      pub: "finalizada",
      capa: "c.jpg",
      estadoTxt: "finalizada",
    });
  });

  // O texto do estado depende do TIPO, e é por isso que ele não vem do
  // banco: a mesma situação se diz "finalizada" em mangá e "finalizado"
  // em anime.
  it("o texto do estado é o do tipo pedido, não o do catálogo", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const r = await buscarCapitulos("Berserk", "anime");
    expect(r.estadoTxt).toBe("finalizado");
  });

  it("pergunta pelo termo normalizado, com o tipo junto", async () => {
    await buscarCapitulos("  Solo  Leveling! ", "anime");
    expect(rpc).toHaveBeenCalledWith("busca_em_cache", {
      p_termo: "solo leveling",
      p_tipo: "anime",
    });
  });

  // O motivo desta busca existir é o NÚMERO. Uma linha sem total
  // guardado responderia "sem contagem" quando a fonte externa saberia
  // dizer — então ela não serve, e a rede acontece como sempre.
  it("linha sem total não serve: a busca segue para a rede", async () => {
    rpc.mockResolvedValue(doCatalogo({ total: 0 }));
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push(alManga("Berserk", 374));

    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.doCatalogo).toBeFalsy();
    expect(r.total).toBe(374);
    expect(chamouMangaDex()).toBe(true);
  });

  // ---------- o beco sem saída da capa ----------
  // Relatado pelo dono depois de importar 700 obras: parte entrou sem
  // capa, e o botão que existe para resolver isso ("buscar contagem E
  // capa") não resolvia. A causa é aqui: uma linha do catálogo com
  // número e SEM `capa_url` era aceita, e aceitar ENCERRA a busca — o
  // resultado volta sem capa e a rede nunca acontece. Apertar de novo
  // dava a mesma resposta, para sempre.
  it("linha sem capa não serve para quem quer capa: segue para a rede", async () => {
    rpc.mockResolvedValue(doCatalogo({ capa_url: null }));
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push({
      data: {
        Media: {
          title: { english: "Berserk", romaji: "Berserk" },
          chapters: 374,
          status: "FINISHED",
          coverImage: { large: "https://s4.anilist.co/berserk.jpg" },
        },
      },
    });

    const r = await buscarCapitulos("Berserk", "manga", true);
    expect(r.capa, "a capa continuou vindo vazia").toBe("https://s4.anilist.co/berserk.jpg");
    expect(chamouMangaDex()).toBe(true);
  });

  // A outra metade, e é ela que protege o app: quem chama sem pedir capa
  // é a conferida diária de capítulos, uma busca por obra em leitura. Se
  // ela passasse a ignorar o catálogo, uma estante de 700 obras viraria
  // centenas de requisições por dia — que é exatamente o que o catálogo
  // existe para evitar.
  it("sem pedir capa, a linha sem capa continua servindo (e a rede não acontece)", async () => {
    rpc.mockResolvedValue(doCatalogo({ capa_url: null }));
    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.total).toBe(374);
    expect(r.doCatalogo).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("com capa guardada, pedir capa continua atendido pelo catálogo", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const r = await buscarCapitulos("Berserk", "manga", true);
    expect(r.capa).toBe("c.jpg");
    expect(global.fetch).not.toHaveBeenCalled();
  });

  // As duas buscas guardam sob chaves DIFERENTES. Sem isso, a conferida
  // diária guardaria um resultado sem capa e o botão do formulário
  // receberia essa resposta de volta sem nunca ir à rede — o mesmo beco,
  // uma camada acima.
  it("a busca com capa não recebe o cache da busca sem capa", async () => {
    rpc.mockResolvedValue(doCatalogo({ capa_url: null }));
    await buscarCapitulos("Berserk", "manga");
    expect(global.fetch).not.toHaveBeenCalled();

    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push({
      data: {
        Media: {
          title: { english: "Berserk", romaji: "Berserk" },
          chapters: 374,
          status: "FINISHED",
          coverImage: { large: "https://s4.anilist.co/berserk.jpg" },
        },
      },
    });
    const r = await buscarCapitulos("Berserk", "manga", true);
    expect(r.capa).toBe("https://s4.anilist.co/berserk.jpg");
  });

  // ---------- o envenenamento do cache ----------
  // Qualquer conta escreve no cache (`registrar_busca`). Uma que apontasse
  // "berserk" para outra obra fazia a conferida diária de TODO MUNDO ler
  // o total da obra errada — a resposta da rede passava pelo
  // `tituloConfiavel`, a do catálogo não passava.
  it("linha do catálogo de OUTRA obra é ignorada: a busca segue para a rede", async () => {
    rpc.mockResolvedValue(doCatalogo({ titulo: "Uma Obra Completamente Diferente", total: 99999 }));
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push(alManga("Berserk", 374));

    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.total, "o total da obra errada chegou à conferida").toBe(374);
    expect(r.doCatalogo).toBeFalsy();
    expect(chamouMangaDex()).toBe(true);
  });

  // Defesa adicional para uma resposta antiga/permissiva: o servidor novo
  // já filtra, mas o leitor continua pulando uma linha sem relação.
  it("a linha envenenada na frente não esconde a certa logo atrás", async () => {
    rpc.mockResolvedValue({
      data: [
        { id: "uuid-x", titulo: "Outra Obra", total: 99999, pub: "lancamento", capa_url: "x.jpg" },
        { id: "uuid-1", titulo: "Berserk", total: 374, pub: "finalizada", capa_url: "c.jpg" },
      ],
      error: null,
    });
    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.total).toBe(374);
    expect(r.doCatalogo).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("o título alternativo também confere (o cache continua útil)", async () => {
    rpc.mockResolvedValue(
      doCatalogo({ titulo: "Kenpuu Denki Berserk", titulo_alt: ["Berserk"], total: 374 })
    );
    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.total).toBe(374);
    expect(r.doCatalogo).toBe(true);
  });

  it("catálogo vazio: a busca de sempre acontece", async () => {
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push(alManga("Berserk", 374));

    const r = await buscarCapitulos("Berserk", "manga");
    expect(r.total).toBe(374);
    expect(chamouMangaDex()).toBe(true);
  });

  // Ver o comentário em lerDoCatalogo: o catálogo guarda a obra que as
  // pessoas ESCOLHERAM, uma só. Servir isso como "as sugestões"
  // esconderia justamente a spin-off que alguém foi procurar.
  it("a lista de sugestões NÃO passa pelo catálogo", async () => {
    rpc.mockResolvedValue(doCatalogo());
    filaManga.push({ data: [] });

    await buscarSugestoes("Berserk", "manga", 5);
    expect(rpc).not.toHaveBeenCalled();
  });
});

// A busca era toda de mangá, para os seis tipos. Procurar um ANIME
// devolvia a contagem de CAPÍTULOS do mangá dele e gravava esse número
// como total de episódios: "Attack on Titan" virava 139 episódios em vez
// de 87. Cada tipo agora diz onde procurar e qual campo é o total dele.
const alMedia = (titulo, campos) => ({
  data: {
    Media: {
      title: { english: titulo, romaji: titulo },
      status: "FINISHED",
      coverImage: null,
      ...campos,
    },
  },
});
const alPagina = (itens) => ({
  data: {
    Page: {
      media: itens.map((i, n) => ({
        id: n + 1,
        title: { english: i.titulo, romaji: i.titulo },
        status: "RELEASING",
        coverImage: { large: "capa.jpg" },
        startDate: { year: 2013 },
        ...i,
      })),
    },
  },
});

describe("busca por tipo de obra", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  it("anime usa episodes, não a contagem de capítulos do mangá", async () => {
    filaAniList.push(alMedia("Attack on Titan", { episodes: 87, chapters: 139 }));
    const r = await buscarCapitulos("Attack on Titan", "anime");
    expect(r.total).toBe(87);
  });

  it("mangá continua usando chapters", async () => {
    filaManga.push(mdManga("Attack on Titan", 139));
    filaAniList.push(alMedia("Attack on Titan", { episodes: 87, chapters: 139 }));
    const r = await buscarCapitulos("Attack on Titan", "manga");
    expect(r.total).toBe(139);
  });

  it("filme usa a duração em minutos, porque é o que a coluna guarda", async () => {
    filaAniList.push(alMedia("Your Name", { episodes: 1, duration: 106 }));
    const r = await buscarCapitulos("Your Name", "filme");
    expect(r.total).toBe(106);
  });

  it("fora do mangá não chama o MangaDex, que só tem mangá", async () => {
    filaAniList.push(alMedia("Frieren", { episodes: 28 }));
    await buscarCapitulos("Frieren", "anime");
    expect(chamouMangaDex()).toBe(false);
    expect(corpos[0].variables.t).toBe("ANIME");
  });

  it("sem segunda fonte para cruzar, o título ainda precisa bater", async () => {
    filaAniList.push(alMedia("Um Anime Totalmente Outro", { episodes: 12 }));
    expect(await buscarCapitulos("Nome Buscado", "anime")).toBeNull();
  });

  it("temporada anunciada e ainda não exibida conta como lançamento", async () => {
    filaAniList.push(alMedia("Vinland Saga", { episodes: 24, status: "NOT_YET_RELEASED" }));
    const r = await buscarCapitulos("Vinland Saga", "anime");
    expect(r.pub).toBe("lancamento"); // pub_status só aceita três valores
    expect(r.estadoTxt).toBe("no ar");
  });

  it("tipo desconhecido cai em mangá, como o resto do app", async () => {
    expect(fonteDe("coisa-nova")).toEqual(fonteDe("manga"));
  });

  it("a rede caindo devolve null em vez de estourar no formulário", async () => {
    global.fetch.mockRejectedValueOnce(new Error("sem rede"));
    expect(await buscarCapitulos("Frieren", "anime")).toBeNull();
  });
});

describe("sugestões enquanto digita", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  it("anime busca no AniList, com o total em episódios", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren", episodes: 28, chapters: 139 }]));
    const r = await buscarSugestoes("Frieren", "anime");
    expect(chamouMangaDex()).toBe(false);
    expect(r[0]).toMatchObject({ titulo: "Frieren", total: 28, pub: "lancamento", ano: 2013 });
  });

  it("mangá continua no MangaDex", async () => {
    filaManga.push({
      data: [
        {
          id: "m",
          attributes: {
            title: { en: "Berserk" },
            lastChapter: "374",
            status: "hiatus",
            year: 1989,
          },
          relationships: [],
        },
      ],
    });
    const r = await buscarSugestoes("Berserk", "manga");
    expect(chamouMangaDex()).toBe(true);
    expect(r[0]).toMatchObject({ titulo: "Berserk", total: 374, pub: "pausada" });
  });

  // ---------- mangá era o ÚNICO tipo sem plano B ----------
  // O TMDB, quando não achava nada, caía para o AniList. O MangaDex
  // retornava direto, sem cair para lugar nenhum. E
  // `sugestoesViaMangaDex` devolve `[]` tanto para "não achei" quanto
  // para "os proxies falharam" — ele engole a exceção de propósito.
  //
  // Ou seja: uma instabilidade do MangaDex deixava sem sugestão nenhuma
  // justamente o tipo mais usado do app, com o AniList ao lado sabendo
  // responder.
  it("MangaDex fora do ar cai para o AniList, em vez de ficar sem nada", async () => {
    filaManga.push(null); // o proxy falhou: a função engole e devolve []
    filaAniList.push(alPagina([{ titulo: "Berserk", chapters: 374 }]));

    const r = await buscarSugestoes("Berserk", "manga");

    expect(chamouMangaDex()).toBe(true); // tentou o preferido primeiro
    expect(r[0]).toMatchObject({ titulo: "Berserk", total: 374 });
  });

  // A ordem não pode inverter: o MangaDex casa melhor com o que se
  // digita em manhwa/manhua e traz a contagem de capítulos de verdade.
  it("com resposta do MangaDex, o AniList nem é chamado", async () => {
    filaManga.push({
      data: [
        {
          id: "m",
          attributes: { title: { en: "Berserk" }, lastChapter: "374", status: "ongoing" },
          relationships: [],
        },
      ],
    });
    const r = await buscarSugestoes("Berserk", "manga");
    expect(r[0]).toMatchObject({ titulo: "Berserk", total: 374 });
    expect(filaAniList).toHaveLength(0); // nada foi consumido da fila do AniList
  });

  it("nome curto demais não vai à rede, em nenhum tipo", async () => {
    expect(await buscarSugestoes("ab", "anime")).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("AniList fora do ar devolve lista vazia, não erro", async () => {
    global.fetch.mockRejectedValueOnce(new Error("caiu"));
    expect(await buscarSugestoes("Frieren", "anime")).toEqual([]);
  });
});

// A resposta de busca do MangaDex sempre trouxe sinopse, gêneros,
// títulos alternativos e os ids do AniList/MAL/MangaUpdates — o app lia
// quatro campos e jogava o resto fora. Ler o que já chegou não custa
// requisição nenhuma.
describe("sugestões de mangá: o metadado que já vinha na resposta", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  const completo = {
    id: "a1c7c817-4e59-43b7-9365-09675a149a6f",
    attributes: {
      title: { en: "Chainsaw Man" },
      altTitles: [{ ja: "チェンソーマン" }],
      description: { "pt-br": "Denji quer uma vida simples.", en: "Denji wants a simple life." },
      links: { al: "105778", mal: "116778" },
      tags: [
        { attributes: { name: { en: "Action" }, group: "genre" } },
        { attributes: { name: { en: "Demons" }, group: "theme" } },
      ],
      lastChapter: "97",
      status: "completed",
      year: 2018,
      contentRating: "safe",
    },
    relationships: [],
  };

  it("traz sinopse, gêneros, alternativos e ids sem uma requisição a mais", async () => {
    filaManga.push({ data: [completo] });
    const r = await buscarSugestoes("Chainsaw Man", "manga");

    // A afirmação aqui é "o metadado veio na MESMA resposta", e não "só
    // houve uma requisição no total": a busca de mangá agora pergunta
    // também ao AniList, em paralelo. Contar o total confundia as duas
    // coisas — o que precisa continuar valendo é que não há uma SEGUNDA
    // ida ao MangaDex só para buscar sinopse, gêneros e ids.
    const idasAoMangaDex = invoke.mock.calls.filter(([fn]) => fn === "buscar-mangadex");
    expect(idasAoMangaDex).toHaveLength(1);
    expect(r[0]).toMatchObject({
      titulo: "Chainsaw Man",
      total: 97,
      pub: "finalizada",
      ano: 2018,
      sinopse: "Denji quer uma vida simples.",
      generos: ["Action"],
      altTitles: ["チェンソーマン"],
      adulto: false,
      ids: { mangadex: "a1c7c817-4e59-43b7-9365-09675a149a6f", anilist: "105778", mal: "116778" },
    });
  });

  it("obra sem metadado nenhum continua virando sugestão", async () => {
    filaManga.push({
      data: [
        {
          id: "x",
          attributes: { title: { en: "Obra Crua" }, lastChapter: "10", status: "ongoing" },
          relationships: [],
        },
      ],
    });
    const r = await buscarSugestoes("Obra Crua", "manga");

    expect(r[0]).toMatchObject({
      titulo: "Obra Crua",
      total: 10,
      sinopse: "",
      generos: [],
      ano: null,
    });
    expect(r[0].ids).toEqual({ mangadex: "x" });
  });

  // O modo de falha que o catch genérico desta função esconde: um campo
  // estranho estourando no meio do .map() derrubaria a lista INTEIRA
  // para [], e a pessoa veria "sem sugestões" sem nunca saber por quê.
  it("item quebrado no meio da lista não leva os outros junto", async () => {
    filaManga.push({
      data: [
        completo,
        { id: "y" },
        { id: "z", attributes: { title: { en: "Terceira" } }, relationships: [] },
      ],
    });
    const r = await buscarSugestoes("Chainsaw Man", "manga");

    expect(r).toHaveLength(3);
    expect(r[0].titulo).toBe("Chainsaw Man");
    expect(r[2].titulo).toBe("Terceira");
  });

  // Esta asserção era `r[0].adulto === true`: a marcação chegava até
  // aqui e ninguém a usava. Hoje ela é usada — o `buscarSugestoes`
  // descarta o item —, então o que se cobra mudou de "vem marcado" para
  // "não vem". Que a MARCAÇÃO continua sendo lida certo é assunto do
  // lib/catalogo.test.js, que testa `doMangaDex` e `doAniList` campo a
  // campo; aqui só interessa o que sai para a tela.
  it("item de classificação adulta não sai na lista", async () => {
    filaManga.push({
      data: [
        { ...completo, attributes: { ...completo.attributes, contentRating: "pornographic" } },
      ],
    });
    const r = await buscarSugestoes("Chainsaw Man", "manga");
    expect(r).toEqual([]);
  });
});

// O AniList cobra por requisição, não por campo — mas cobra em bytes.
// A lista de sugestões pede 5 mídias por tecla-pausa; o caminho de
// contagem pede uma. Uma lista de campos compartilhada faria o
// formulário arrastar cinco vezes o peso que a contagem precisa.
describe("as duas listas de campos do AniList", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  const query = () => corpos[corpos.length - 1].query;

  it("a contagem continua pedindo só o que usa", async () => {
    filaAniList.push(alMedia("Frieren", { episodes: 28 }));
    await buscarCapitulos("Frieren", "anime");

    expect(query()).toContain("chapters episodes duration");
    expect(query()).not.toContain("description");
    expect(query()).not.toContain("genres");
    expect(query()).not.toContain("averageScore");
  });

  it("a sugestão pede o que ajuda a escolher — e nada da ficha completa", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren", episodes: 28 }]));
    await buscarSugestoes("Frieren", "anime");

    expect(query()).toContain("description");
    expect(query()).toContain("genres");
    expect(query()).toContain("idMal");

    // O peso que fica para a página da obra (B1): pedir isto por tecla
    // digitada seria pagar cinco fichas completas para escolher uma.
    expect(query()).not.toContain("recommendations");
    expect(query()).not.toContain("relations");
    expect(query()).not.toContain("staff");
    expect(query()).not.toContain("bannerImage");
  });

  it("continua sendo UMA requisição, como antes", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren", episodes: 28 }]));
    await buscarSugestoes("Frieren", "anime");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

describe("sugestões de anime: o metadado do AniList", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  it("traz sinopse limpa, gêneros, ids e a nota na escala da estante", async () => {
    filaAniList.push(
      alPagina([
        {
          titulo: "Frieren",
          episodes: 28,
          idMal: 52991,
          title: { english: "Frieren", romaji: "Sousou no Frieren", native: "葬送のフリーレン" },
          description: "A elfa segue viagem.<br><i>Baseado no mangá.</i>",
          genres: ["Adventure", "Drama", "Fantasy"],
          seasonYear: 2023,
          season: "FALL",
          averageScore: 89,
          isAdult: false,
        },
      ])
    );

    const r = await buscarSugestoes("Frieren", "anime");
    expect(r[0]).toMatchObject({
      titulo: "Frieren",
      total: 28,
      ano: 2023,
      sinopse: "A elfa segue viagem.\nBaseado no mangá.",
      generos: ["Adventure", "Drama", "Fantasy"],
      adulto: false,
      ids: { anilist: "1", mal: "52991" },
    });
    // 89/100 no AniList vira 8.9/10, a mesma escala das estrelas
    expect(r[0].nota).toBeCloseTo(8.9);
    expect(r[0].altTitles).toContain("Sousou no Frieren");
  });

  it("obra sem nota não inventa zero", async () => {
    filaAniList.push(alPagina([{ titulo: "Obra Nova", episodes: 0, averageScore: null }]));
    const r = await buscarSugestoes("Obra Nova", "anime");
    expect(r[0].nota).toBe(null);
  });

  it("mangá sem temporada cai no ano de início", async () => {
    // `season`/`seasonYear` são conceitos de anime: em mangá vêm nulos,
    // e o ano tem que sair do startDate ou a sugestão fica sem data.
    filaAniList.push(
      alPagina([{ titulo: "Berserk", chapters: 374, seasonYear: null, startDate: { year: 1989 } }])
    );
    const r = await buscarSugestoes("Berserk", "livro");
    expect(r[0].ano).toBe(1989);
  });
});

// O 429 era indistinguível de "não achei": a lista sumia, a pessoa
// apagava uma letra e digitava de novo, e cada tentativa empurrava o
// limite mais para frente. O app pedia mais justamente quando devia
// pedir menos.
//
// O relógio é controlado no teste (Date.now) porque o porteiro é estado
// de módulo: sem isso, um 429 aqui deixaria os testes seguintes barrados
// por um minuto de relógio de verdade.
describe("429 do AniList", () => {
  // Âncora no PASSADO de propósito. Com uma data futura, a pausa que
  // estes testes gravam continuaria valendo depois do mockRestore — o
  // porteiro é estado de módulo, e os testes seguintes começariam todos
  // barrados. Levou dois testes vermelhos para aparecer.
  const T0 = Date.parse("2020-01-01T00:00:00Z");
  let relogio;
  let rodada = 0;

  const resposta429 = (retryAfter) => ({
    ok: false,
    status: 429,
    headers: { get: (h) => (h === "Retry-After" ? retryAfter : null) },
  });

  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
    // cada teste começa dez minutos depois do anterior: mais que o teto
    // do porteiro, então todos começam com o caminho livre
    rodada += 1;
    relogio = vi.spyOn(Date, "now").mockReturnValue(T0 + rodada * 600000);
  });
  afterEach(() => relogio.mockRestore());

  it("não derruba a tela: devolve lista vazia, como qualquer outra falha", async () => {
    const agora = Date.now();
    global.fetch.mockResolvedValueOnce(resposta429("30"));
    expect(await buscarSugestoes("Frieren", "anime")).toEqual([]);
    expect(esperaDoAniList()).toBe(30);

    relogio.mockReturnValue(agora + 30000);
    expect(esperaDoAniList()).toBe(0);
  });

  it("durante a pausa, nem sai da máquina", async () => {
    global.fetch.mockResolvedValueOnce(resposta429("30"));
    await buscarSugestoes("Frieren", "anime");
    expect(global.fetch).toHaveBeenCalledTimes(1);

    // insistir é o que empurra o limite para frente — estas três não
    // podem virar requisição
    filaAniList.push(alPagina([{ titulo: "Frieren" }]));
    await buscarSugestoes("Frieren", "anime");
    await buscarSugestoes("Frieren s", "anime");
    await buscarSugestoes("Frieren so", "anime");
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  // A pausa não pode virar "o piso apertou demais": a consulta por
  // gênero tenta de novo sem o piso quando a lista volta vazia, e
  // insistir DURANTE o castigo é o que empurra o limite para frente.
  it("a recomendação por gênero não insiste durante a pausa", async () => {
    global.fetch.mockResolvedValueOnce(resposta429("30"));
    await expect(popularesPorGenero("Fantasy", "manga", 12)).resolves.toEqual([]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("sem Retry-After espera a janela do AniList", async () => {
    global.fetch.mockResolvedValueOnce(resposta429(null));
    await buscarSugestoes("Frieren", "anime");
    expect(esperaDoAniList()).toBe(60);
  });

  it("volta a atender sozinho quando o tempo passa", async () => {
    const agora = Date.now();
    global.fetch.mockResolvedValueOnce(resposta429("30"));
    await buscarSugestoes("Frieren", "anime");

    relogio.mockReturnValue(agora + 31000);
    filaAniList.push(alPagina([{ titulo: "Frieren", episodes: 28 }]));
    const r = await buscarSugestoes("Frieren", "anime");
    expect(r[0]).toMatchObject({ titulo: "Frieren", total: 28 });
  });

  // O caminho do botão 🔎 não pode dizer "não encontrei essa obra"
  // quando o que houve foi limite — é mentira, e faz tentar de novo.
  it("a busca do botão trata como falha, não como obra inexistente", async () => {
    global.fetch.mockResolvedValueOnce(resposta429("45"));
    expect(await buscarCapitulos("Frieren", "anime")).toBeNull();
    expect(esperaDoAniList()).toBe(45);
  });

  it("o MangaDex continua atendendo com o AniList barrado", async () => {
    global.fetch.mockResolvedValueOnce(resposta429("60"));
    await buscarSugestoes("Frieren", "anime");

    filaManga.push({
      data: [
        {
          id: "m",
          attributes: { title: { en: "Berserk" }, lastChapter: "374", status: "hiatus" },
          relationships: [],
        },
      ],
    });
    const r = await buscarSugestoes("Berserk", "manga");
    expect(r[0]).toMatchObject({ titulo: "Berserk", total: 374 });
  });
});

// A MangaUpdates entra como terceira fonte para mangá. Ela é catálogo,
// não hospedagem, e por isso acerta onde as outras duas erram por motivo
// estrutural: o MangaDex só conhece o que subiram lá (uma obra no
// capítulo 112 aparecia como 76) e o AniList deixa `chapters` vazio até
// a obra terminar.
//
// A chamada vai por Edge Function porque a api.mangaupdates.com não
// manda Access-Control-Allow-Origin — conferido no navegador, na origem
// do site publicado.
//
// Este objeto é a resposta REAL da série 35590700362.
const MU_REAL = {
  title: "The Knight Only Lives Today",
  type: "Manhwa",
  latest_chapter: 108,
  completed: false,
  status: "112 Chapters + Prologue (On Hiatus)\n\nS1: 112 Chapters (1 ~112)\nS2: TBA",
  image: null,
};

describe("MangaUpdates como terceira fonte", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
    rotearInvoke(); // padrão: só o MangaDex responde, e pela fila
  });

  it("vence o MangaDex quando acha a obra certa", async () => {
    soMangaUpdates({ data: MU_REAL, error: null });
    filaManga.push(mdManga("The Knight Only Lives Today", 76));
    filaAniList.push(alManga("The Knight Only Lives Today", 0));

    const r = await buscarCapitulos("The Knight Only Lives Today", "manga");
    expect(r.total).toBe(112); // e não 76
    expect(r.pub).toBe("pausada"); // o hiato vem junto
  });

  // é a fonte melhor, mas não é imune: título errado continua errado
  it("título que não bate é descartado, e as outras seguem", async () => {
    soMangaUpdates({ data: { ...MU_REAL, title: "Outra Obra Qualquer" }, error: null });
    filaManga.push(mdManga("Vinland Saga", 210));
    filaAniList.push(alManga("Vinland Saga", 210));

    expect((await buscarCapitulos("Vinland Saga", "manga")).total).toBe(210);
  });

  it("Edge Function ausente não quebra nada", async () => {
    soMangaUpdates({ data: null, error: { message: "Function not found" } });
    filaManga.push(mdManga("Solo Leveling", 179));
    filaAniList.push(alManga("Solo Leveling", 179));

    expect((await buscarCapitulos("Solo Leveling", "manga")).total).toBe(179);
  });

  it("resposta sem contagem nenhuma é ignorada", async () => {
    soMangaUpdates({ data: { ...MU_REAL, latest_chapter: null, status: "Ongoing" }, error: null });
    filaManga.push(mdManga("Solo Leveling", 179));
    filaAniList.push(alManga("Solo Leveling", 179));

    expect((await buscarCapitulos("Solo Leveling", "manga")).total).toBe(179);
  });

  // o catálogo é de obra escrita: anime não passa por lá
  it("anime não chama a MangaUpdates", async () => {
    soMangaUpdates({ data: MU_REAL, error: null });
    filaAniList.push(alMedia("Frieren", { episodes: 28 }));

    const r = await buscarCapitulos("Frieren", "anime");
    expect(r.total).toBe(28);
    expect(invoke).not.toHaveBeenCalled();
  });
});

// O mapa de volumes vem da rota /aggregate do MangaDex. Formato
// confirmado numa consulta real; os capítulos vêm em ordem DECRESCENTE.
const mdBusca = (...titulos) => ({
  data: titulos.map((t, i) => ({ id: "id" + i, attributes: { title: { en: t } } })),
});
const mdAgg = (volumes) => ({ volumes });

describe("buscarVolumes: o mapa pronto do MangaDex", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    global.fetch.mockClear();
    rotearInvoke();
  });

  it("acha a obra e devolve o mapa", async () => {
    filaManga.push(mdBusca("Berserk"));
    filaManga.push(mdAgg({ 1: { chapters: { 3: {}, 2: {}, 1: {} } } }));
    const r = await buscarVolumes("Berserk");
    expect(r.titulo).toBe("Berserk");
    expect(r.mapa).toEqual([{ v: 1, de: 1, ate: 3 }]);
  });

  // numa consulta real, "Mob Psycho 100" devolveu em PRIMEIRO lugar o
  // "Mob Psycho 100 Official Fanbook." — daí pedir 5 e escolher
  it("pula o resultado cujo título não bate e usa o certo", async () => {
    filaManga.push(mdBusca("Mob Psycho 100 Official Fanbook.", "Mob Psycho 100"));
    filaManga.push(mdAgg({ 1: { chapters: { 2: {}, 1: {} } } }));
    const r = await buscarVolumes("Mob Psycho 100");
    expect(r.titulo).toBe("Mob Psycho 100");
  });

  it("nenhum título confiável devolve null", async () => {
    filaManga.push(mdBusca("Outra Coisa Bem Diferente"));
    expect(await buscarVolumes("Berserk")).toBeNull();
  });

  // obra sem volume atribuído: a API devolve [] em vez de {}
  it("aggregate vazio devolve null, não mapa vazio", async () => {
    filaManga.push(mdBusca("Berserk"));
    filaManga.push(mdAgg([]));
    expect(await buscarVolumes("Berserk")).toBeNull();
  });

  it("nome curto nem vai à rede", async () => {
    expect(await buscarVolumes("ab")).toBeNull();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("rede caindo devolve null em vez de estourar", async () => {
    global.fetch.mockRejectedValueOnce(new Error("sem rede"));
    expect(await buscarVolumes("Berserk")).toBeNull();
  });
});

// ---------- TMDB: a fonte de série, dorama e filme ----------
// Esses três caíam no AniList, que é catálogo de animação japonesa — o
// formulário tinha uma mensagem de desculpa no lugar de uma busca.
describe("TMDB entra para série, dorama e filme", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
    rotearInvoke();
  });

  const soTmdb = (dados) => {
    respostaTmdb = { data: dados };
  };

  const FRIENDS = {
    midia: "tv",
    id: 1668,
    name: "Friends",
    status: "Ended",
    poster_path: "/f.jpg",
    first_air_date: "1994-09-22",
    number_of_episodes: 228,
    overview: "Seis jovens.",
    seasons: [
      { season_number: 0, episode_count: 39 },
      { season_number: 1, episode_count: 24 },
      { season_number: 2, episode_count: 24 },
    ],
    external_ids: { imdb_id: "tt0108778" },
    resultados: [],
  };

  it("série procura no TMDB, não no AniList", async () => {
    soTmdb(FRIENDS);
    const r = await buscarCapitulos("Friends", "serie");

    expect(invoke).toHaveBeenCalledWith("buscar-tmdb", {
      body: { nome: "Friends", tipo: "serie" },
    });
    expect(r).toMatchObject({ titulo: "Friends", total: 228, pub: "finalizada" });
    expect(global.fetch).not.toHaveBeenCalled(); // nem encostou no AniList
  });

  // O que o AniList não tem de jeito nenhum, e que o mangá já tinha.
  it("a série vem com o mapa de temporadas pronto", async () => {
    soTmdb(FRIENDS);
    const r = await buscarCapitulos("Friends", "serie");
    expect(r.temporadas).toEqual([
      { v: 1, de: 1, ate: 24 },
      { v: 2, de: 25, ate: 48 },
    ]);
  });

  it("filme usa a duração em minutos", async () => {
    soTmdb({
      midia: "movie",
      id: 157336,
      title: "Interestelar",
      runtime: 169,
      status: "Released",
      release_date: "2014-11-05",
      imdb_id: "tt0816692",
      resultados: [],
    });
    const r = await buscarCapitulos("Interestelar", "filme");
    expect(r).toMatchObject({ titulo: "Interestelar", total: 169 });
  });

  // ANIME continua no AniList de propósito: ele conhece temporada,
  // formato e o mangá de origem; o TMDB mistura anime com série
  // ocidental de um jeito que atrapalharia a contagem.
  it("anime NÃO vai para o TMDB", async () => {
    filaAniList.push(alMedia("Frieren", { episodes: 28 }));
    await buscarCapitulos("Frieren", "anime");
    expect(invoke).not.toHaveBeenCalledWith("buscar-tmdb", expect.anything());
  });

  it("mangá também não", async () => {
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push(alManga("Berserk", 374));
    await buscarCapitulos("Berserk", "manga");
    expect(invoke).not.toHaveBeenCalledWith("buscar-tmdb", expect.anything());
  });

  // Sem a chave cadastrada, a função responde { semChave: true }. Isso
  // não é erro: é fonte não configurada, e o app tem de seguir como
  // seguia antes de o TMDB existir.
  it("sem a chave, cai no AniList em silêncio", async () => {
    soTmdb({ semChave: true });
    filaAniList.push(alMedia("Breaking Bad", { episodes: 62 }));
    const r = await buscarCapitulos("Breaking Bad", "serie");
    expect(r).toMatchObject({ titulo: "Breaking Bad", total: 62 });
  });

  // ---------- "não pude perguntar" NÃO cai para o AniList ----------
  // Em 24/09 a função respondeu 401 (relógio atrasado no Firefox de um
  // amigo do dono) e "Mr. Robot" virou o anime de 2025 com o mesmo nome,
  // com a contagem dele no formulário e a resposta errada no cache.
  const statusDe = (status) => ({ data: null, error: { context: { status } } });

  it.each([
    ["401 (token recusado)", statusDe(401)],
    ["429 (limite da função)", statusDe(429)],
    ["500 (função quebrada)", statusDe(500)],
    ["queda de rede", { data: null, error: { context: new TypeError("Failed to fetch") } }],
    ["limite do TMDB", { data: { limite: true }, error: null }],
    ["erro do TMDB", { data: { erro: "tmdb fora" }, error: null }],
  ])("%s: a busca falha, e o AniList não responde por série", async (_n, resposta) => {
    respostaTmdb = resposta;
    filaAniList.push(alMedia("Mr. Robot", { episodes: 1 }));
    await expect(buscarCapitulos("Mr. Robot", "serie")).rejects.toThrow(/tmdb indisponível/);
    expect(corpos).toHaveLength(0);
  });

  it("a falha não fica no cache: a próxima busca pergunta de novo", async () => {
    respostaTmdb = statusDe(401);
    await expect(buscarCapitulos("Friends", "serie")).rejects.toThrow();
    soTmdb(FRIENDS);
    expect(await buscarCapitulos("Friends", "serie")).toMatchObject({ titulo: "Friends" });
  });

  it("função que lança também é falha, e não cai no AniList", async () => {
    invoke.mockRejectedValue(new Error("sem função"));
    filaAniList.push(alMedia("Breaking Bad", { episodes: 62 }));
    await expect(buscarCapitulos("Breaking Bad", "serie")).rejects.toThrow(/tmdb/);
  });

  // Perguntar de novo daria na mesma: aí o AniList continua tentando.
  it.each([
    ["não achou (vazio)", { data: { vazio: true }, error: null }],
    ["sem chave cadastrada", TMDB_SEM_CHAVE],
    ["função não publicada (404)", statusDe(404)],
  ])("%s: continua caindo no AniList", async (_n, resposta) => {
    respostaTmdb = resposta;
    filaAniList.push(alMedia("Breaking Bad", { episodes: 62 }));
    expect((await buscarCapitulos("Breaking Bad", "serie")).total).toBe(62);
  });

  // O tituloConfiavel continua valendo: se o TMDB devolver outra obra,
  // é melhor tentar o AniList do que gravar o número errado.
  it("título que não bate deixa o AniList tentar", async () => {
    soTmdb({ ...FRIENDS, name: "Outra Coisa Bem Diferente" });
    filaAniList.push(alMedia("Friends", { episodes: 236 }));
    const r = await buscarCapitulos("Friends", "serie");
    expect(r.total).toBe(236);
  });
});

describe("sugestões de série vêm do TMDB", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
    rotearInvoke();
  });

  const comLista = (resultados) => {
    respostaTmdb = { data: { midia: "tv", id: 1, name: "x", resultados } };
  };

  // A lista de série também não cai para o catálogo de anime quando o
  // TMDB não pôde responder: era de onde vinha o "Mr. Robot" de 2025.
  it("TMDB recusado (401): a lista falha, e o AniList não entra", async () => {
    respostaTmdb = { data: null, error: { context: { status: 401 } } };
    filaAniList.push(alMedia("Mr. Robot", { episodes: 1 }));
    await expect(buscarSugestoes("Mr. Robot", "serie")).rejects.toThrow(/tmdb indisponível/);
    expect(corpos).toHaveLength(0);
  });

  it("TMDB sem nada (vazio): a lista ainda pergunta ao AniList", async () => {
    respostaTmdb = { data: { vazio: true }, error: null };
    filaAniList.push(alPagina([{ titulo: "Frieren", episodes: 28 }]));
    const r = await buscarSugestoes("Frieren", "serie");
    expect(corpos).toHaveLength(1);
    expect(r[0]).toMatchObject({ titulo: "Frieren" });
  });

  it("a lista sai da MESMA resposta da busca, sem requisição a mais", async () => {
    comLista([
      {
        id: 1668,
        name: "Friends",
        overview: "Seis jovens.",
        poster_path: "/f.jpg",
        first_air_date: "1994-09-22",
      },
      {
        id: 2,
        name: "Friends from College",
        overview: "Outra.",
        poster_path: null,
        first_air_date: "2017-07-14",
      },
    ]);

    const r = await buscarSugestoes("Friends", "serie");
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ titulo: "Friends", ano: 1994, sinopse: "Seis jovens." });
    expect(r[0].capa).toBe("https://image.tmdb.org/t/p/w500/f.jpg");
  });

  // A busca do TMDB não traz contagem — ela só existe no detalhe, um por
  // obra. É o mesmo caso do mangá em lançamento: escolher a sugestão
  // dispara a busca do número.
  it("a sugestão vem sem contagem, para o toque completar", async () => {
    comLista([
      { id: 1, name: "Friends", overview: "", poster_path: null, first_air_date: "1994-09-22" },
    ]);
    expect((await buscarSugestoes("Friends", "serie"))[0].total).toBe(0);
  });

  it("o id do TMDB já vem no formato do catálogo", async () => {
    comLista([
      { id: 1668, name: "Friends", overview: "", poster_path: null, first_air_date: "1994-09-22" },
    ]);
    expect((await buscarSugestoes("Friends", "serie"))[0].ids).toEqual({ tmdb: "1668" });
  });

  it("TMDB sem resultado deixa o AniList tentar", async () => {
    comLista([]);
    filaAniList.push(alPagina([{ titulo: "Friends", episodes: 236 }]));
    const r = await buscarSugestoes("Friends", "serie");
    expect(r[0]).toMatchObject({ titulo: "Friends", total: 236 });
  });
});

// ---------- mangá perguntava a um catálogo só ----------
// Era cascata: se o MangaDex respondesse qualquer coisa, o AniList nunca
// era consultado. Medido nas duas telas do mesmo termo: "Solo leveling"
// como MANGÁ dava capa de aviso, "sem contagem" em 3 de 4 e nota
// nenhuma; o MESMO termo como LIVRO (que consulta o AniList, porque
// FONTES.livro aponta para lá) dava capa de verdade, 201 cap. e ★ 8.4.
describe("sugestões de mangá juntam os dois catálogos", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  // Como o MangaDex responde de verdade: sem lastChapter, capa do
  // uploads.mangadex.org, e o id do AniList em links.al.
  const mdMagro = (titulo, al) => ({
    data: [
      {
        id: "uuid-" + titulo,
        attributes: {
          title: { en: titulo },
          links: al ? { al } : {},
          status: "completed",
          lastChapter: null,
          contentRating: "safe",
        },
        relationships: [{ type: "cover_art", attributes: { fileName: "capa.jpg" } }],
      },
    ],
  });

  const alRico = (titulo, id, chapters, score) => ({
    data: {
      Page: {
        media: [
          {
            id,
            title: { english: titulo },
            chapters,
            status: "FINISHED",
            coverImage: { large: "https://s4.anilist.co/x.jpg" },
            averageScore: score,
            genres: ["Action"],
          },
        ],
      },
    },
  });

  it("consulta as duas fontes, e não só a primeira que responder", async () => {
    filaManga.push(mdMagro("Solo Leveling", "105398"));
    filaAniList.push(alRico("Solo Leveling", 105398, 201, 84));
    await buscarSugestoes("Solo leveling", "manga");

    expect(chamouMangaDex()).toBe(true);
    expect(corpos).toHaveLength(1); // o AniList também foi perguntado
  });

  it("a obra vira uma linha só, com o melhor de cada", async () => {
    filaManga.push(mdMagro("Solo Leveling", "105398"));
    filaAniList.push(alRico("Solo Leveling", 105398, 201, 84));
    const r = await buscarSugestoes("Solo leveling", "manga");

    expect(r).toHaveLength(1);
    expect(r[0].total).toBe(201); // veio do AniList
    expect(r[0].nota).toBe(8.4); // o MangaDex não tem nota nenhuma
    expect(r[0].capa).toBe("https://s4.anilist.co/x.jpg");
  });

  // O `uploads.mangadex.org` responde com um cartão escrito "You can
  // read the at MANGADEX" quando a imagem é pedida de outro domínio: a
  // requisição dá certo e o que aparece na lista é um aviso.
  it("a capa do uploads.mangadex.org não é usada quando há outra", async () => {
    filaManga.push(mdMagro("Solo Leveling", "105398"));
    filaAniList.push(alRico("Solo Leveling", 105398, 201, 84));
    const r = await buscarSugestoes("Solo leveling", "manga");
    expect(r[0].capa).not.toMatch(/uploads\.mangadex\.org/);
  });

  // Sem id em comum não há como afirmar que é a mesma obra — "Solo
  // Leveling" e "Solo Leveling: Ragnarok" são histórias diferentes com
  // nomes parecidos.
  it("obras diferentes continuam separadas", async () => {
    filaManga.push(mdMagro("Solo Leveling", "105398"));
    filaAniList.push(alRico("Solo Leveling: Ragnarok", 777, 30, 75));
    const r = await buscarSugestoes("Solo leveling", "manga");
    expect(r).toHaveLength(2);
  });

  // O plano B que já existia continua valendo: o MangaDex engole a
  // exceção e devolve [], e a lista não pode ficar vazia por causa disso.
  it("MangaDex fora do ar: a lista vem do AniList", async () => {
    global.fetch.mockImplementationOnce(async () => {
      throw new Error("proxy caiu");
    });
    filaAniList.push(alRico("Solo Leveling", 105398, 201, 84));
    const r = await buscarSugestoes("Solo leveling", "manga");
    expect(r).toHaveLength(1);
    expect(r[0].total).toBe(201);
  });

  it("AniList fora do ar: a lista vem do MangaDex", async () => {
    filaManga.push(mdMagro("Solo Leveling", "105398"));
    filaAniList.push(null); // resposta sem data: o hook trata como vazio
    const r = await buscarSugestoes("Solo leveling", "manga");
    expect(r).toHaveLength(1);
    expect(r[0].titulo).toBe("Solo Leveling");
  });
});

// ---------- a capa bloqueada nasce nula, e não sobrevive a nada ----------
// Confirmado na tela pelo usuário: a entrada que não tinha par no AniList
// (e por isso mantinha a URL do MangaDex) apareceu com o cartão branco
// "You can read the at MANGADEX" na lista de sugestões. A regra existia,
// mas só era aplicada ao FUNDIR duas entradas — quem ficava sozinho
// passava direto.
describe("nenhuma capa do uploads.mangadex.org escapa", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  const mdComCapa = (titulo, lastChapter, al) => ({
    data: [
      {
        id: "uuid-" + titulo,
        attributes: {
          title: { en: titulo },
          links: al ? { al } : {},
          status: "completed",
          lastChapter,
          contentRating: "safe",
        },
        relationships: [{ type: "cover_art", attributes: { fileName: "capa.jpg" } }],
      },
    ],
  });

  // O caso da captura: obra que só o MangaDex conhece.
  it("sugestão SEM par no AniList também perde a capa bloqueada", async () => {
    filaManga.push(mdComCapa("Lookism (Pre-Serialization)", "9.5", null));
    filaAniList.push({ data: { Page: { media: [] } } });

    const r = await buscarSugestoes("Lookism", "manga");
    expect(r).toHaveLength(1);
    expect(r[0].capa).toBe(null);
  });

  // Pior que a lista: esta capa é a que o botão de busca GRAVA em
  // `obras.cover_url`. O aviso ficaria no card para sempre.
  it("o botão de busca não devolve capa bloqueada", async () => {
    filaManga.push(mdComCapa("Berserk", "374", null));
    const r = await buscarViaMangaDex("Berserk");
    expect(r.capa).toBe(null);
  });

  // A decisão entre as duas fontes é pela CONTAGEM. Sem emprestar a capa,
  // o MangaDex ganhar por ter mais capítulos jogaria fora a capa do
  // AniList que está do lado.
  it("MangaDex ganhando na contagem ainda usa a capa do AniList", async () => {
    filaManga.push(mdComCapa("Berserk", "374", null));
    // `data.Media` e não `data.Page.media`: `buscarCapitulos` pede UMA
    // obra, `buscarSugestoes` pede uma lista. São queries diferentes, e
    // a primeira versão deste teste usou a forma da lista — o AniList
    // voltava nulo e a capa dava null pelo motivo errado.
    //
    // MESMA contagem que o MangaDex de propósito: fontes que discordam
    // caem no ramo do "incerto", que é outro caminho e tem capa própria.
    // O que se exercita aqui é a escolha entre as duas.
    filaAniList.push({
      data: {
        Media: {
          title: { english: "Berserk", romaji: "Berserk" },
          chapters: 374,
          status: "FINISHED",
          coverImage: { large: "https://s4.anilist.co/berserk.jpg" },
        },
      },
    });

    const r = await buscarCapitulos("Berserk");
    expect(r.total).toBe(374);
    expect(r.capa).toBe("https://s4.anilist.co/berserk.jpg"); // e a capa veio da outra
  });

  // A capa que fica GRAVADA na obra prefere a versão maior do AniList —
  // mais nítida em cards grandes e como imagem de post no feed. Mesmo
  // empate de contagem do teste acima, só pra cair no mesmo caminho.
  it("prefere extraLarge quando o AniList tem os dois tamanhos", async () => {
    filaManga.push(mdComCapa("Berserk", "374", null));
    filaAniList.push({
      data: {
        Media: {
          title: { english: "Berserk", romaji: "Berserk" },
          chapters: 374,
          status: "FINISHED",
          coverImage: {
            large: "https://s4.anilist.co/berserk-large.jpg",
            extraLarge: "https://s4.anilist.co/berserk-extralarge.jpg",
          },
        },
      },
    });

    const r = await buscarCapitulos("Berserk");
    expect(r.capa).toBe("https://s4.anilist.co/berserk-extralarge.jpg");
  });
});

// ---------- Livro ganhou fonte própria ----------
// Ele era o único tipo sem catálogo: caía no AniList com `type: MANGA`,
// que só conhece light novel. Procurar "Dom Casmurro" ali não devolvia
// nada, e a pessoa cadastrava tudo à mão.
describe("livro pergunta à Open Library", () => {
  const docOL = (extra = {}) => ({
    key: "/works/OL45804W",
    title: "Duna",
    first_publish_year: 1965,
    cover_i: 8231990,
    number_of_pages_median: 604,
    subject: ["Science fiction"],
    ...extra,
  });

  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    filaOpenLibrary = [];
    urlsOpenLibrary = [];
    corpos = [];
  });

  it("acha o livro que o AniList nunca teve", async () => {
    filaOpenLibrary.push({ docs: [docOL()] });
    filaAniList.push({ data: { Page: { media: [] } } });

    const r = await buscarSugestoes("Duna", "livro");
    expect(r.map((s) => s.titulo)).toContain("Duna");
    expect(r[0].ano).toBe(1965);
  });

  // A contagem de páginas É o total: `TIPOS.livro` conta PÁGINA desde
  // que o dono trocou a unidade do tipo. Antes disso ela entrava zerada,
  // porque converter página em capítulo seria inventar número.
  it("a contagem de páginas vira o total", async () => {
    filaOpenLibrary.push({ docs: [docOL()] });
    filaAniList.push({ data: { Page: { media: [] } } });

    const [s] = await buscarSugestoes("Duna", "livro");
    expect(s.total).toBe(604);
  });

  // Pedir só os campos que se usa é a diferença entre uma resposta de KB
  // e uma de centenas deles no celular.
  it("pede só os campos que o app lê", async () => {
    filaOpenLibrary.push({ docs: [] });
    filaAniList.push({ data: { Page: { media: [] } } });
    await buscarSugestoes("Duna", "livro");

    expect(urlsOpenLibrary[0]).toMatch(/fields=/);
    expect(urlsOpenLibrary[0]).toMatch(/first_publish_year/);
  });

  // ---------- a mescla, e por que não é cascata ----------
  // "Open Library primeiro, AniList se ela não achar" perderia o que o
  // AniList tem de melhor em livro: light novel com contagem de verdade.
  // A Open Library não conta capítulo nenhum, então em cascata "Solo
  // Leveling" como LIVRO voltaria a aparecer sem número.
  it("junta a cobertura de uma com a contagem da outra", async () => {
    filaOpenLibrary.push({ docs: [docOL({ title: "Solo Leveling", cover_i: 1 })] });
    filaAniList.push({
      data: {
        Page: {
          media: [
            {
              id: 105398,
              title: { english: "Solo Leveling", romaji: "Solo Leveling" },
              chapters: 201,
              status: "FINISHED",
              coverImage: { large: "https://s4.anilist.co/sl.jpg" },
              averageScore: 84,
            },
          ],
        },
      },
    });

    const r = await buscarSugestoes("Solo Leveling", "livro");
    const sl = r.find((s) => s.titulo === "Solo Leveling");
    expect(sl, "a obra sumiu na mescla").toBeTruthy();
    // o AniList entra com o que sabe...
    expect(sl.nota).toBe(8.4);
    // ...e CALA sobre a contagem: 201 é capítulo, e `livro` conta página.
    // Sem isso o `fundir` pegaria a MAIOR das duas e deixaria um número
    // de outra unidade vencer.
    expect(sl.total, "o capítulo do AniList vazou para o campo de página").not.toBe(201);
    expect(sl.total).toBe(604);
  });

  // Se a Open Library estiver fora do ar — ou se o formato da resposta
  // não for o que este código supõe —, a lista sai vazia e o AniList
  // responde sozinho: exatamente o comportamento de antes dela existir.
  it("Open Library muda ou fora do ar devolve o comportamento antigo", async () => {
    filaOpenLibrary.push({ isto: "não é o que o código espera" });
    filaAniList.push({
      data: {
        Page: {
          media: [
            {
              id: 1,
              title: { english: "Solo Leveling", romaji: "Solo Leveling" },
              chapters: 201,
              status: "FINISHED",
              coverImage: { large: "x.jpg" },
            },
          ],
        },
      },
    });

    const r = await buscarSugestoes("Solo Leveling", "livro");
    expect(r.map((s) => s.titulo)).toEqual(["Solo Leveling"]);
  });

  // Os outros tipos não podem passar a consultar a Open Library: ela é
  // catálogo de LIVRO, e um mangá achado lá seria a edição impressa
  // errada.
  it("mangá e série não perguntam à Open Library", async () => {
    filaManga.push({ data: [] });
    filaAniList.push({ data: { Page: { media: [] } } });
    await buscarSugestoes("Berserk", "manga");
    expect(urlsOpenLibrary).toEqual([]);
  });
});

// ---------- o lote de capas ----------
// Nasceu de um caso real: 700 obras importadas do AniList numa noite de
// internet ruim, parte sem capa, e um botão 🔎 que conserta uma por vez.
describe("buscarCapasDe: as capas que faltam, em lote", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    global.fetch.mockClear();
    rpc.mockClear();
    rpc.mockResolvedValue({ data: [], error: null });
  });

  const obra = (id, name = "Berserk") => ({ id, name, tipo: "manga" });

  it("devolve a capa achada por obra", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const r = await buscarCapasDe([obra("a")]);
    expect(r.capas).toEqual({ a: { capa: "c.jpg" } });
    expect(r.tentadas).toBe(1);
    expect(r.parou).toBe(false);
  });

  // ---------- o `precisaCapa`, que é o ponto do lote ----------
  // Uma linha do catálogo COM contagem e SEM `capa_url` respondia a
  // busca e a encerrava: a obra voltava sem capa por mais que se
  // procurasse. Foi esse beco que fez o dono apertar o 🔎 repetidas
  // vezes sem resultado.
  //
  // Chamando sem o `true`, a varredura das 700 correria inteira e não
  // acharia nada — em silêncio, sem erro nenhum. Este teste é o que
  // pega isso: o catálogo responde sem capa, e a rede TEM de acontecer.
  it("linha do catálogo sem capa não encerra a busca: vai à rede", async () => {
    rpc.mockResolvedValue(doCatalogo({ capa_url: null }));
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push({
      data: {
        Media: {
          title: { english: "Berserk", romaji: "Berserk" },
          chapters: 374,
          status: "FINISHED",
          coverImage: { large: "https://anilist/capa.jpg" },
        },
      },
    });

    const r = await buscarCapasDe([obra("a")]);
    expect(global.fetch, "o lote parou no catálogo e nunca procurou capa").toHaveBeenCalled();
    expect(r.capas.a.capa).toBe("https://anilist/capa.jpg");
  });

  it("não devolve de novo a URL quebrada do catálogo: procura outra na rede", async () => {
    rpc.mockResolvedValue(doCatalogo({ capa_url: "c.jpg" }));
    filaManga.push(mdManga("Berserk", 374));
    filaAniList.push({
      data: {
        Media: {
          title: { english: "Berserk", romaji: "Berserk" },
          chapters: 374,
          status: "FINISHED",
          coverImage: { large: "https://anilist/capa-nova.jpg" },
        },
      },
    });

    const r = await buscarCapasDe([{ ...obra("a"), cover_url: "c.jpg" }]);
    expect(global.fetch, "a URL quebrada do catálogo encerrou a recuperação").toHaveBeenCalled();
    expect(r.capas.a.capa).toBe("https://anilist/capa-nova.jpg");
  });

  it("obra sem capa em base nenhuma simplesmente não aparece no resultado", async () => {
    rpc.mockResolvedValue(doCatalogo({ capa_url: null }));
    filaManga.push({ data: [] });
    filaAniList.push({ data: { Media: null } });

    const r = await buscarCapasDe([obra("a")]);
    expect(r.capas).toEqual({});
    expect(r.tentadas).toBe(1);
  });

  it("conta o progresso com o nome da obra da vez", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const passos = [];
    await buscarCapasDe([obra("a", "Berserk"), obra("b", "Vagabond")], (feitas, total, nome) =>
      passos.push([feitas, total, nome])
    );
    expect(passos).toEqual([
      [1, 2, "Berserk"],
      [2, 2, "Vagabond"],
    ]);
  });

  // ---------- parar ----------
  // 700 obras a 350ms são quatro minutos. Sem parada, é uma tela travada.
  it("para antes da próxima obra, e diz que parou", async () => {
    rpc.mockResolvedValue(doCatalogo());
    let vistas = 0;
    const r = await buscarCapasDe(
      [obra("a"), obra("b"), obra("c")],
      () => vistas++,
      () => vistas >= 1 // para logo depois da primeira
    );
    expect(r.parou).toBe(true);
    expect(r.tentadas).toBe(1);
    // e o que já tinha sido achado continua lá: parar não desfaz nada
    expect(r.capas).toEqual({ a: { capa: "c.jpg" } });
  });

  it("sem pedido de parada, roda a lista inteira", async () => {
    rpc.mockResolvedValue(doCatalogo());
    const r = await buscarCapasDe([obra("a"), obra("b")], null, () => false);
    expect(r.parou).toBe(false);
    expect(Object.keys(r.capas).sort()).toEqual(["a", "b"]);
  });

  // Uma obra com nome estranho que faça a busca explodir não pode levar
  // as outras 699 junto — o mesmo desenho do `conferirVarias`.
  it("a que falhar não derruba as outras", async () => {
    rpc.mockImplementation(async (_fn, args) => {
      if (args.p_termo === "quebrada") throw new Error("caiu");
      return doCatalogo();
    });
    const r = await buscarCapasDe([obra("a", "quebrada"), obra("b", "Berserk")]);
    expect(r.capas).toEqual({ b: { capa: "c.jpg" } });
    expect(r.tentadas).toBe(2);
  });

  it("lista vazia não faz nada", async () => {
    const r = await buscarCapasDe([]);
    expect(r).toEqual({ capas: {}, tentadas: 0, parou: false });
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

// ---------- os candidatos do "Para você" ----------
// Esta consulta é a única fonte da terceira lista da descoberta, e o que
// ela faz com a FALHA é o que decide se a seção mente. Engolida em `[]`,
// a tela diria "você já tem (ou já dispensou) as populares desses
// gêneros" — uma frase sobre a estante de quem está lendo, dita por
// causa de um 500 do AniList.
describe("populares por gênero", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  it("pergunta o gênero, o tipo, o limite e a página — e devolve sugestão pronta", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren", chapters: 139 }]));
    const r = await popularesPorGenero("Fantasy", "manga", 12);

    expect(corpos[0].variables).toEqual({
      g: "Fantasy",
      t: fonteDe("manga").anilist,
      n: 12,
      p: 1,
    });
    expect(r[0]).toMatchObject({ titulo: "Frieren", total: 139 });
  });

  // ---------- popularidade pura recomendava o óbvio ----------
  // Quem tem trinta obras de fantasia já viu (ou já tem) as dez mais
  // famosas do gênero. Nota alta ENTRE o que tem público é outra
  // pergunta — e o piso de popularidade é o que impede a obra de trinta
  // votos e média 9 de liderar por acaso estatístico.
  it("ordena por nota, com piso de público", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren" }]));
    await popularesPorGenero("Fantasy", "manga", 12);

    expect(corpos[0].query).toContain("SCORE_DESC");
    expect(corpos[0].query).toContain("popularity_greater");
    expect(corpos[0].query).not.toContain("POPULARITY_DESC");
  });

  // ---------- o piso sabe desistir ----------
  // Ele é um número escolhido de fora do catálogo, e catálogo não avisa
  // quando ele ficou apertado demais — gênero pequeno ou página funda
  // devolvem nada, e "nada" vira "você já viu tudo", que é mentira.
  it("lista vazia refaz a pergunta SEM o piso", async () => {
    filaAniList.push(alPagina([])); // com piso: nada
    filaAniList.push(alPagina([{ titulo: "Achada sem piso" }]));

    const r = await popularesPorGenero("Fantasy", "livro", 12);

    expect(corpos).toHaveLength(2);
    expect(corpos[0].query).toContain("popularity_greater");
    expect(corpos[1].query).not.toContain("popularity_greater");
    expect(r[0]).toMatchObject({ titulo: "Achada sem piso" });
  });

  it("com resposta no primeiro pedido, não pergunta duas vezes", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren" }]));
    await popularesPorGenero("Fantasy", "manga", 12);
    expect(corpos).toHaveLength(1);
  });

  // A página entra na CHAVE do cache, e não só na consulta: sem isso,
  // "Trocar sugestões" reencontraria a resposta guardada há 24h.
  it("página diferente é consulta diferente", async () => {
    filaAniList.push(alPagina([{ titulo: "Primeira" }]));
    filaAniList.push(alPagina([{ titulo: "Segunda" }]));

    const p1 = await popularesPorGenero("Fantasy", "manga", 12, 1);
    const p2 = await popularesPorGenero("Fantasy", "manga", 12, 2);

    expect(corpos[1].variables.p).toBe(2);
    expect(p1[0].titulo).toBe("Primeira");
    expect(p2[0].titulo).toBe("Segunda");
  });

  // ---------- o TIPO do AniList não separa mangá de livro ----------
  // `MANGA`, para ele, é tudo que se lê: o formato MANGA, o ONE_SHOT e o
  // NOVEL moram no mesmo tipo. Como `manga` e `livro` pedem os dois o
  // mesmo `type: MANGA`, a recomendação de mangá vinha com light novel no
  // meio — com o rótulo do que foi PEDIDO, não do que voltou. Relatado
  // em uso: "em manga e manhwas apareceu alguns livros embaralhados".
  // Mangá é escrito como EXCLUSÃO e livro como inclusão, de propósito:
  // `format_not_in` deixa passar quem não tem formato declarado e
  // `format_in` não. "Não sei o formato" pode ficar na prateleira larga;
  // não pode ser promovido para a estreita — senão mangá volta para a
  // lista de livro, que é o defeito que o corte existe para tirar.
  it("mangá exclui novel, e não lista os formatos que aceita", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren" }]));
    await popularesPorGenero("Fantasy", "manga", 12);

    expect(corpos[0].query).toContain("format_not_in: [NOVEL]");
    expect(corpos[0].query).not.toContain("format_in:");
  });

  it("livro pede novel, e é o outro lado da mesma moeda", async () => {
    filaAniList.push(alPagina([{ titulo: "Um romance" }]));
    await popularesPorGenero("Fantasy", "livro", 12);

    expect(corpos[0].query).toContain("format_in: [NOVEL]");
    expect(corpos[0].query).not.toContain("format_not_in");
  });

  // ---------- o AniList não conta na unidade do livro ----------
  // `livro` conta PÁGINA e o que o AniList sabe de light novel é
  // CAPÍTULO. A busca já cala sobre o total por isso (ver
  // `buscarSugestoes`); a recomendação passou a precisar do mesmo,
  // porque agora ela também traz light novel para essa prateleira.
  // Sem isso, 120 capítulos virariam "120 pág.".
  it("recomendação de livro vem sem contagem", async () => {
    filaAniList.push(alPagina([{ titulo: "Um romance", chapters: 120 }]));
    const r = await popularesPorGenero("Fantasy", "livro", 12);
    expect(r[0].total).toBe(0);
  });

  it("e mangá continua contando, porque ali a unidade é a mesma", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren", chapters: 139 }]));
    const r = await popularesPorGenero("Fantasy", "manga", 12);
    expect(r[0].total).toBe(139);
  });

  // Anime não ganha corte nenhum: `ANIME` no AniList já é só animação, e
  // listar TV/OVA/ONA aqui excluiria formato legítimo sem separar nada.
  it("anime não ganha corte de formato", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren" }]));
    await popularesPorGenero("Fantasy", "anime", 12);

    expect(corpos[0].query).not.toContain("format_in");
  });

  it("sem gênero, não sai da máquina", async () => {
    expect(await popularesPorGenero("", "manga")).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  // O segundo portão do adulto, o mesmo da busca: o cache do aparelho
  // pode ter guardado uma resposta montada antes do filtro existir.
  it("obra adulta não passa", async () => {
    filaAniList.push(alPagina([{ titulo: "Ok" }, { titulo: "Não", isAdult: true }]));
    const r = await popularesPorGenero("Fantasy", "manga");
    expect(r.map((s) => s.titulo)).toEqual(["Ok"]);
  });

  it("o catálogo respondendo 500 SOBE, em vez de virar lista vazia", async () => {
    global.fetch.mockResolvedValueOnce({ ok: false, status: 500 });
    await expect(popularesPorGenero("Fantasy", "manga")).rejects.toThrow();
  });

  it("a rede caindo também sobe", async () => {
    global.fetch.mockRejectedValueOnce(new Error("sem rede"));
    await expect(popularesPorGenero("Fantasy", "manga")).rejects.toThrow();
  });

  // A exceção da regra acima, e ela tem nome: a pausa do 429 não é
  // falha, é o porteiro segurando a chamada antes de sair. Vira lista
  // vazia com `esperaDoAniList()` no relógio, e a seção diz "o catálogo
  // pediu uma pausa" — nunca "tente de novo", que é o pior conselho
  // possível durante o castigo.
  it("a pausa do 429 é lista vazia com espera, e não erro", async () => {
    // No passado, como o bloco do 429 acima, e pelo mesmo motivo: o
    // porteiro é estado de módulo, e uma pausa gravada com data futura
    // continuaria valendo depois do `mockRestore`.
    //
    // Um DIA depois da âncora daquele bloco, e não a mesma: lá cada
    // teste anda dez minutos, e a última pausa gravada por eles ainda
    // estaria de pé neste relógio — o `esperaDoAniList` desta chamada
    // seria a pausa do teste anterior, não a desta.
    const relogio = vi.spyOn(Date, "now").mockReturnValue(Date.parse("2020-01-02T00:00:00Z"));
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: (h) => (h === "Retry-After" ? "30" : null) },
    });

    await expect(popularesPorGenero("Fantasy", "manga")).resolves.toEqual([]);
    expect(esperaDoAniList()).toBe(30);
    relogio.mockRestore();
  });
});

// ---------- "quem gostou desta, gostou daquela" ----------
// O sinal mais forte da recomendação, e o que substitui "populares do
// gênero" quando existe obra avaliada com vínculo.
describe("parecidas com uma obra", () => {
  beforeEach(() => {
    filaManga = [];
    filaAniList = [];
    corpos = [];
    global.fetch.mockClear();
  });

  const recomendacoes = (itens) => ({
    data: {
      Media: {
        recommendations: {
          nodes: itens.map((i) => ({
            mediaRecommendation: {
              id: i.id,
              type: i.type || "MANGA",
              title: { english: i.titulo, romaji: i.titulo },
              status: "RELEASING",
              coverImage: { large: "capa.jpg" },
              startDate: { year: 2013 },
              chapters: i.chapters ?? 100,
              isAdult: i.isAdult ?? false,
              format: i.format,
            },
          })),
        },
      },
    },
  });

  it("pergunta pelo id da obra e devolve sugestão pronta", async () => {
    filaAniList.push(recomendacoes([{ id: 7, titulo: "Vinland Saga", chapters: 199 }]));
    const r = await parecidasCom(30002, "manga");

    expect(corpos[0].variables).toEqual({ id: 30002, n: 12, p: 1 });
    expect(corpos[0].query).toContain("recommendations");
    expect(r[0]).toMatchObject({ titulo: "Vinland Saga", total: 199 });
  });

  // O AniList recomenda o ANIME de um mangá, e vice-versa. Um anime com
  // rótulo de mangá na estante seria obra errada com contagem errada.
  it("recomendação de outro tipo não passa", async () => {
    filaAniList.push(
      recomendacoes([
        { id: 7, titulo: "Fica", type: "MANGA" },
        { id: 8, titulo: "Sai", type: "ANIME" },
      ])
    );
    const r = await parecidasCom(30002, "manga");
    expect(r.map((s) => s.titulo)).toEqual(["Fica"]);
  });

  // A rota de recomendações não aceita filtro, então o corte de formato
  // acontece na VOLTA — mesma regra da consulta por gênero, outro lugar.
  // Sem ele, "quem gostou deste mangá" devolvia light novel com rótulo
  // de mangá.
  it("recomendação de outro FORMATO não passa", async () => {
    filaAniList.push(
      recomendacoes([
        { id: 7, titulo: "Mangá", format: "MANGA" },
        { id: 8, titulo: "Novel", format: "NOVEL" },
      ])
    );
    expect((await parecidasCom(30002, "manga")).map((s) => s.titulo)).toEqual(["Mangá"]);
    // E o inverso, com a mesma resposta: é a mesma regra dos dois lados.
    filaAniList.push(
      recomendacoes([
        { id: 7, titulo: "Mangá", format: "MANGA" },
        { id: 8, titulo: "Novel", format: "NOVEL" },
      ])
    );
    expect((await parecidasCom(30002, "livro")).map((s) => s.titulo)).toEqual(["Novel"]);
  });

  // Formato ausente não exclui: `format` é anulável no AniList, e cortar
  // por um campo que o catálogo às vezes não preenche esvaziaria a lista
  // em vez de separá-la.
  // Formato ausente cai para o lado largo, e as duas pontas respondem
  // igual: `format_not_in` no servidor deixa passar quem não tem
  // formato, e este corte também. Livro é o oposto — a prateleira
  // estreita não promove o desconhecido.
  it("sem formato declarado, entra em mangá e não em livro", async () => {
    filaAniList.push(recomendacoes([{ id: 7, titulo: "Sem formato" }]));
    expect((await parecidasCom(30002, "manga")).map((s) => s.titulo)).toEqual(["Sem formato"]);

    filaAniList.push(recomendacoes([{ id: 7, titulo: "Sem formato" }]));
    expect(await parecidasCom(30002, "livro")).toEqual([]);
  });

  it("obra adulta não passa", async () => {
    filaAniList.push(
      recomendacoes([
        { id: 7, titulo: "Ok" },
        { id: 8, titulo: "Não", isAdult: true },
      ])
    );
    expect((await parecidasCom(30002, "manga")).map((s) => s.titulo)).toEqual(["Ok"]);
  });

  it("sem id, não sai da máquina", async () => {
    expect(await parecidasCom(null, "manga")).toEqual([]);
    expect(await parecidasCom(0, "manga")).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("o catálogo respondendo 500 SOBE, como nas outras consultas", async () => {
    global.fetch.mockResolvedValueOnce({ ok: false, status: 500 });
    await expect(parecidasCom(30002, "manga")).rejects.toThrow();
  });
});

// ---------- série, dorama e filme: o TMDB responde por eles ----------
// Eles ficavam fora da recomendação inteira porque o AniList não os
// cobre. O /discover cobre — e a Edge Function que ainda não conhece o
// modo novo é tratada como fonte não configurada, não como erro.
describe("populares por gênero no TMDB", () => {
  beforeEach(() => {
    invoke.mockReset();
    global.fetch.mockClear();
  });

  const resposta = (nomes) => ({
    data: {
      midia: "tv",
      descoberta: true,
      resultados: nomes.map((n, i) => ({
        id: 100 + i,
        name: n,
        overview: "",
        poster_path: "/p.jpg",
        first_air_date: "2020-01-01",
      })),
    },
    error: null,
  });

  it("manda o gênero como número, com o tipo e a página", async () => {
    invoke.mockResolvedValue(resposta(["Breaking Bad"]));
    const r = await popularesPorGeneroTmdb(18, "serie", 12, 2);

    expect(invoke.mock.calls[0][0]).toBe("buscar-tmdb");
    expect(invoke.mock.calls[0][1].body).toEqual({ genero: 18, tipo: "serie", pagina: 2 });
    expect(r[0]).toMatchObject({ titulo: "Breaking Bad" });
  });

  it("sem gênero, não sai da máquina", async () => {
    expect(await popularesPorGeneroTmdb(null, "serie")).toEqual([]);
    expect(invoke).not.toHaveBeenCalled();
  });

  // A função ANTIGA não conhece `genero` e responde "nome muito curto".
  // Publicar habilita; não publicar não quebra nada.
  it("função sem o modo novo é fonte não configurada, e não erro", async () => {
    invoke.mockResolvedValue({ data: { erro: "nome muito curto" }, error: null });
    await expect(popularesPorGeneroTmdb(18, "serie")).resolves.toEqual([]);
  });

  it("sem a chave do TMDB, idem", async () => {
    invoke.mockResolvedValue({ data: { semChave: true }, error: null });
    await expect(popularesPorGeneroTmdb(18, "serie")).resolves.toEqual([]);
  });

  it("função fora do ar não derruba a recomendação", async () => {
    invoke.mockRejectedValue(new Error("sem função"));
    await expect(popularesPorGeneroTmdb(18, "serie")).resolves.toEqual([]);
  });
});
