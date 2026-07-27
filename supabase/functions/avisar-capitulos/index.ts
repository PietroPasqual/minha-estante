// ============================================================
//  Edge Function: avisa quem tem capítulo novo
//  Roda uma vez por dia (agendada por cron). Para cada pessoa
//  inscrita, confere os mangás em leitura e manda um push.
// ============================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "https://esm.sh/web-push@3.6.7";

const MANGADEX = "https://api.mangadex.org";

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:exemplo@email.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

// Último capítulo publicado, segundo o MangaDex.
async function ultimoCapitulo(nome: string): Promise<number> {
  const url = `${MANGADEX}/manga?limit=1&order[relevance]=desc`
    + `&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica`
    + `&title=${encodeURIComponent(nome)}`;
  try {
    const r = await fetch(url);
    if (!r.ok) return 0;
    const j = await r.json();
    const m = j?.data?.[0];
    return m?.attributes?.lastChapter ? parseFloat(m.attributes.lastChapter) || 0 : 0;
  } catch {
    return 0;
  }
}

Deno.serve(async () => {
  const { data: inscricoes } = await sb.from("push_inscricoes").select("*");
  if (!inscricoes?.length) {
    return new Response(JSON.stringify({ avisados: 0 }), { status: 200 });
  }

  let avisados = 0;

  for (const inc of inscricoes) {
    // obras em leitura desta pessoa
    const { data: obras } = await sb
      .from("obras")
      .select("id,name,chapter,last_chapter")
      .eq("user_id", inc.user_id)
      .eq("status", "lendo")
      .eq("tipo", "manga");

    if (!obras?.length) continue;

    const novidades: string[] = [];

    for (const o of obras) {
      const total = await ultimoCapitulo(o.name);
      if (!total) continue;

      const conhecido = Number(o.last_chapter ?? 0);
      if (total > conhecido) {
        novidades.push(`${o.name} (+${total - conhecido})`);
        await sb.from("obras").update({ last_chapter: total }).eq("id", o.id);
      }
      await new Promise((r) => setTimeout(r, 300));   // respeita o limite da API
    }

    if (!novidades.length) continue;

    const carga = JSON.stringify({
      titulo: novidades.length === 1
        ? `Capítulo novo de ${novidades[0].split(" (")[0]}`
        : `${novidades.length} obras com capítulos novos`,
      corpo: novidades.slice(0, 3).join(", ") + (novidades.length > 3 ? "…" : ""),
    });

    try {
      await webpush.sendNotification(
        { endpoint: inc.endpoint, keys: { p256dh: inc.p256dh, auth: inc.auth } },
        carga,
      );
      avisados++;
    } catch (e) {
      // inscrição morta (app desinstalado): remove para não tentar de novo
      if (String(e).includes("410") || String(e).includes("404")) {
        await sb.from("push_inscricoes").delete().eq("id", inc.id);
      }
    }
  }

  return new Response(JSON.stringify({ avisados }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
