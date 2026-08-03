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
//      npx supabase functions deploy buscar-mangaupdates --no-verify-jwt
//
//  O --no-verify-jwt é porque isto não toca em dado de ninguém: recebe
//  um nome, devolve o que um catálogo público diz. Sem ele, a função
//  exige token e a chamada do app falha com 401.
// ============================================================

const API = "https://api.mangaupdates.com/v1";

// A função é chamada pelo navegador, então precisa responder ao
// preflight e devolver o cabeçalho em toda resposta.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  try {
    const { nome } = await req.json();
    if (!nome || typeof nome !== "string" || nome.trim().length < 3) {
      return json({ erro: "nome muito curto" }, 400);
    }

    // 1) busca. Pede mais de um resultado porque o primeiro da relevância
    //    costuma ser a NOVELA quando existe adaptação: a MangaUpdates
    //    guarda as duas como entradas separadas, com títulos quase
    //    iguais. Foi assim que um manhwa apareceu com 890 capítulos, que
    //    é escala de web novel.
    const busca = await fetch(`${API}/series/search`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ search: nome.trim(), perpage: 8 }),
    });
    if (!busca.ok) return json({ erro: `busca falhou (${busca.status})` }, 502);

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
    if (!det.ok) return json({ erro: `detalhe falhou (${det.status})` }, 502);

    const d = await det.json();

    // devolve cru, sem interpretar: quem lê é o lib/mangaupdates.js, que
    // tem teste em cima da resposta real. Interpretar aqui obrigaria a
    // republicar a função para corrigir a leitura de um texto.
    return json({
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
    });
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
