// ============================================================
//  Edge Function: consulta a MangaUpdates
//
//  Existe por um motivo só: a api.mangaupdates.com NÃO manda
//  Access-Control-Allow-Origin, então o navegador recusa a chamada
//  (conferido no console, na origem do site publicado). Os proxies CORS
//  públicos que o app usa para o MangaDex também não servem aqui,
//  porque a busca é POST e eles só repassam GET.
//
//  São duas chamadas: a busca devolve o series_id, e só o detalhe traz
//  latest_chapter e status. A leitura desses campos NÃO é feita aqui —
//  ela mora em app-react/src/lib/mangaupdates.js, com teste em cima da
//  resposta real. Aqui é só o encanamento.
//
//  Publicar:
//      npx supabase functions deploy buscar-mangaupdates
//
//  SEM --no-verify-jwt, e isso mudou. "Não toca em dado de ninguém" era
//  verdade e não era o ponto: a função fala com um serviço de fora em
//  nome deste projeto, e quem só tem o endereço podia usá-la à vontade.
//  Quem chama é o formulário da estante, que só existe depois do login,
//  então exigir o token não tira nada de ninguém.
//
//  O porteiro (método, tamanho, limite, cache) mora em
//  _compartilhado/porteiro.ts, que é onde ele tem teste.
// ============================================================

import {
  criarCache,
  criarLimite,
  erroDaFonte,
  erroInterno,
  identificarChamador,
  lerCorpo,
  recusarExcesso,
  recusarMetodo,
  resposta,
  termoDeBusca,
} from "../_compartilhado/porteiro.ts";

const API = "https://api.mangaupdates.com/v1";

// A tela consulta enquanto a pessoa digita: 30 por minuto cobre digitar
// e corrigir, e não cobre um laço acidental.
const JANELA_MS = 60_000;
const permitir = criarLimite({ janelaMs: JANELA_MS, maximo: 30 });

// Meia hora: contagem de capítulo não muda de minuto em minuto, e a
// mesma obra é procurada muitas vezes pela mesma pessoa.
const cache = criarCache<unknown>({ ttlMs: 30 * 60_000 });

// A função é chamada pelo navegador, então precisa responder ao
// preflight e devolver o cabeçalho em toda resposta.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) => resposta(corpo, status, CORS);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const metodoRuim = recusarMetodo(req, ["POST", "OPTIONS"], CORS);
  if (metodoRuim) return metodoRuim;

  if (!permitir(identificarChamador(req))) return recusarExcesso(CORS, JANELA_MS);

  try {
    const corpo = await lerCorpo(req);
    if ("excedeu" in corpo) return json({ erro: "pedido grande demais" }, 413);

    const nome = termoDeBusca(corpo.dados.nome);
    if (!nome) return json({ erro: "nome muito curto" }, 400);

    const guardado = cache.ler(nome.toLowerCase());
    if (guardado !== undefined) return json(guardado);

    // 1) busca. Pede mais de um resultado porque o primeiro da relevância
    //    costuma ser a NOVELA quando existe adaptação: a MangaUpdates
    //    guarda as duas como entradas separadas, com títulos quase
    //    iguais. Foi assim que um manhwa apareceu com 890 capítulos, que
    //    é escala de web novel.
    const busca = await fetch(`${API}/series/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ search: nome, perpage: 8 }),
    });
    // Sem o número do status: quem chamou não faz nada com ele, e quem
    // está sondando, faz.
    if (!busca.ok) return erroDaFonte(CORS);

    const achados = await busca.json();
    const lista = achados?.results ?? [];

    // O que NÃO é história em quadrinhos. Lista de recusa em vez de lista
    // de aceite porque a MangaUpdates tem uma dúzia de tipos regionais
    // (Manhwa, Manhua, OEL, Filipino, Thai…) e todos servem.
    const RECUSA = ["novel", "artbook", "doujinshi", "drama cd"];
    const serve = (r: any) => !RECUSA.includes(String(r?.record?.type ?? "").toLowerCase());

    // primeiro que serve; se a busca só devolveu novela, é melhor não
    // devolver nada do que devolver a contagem errada
    const escolhido = lista.find(serve);
    const id = escolhido?.record?.series_id;
    if (!id) return json({ vazio: true });

    // 2) detalhe: é aqui que estão latest_chapter e status
    const det = await fetch(`${API}/series/${id}`);
    if (!det.ok) return erroDaFonte(CORS);

    const d = await det.json();

    // devolve cru, sem interpretar: quem lê é o lib/mangaupdates.js, que
    // tem teste em cima da resposta real. Interpretar aqui obrigaria a
    // republicar a função para corrigir a leitura de um texto.
    const saida = {
      title: d?.title ?? "",
      latest_chapter: d?.latest_chapter ?? null,
      completed: !!d?.completed,
      status: d?.status ?? "",
      image: d?.image?.url?.original ?? null,
      year: d?.year ?? null,
      // vai junto para o cliente poder recusar por conta própria: assim
      // uma versão antiga desta função, ainda publicada, não consegue
      // empurrar uma novela para dentro do app
      type: d?.type ?? escolhido?.record?.type ?? null,
    };
    cache.gravar(nome.toLowerCase(), saida);
    return json(saida);
  } catch {
    // A mensagem crua da exceção trazia caminho de arquivo e pedaço de
    // URL. Quem chamou não faz nada com isso.
    return erroInterno(CORS);
  }
});
