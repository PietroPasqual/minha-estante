import { describe, it, expect, vi, beforeEach } from "vitest";

// A rede inteira mockada. A resposta sai de QUEM PERGUNTOU, e não de uma
// fila: o AniList é consultado em paralelo com o MangaDex e chega
// primeiro (medido), então uma fila entregaria a ele o payload escrito
// para o MangaDex — e o teste do filtro passaria com a lista vazia, sem
// nunca ter visto o item adulto que ele existe para barrar.
const pedidos = [];
let doMangaDexResponde = { data: [] };
globalThis.fetch = vi.fn(async (url, opcoes) => {
  const u = String(url);
  const corpo = opcoes && opcoes.body ? String(opcoes.body) : "";
  pedidos.push({ url: u, corpo });
  // "mangadex" e não "api.mangadex.org": o primeiro caminho tentado é a
  // função de borda (`/functions/v1/buscar-mangadex`), que não carrega o
  // domínio na URL. Respondendo vazio a ela, o serviço dava a busca por
  // encerrada e nunca chegava aos proxies — o payload deste teste não
  // era usado por ninguém.
  const paraOMangaDex = decodeURIComponent(u).includes("mangadex");
  // `text()` além de `json()`: o caminho que realmente entrega a resposta
  // do MangaDex é o `proxyFetch`, e ele lê TEXTO e faz `JSON.parse`. Um
  // mock só com `json()` respondia "ok" e devolvia lista vazia — o teste
  // ficava verde sem nunca ter visto o payload.
  const corpoDaResposta = paraOMangaDex ? doMangaDexResponde : { data: [] };
  return {
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    json: async () => corpoDaResposta,
    text: async () => JSON.stringify(corpoDaResposta),
  };
});

import { buscarSugestoes } from "./capitulosService";

beforeEach(() => {
  localStorage.clear();
  pedidos.length = 0;
  doMangaDexResponde = { data: [] };
});

// O pedido ao MangaDex não sai cru: ele vai pela função de borda ou por
// um dos proxies públicos, e nos dois casos a URL de verdade viaja
// ENCODADA dentro de outra (ou no corpo). Decodificar e juntar tudo é o
// que faz este teste enxergar o que realmente foi pedido, em vez de
// depender de qual caminho respondeu primeiro.
const tudoQuePediu = () =>
  pedidos.map((p) => `${decodeURIComponent(p.url)} ${decodeURIComponent(p.corpo)}`).join("\n");
// `/manga?limit=` e não o domínio: quando a função de borda responde, o
// caminho viaja no CORPO do `functions.invoke` e a URL não tem
// "api.mangadex.org" nenhum. Procurar pelo domínio só encontrava o
// pedido quando a borda falhava e a busca caía para os proxies.
const doMangaDex = () =>
  tudoQuePediu()
    .split("\n")
    .filter((l) => l.includes("/manga?limit="))
    .join("\n");
const corpoDoAniList = () => pedidos.find((p) => p.corpo.includes("MediaType"))?.corpo || "";

// ---------- digitar três letras não pode trazer pornografia ----------
// A lista de sugestões é o primeiro lugar do app onde aparece obra que a
// pessoa não escolheu: ela digita parte de um nome e recebe capas e
// títulos. A consulta pedia as quatro classificações do MangaDex —
// inclusive `pornographic` — e o AniList vinha sem `isAdult: false`.
describe("a lista de sugestões não pede conteúdo adulto", () => {
  it("o MangaDex é consultado só até `suggestive`", async () => {
    await buscarSugestoes("solo", "manga", 5);
    const url = doMangaDex();
    expect(url, "nenhum pedido ao MangaDex foi visto").toContain("contentRating[]=safe");
    expect(url, "voltou a pedir erotica na descoberta").not.toContain("erotica");
    expect(url, "voltou a pedir pornographic na descoberta").not.toContain("pornographic");
  });

  it("o AniList é consultado com isAdult: false", async () => {
    await buscarSugestoes("solo", "anime", 5);
    expect(corpoDoAniList()).toContain("isAdult: false");
  });
});

// ---------- e o que passar mesmo assim não chega à tela ----------
// A mescla junta os dois catálogos por id, então um item pode entrar
// pela lista de um carregando o `adulto` do outro.
describe("o que vier marcado como adulto não sai na lista", () => {
  it("um item adulto na resposta é descartado, e o inocente fica", async () => {
    doMangaDexResponde = {
      data: [
        {
          id: "1",
          attributes: { title: { en: "Inocente" }, contentRating: "safe" },
          relationships: [],
        },
        {
          id: "2",
          attributes: { title: { en: "Adulta" }, contentRating: "pornographic" },
          relationships: [],
        },
      ],
    };
    const lista = await buscarSugestoes("teste", "manga", 5);
    const titulos = lista.map((s) => s.titulo);
    // o inocente confirma que a resposta CHEGOU: sem ele, "não contém
    // Adulta" passaria com a lista vazia e não provaria nada
    expect(titulos, "a resposta do MangaDex não chegou ao teste").toContain("Inocente");
    expect(titulos).not.toContain("Adulta");
  });
});
