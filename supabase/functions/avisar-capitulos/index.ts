// ============================================================
//  Edge Function: avisa quem tem capítulo novo
//  Roda uma vez por dia (agendada por cron). Para cada PESSOA inscrita,
//  confere os mangás em leitura e manda um push para todos os aparelhos
//  dela.
//
//  QUEM PODE CHAMAR
//  Só o agendamento, e ele se identifica pelo cabeçalho `x-cron-secret`.
//  Antes a função ignorava a requisição inteira: com o `verify_jwt`
//  padrão, o token de QUALQUER pessoa logada no app passava — e uma
//  chamada dispara a varredura completa, com uma consulta ao MangaDex
//  por obra de cada assinante e um push para o aparelho de cada um.
//
//      npx supabase secrets set CRON_SECRET=<algo longo e aleatório>
//
//  Ver supabase/README-push.md para o agendamento, que também deixou de
//  carregar a service-role key dentro do SQL.
//
//  A LÓGICA MORA EM _compartilhado/push.ts
//  Aqui é encanamento: buscar, chamar, gravar. As regras — agrupar por
//  conta, escolher a chave do catálogo, decidir o que é novidade, decidir
//  quando a coluna pode avançar — estão lá porque lá elas têm teste.
// ============================================================
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";
// O endereço é o mesmo de sempre — o que muda é de onde vêm os TIPOS.
// O motivo inteiro está no cabeçalho do arquivo apontado; em uma linha:
// o `@types/web-push` descreve o pacote CommonJS do npm (`export =`,
// sem padrão), e o esm.sh serve uma conversão para ESM que TEM padrão.
// @deno-types="../_compartilhado/web-push.d.ts"
import webpush from "https://esm.sh/web-push@3.6.7";
import { recusarSemSegredo } from "../_compartilhado/autorizacao.ts";
import {
  agruparPorUsuario,
  avisarAparelhos,
  chaveDaObra,
  novidadesDe,
  podeAvancar,
  textoDaChave,
  textoDoAviso,
  type Chave,
  type Obra,
} from "../_compartilhado/push.ts";

const MANGADEX = "https://api.mangadex.org";
const PAUSA_MS = 300; // respeita o limite da API do MangaDex

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:exemplo@email.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);

const sb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

const numero = (v: unknown) => (v ? parseFloat(String(v)) || 0 : 0);

// ---------- o catálogo, uma vez por obra ----------
// Duas pessoas lendo o mesmo mangá eram duas consultas. Com a chave
// canônica isso vira uma, e a memória vale para a varredura inteira.
async function ultimoCapitulo(chave: Chave): Promise<number> {
  try {
    // Pelo id não há palpite: é a obra, e só ela. A busca por título
    // continua existindo para obra que ninguém ligou a uma mídia, mas
    // agora ela é a exceção, e não a regra.
    const url =
      chave.tipo === "mangadex"
        ? `${MANGADEX}/manga/${encodeURIComponent(chave.id)}`
        : `${MANGADEX}/manga?limit=1&order[relevance]=desc` +
          `&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica` +
          `&title=${encodeURIComponent(chave.termo)}`;

    const r = await fetch(url);
    if (!r.ok) return 0;
    const j = await r.json();
    const m = chave.tipo === "mangadex" ? j?.data : j?.data?.[0];
    return numero(m?.attributes?.lastChapter);
  } catch {
    return 0;
  }
}

Deno.serve(async (req) => {
  const recusa = recusarSemSegredo(req, Deno.env.get("CRON_SECRET"));
  if (recusa) return recusa;

  // ---------- todo erro do Supabase é conferido ----------
  // Eram três `{ data }` com o `error` descartado. Uma leitura que
  // falhasse virava "ninguém inscrito" e a varredura terminava
  // anunciando sucesso, sem ter avisado ninguém.
  const { data: inscricoes, error: erroInscricoes } = await sb.from("push_inscricoes").select("*");
  if (erroInscricoes) return json({ erro: "não foi possível ler as inscrições" }, 500);
  if (!inscricoes?.length) return json({ contas: 0, avisadas: 0 });

  const memoria = new Map<string, number>(); // chave do catálogo -> último capítulo
  let avisadas = 0;
  const falhas: string[] = [];

  for (const [userId, aparelhos] of agruparPorUsuario(inscricoes)) {
    const { data: obras, error: erroObras } = await sb
      .from("obras")
      .select("id,name,last_chapter,midia_id")
      .eq("user_id", userId)
      .eq("status", "lendo")
      .eq("tipo", "manga");

    if (erroObras) {
      falhas.push(userId);
      continue;
    }
    if (!obras?.length) continue;

    // As mídias ligadas a estas obras, para pegar o id do MangaDex.
    const idsDeMidia = [...new Set(obras.map((o: Obra) => o.midia_id).filter(Boolean))];
    const idsPorMidia = new Map<string, string>();
    if (idsDeMidia.length) {
      const { data: midias, error: erroMidias } = await sb
        .from("midias")
        .select("id,ids_externos")
        .in("id", idsDeMidia);
      if (erroMidias) {
        falhas.push(userId);
        continue;
      }
      for (const m of midias ?? []) {
        const id = m?.ids_externos?.mangadex;
        if (id) idsPorMidia.set(m.id, String(id));
      }
    }

    const chaves = new Map<string, Chave>();
    for (const o of obras as Obra[]) {
      const c = chaveDaObra(o, idsPorMidia);
      if (c) chaves.set(o.id, c);
    }

    for (const chave of chaves.values()) {
      const texto = textoDaChave(chave);
      if (memoria.has(texto)) continue;
      memoria.set(texto, await ultimoCapitulo(chave));
      await esperar(PAUSA_MS);
    }

    const novidades = novidadesDe(obras as Obra[], memoria, chaves);
    if (!novidades.length) continue;

    // ---------- avisa TODOS os aparelhos, e só depois grava ----------
    const carga = JSON.stringify(textoDoAviso(novidades));
    const entregas = await avisarAparelhos(aparelhos, carga, (ap, c) =>
      webpush.sendNotification(
        { endpoint: ap.endpoint, keys: { p256dh: ap.p256dh, auth: ap.auth } },
        c,
      ),
    );

    // Inscrição morta (app desinstalado) sai. Erro de rede NÃO: apagar
    // aqui tiraria o push de quem só estava sem conexão.
    for (const e of entregas) {
      if (!e.morta) continue;
      const { error } = await sb.from("push_inscricoes").delete().eq("id", e.aparelho.id);
      if (error) falhas.push(userId);
    }

    // Nenhum aparelho aceitou: a coluna NÃO avança, e amanhã tenta de
    // novo. Um aviso repetido é muito menos grave do que um que nunca
    // chega — e era o que acontecia, porque o `last_chapter` era gravado
    // antes de o envio sair.
    if (!podeAvancar(entregas)) {
      falhas.push(userId);
      continue;
    }

    avisadas++;
    for (const n of novidades) {
      const { error } = await sb
        .from("obras")
        .update({ last_chapter: n.total })
        .eq("id", n.obra.id);
      if (error) falhas.push(userId);
    }
  }

  return json({ contas: agruparPorUsuario(inscricoes).length, avisadas, falhas: falhas.length });
});

function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
