// ============================================================
//  Edge Function: semeia o índice global de episódios
//
//  O QUE FAZ
//  Enche `midias_episodios` com as séries mais populares da Netflix, do
//  HBO Max, do Disney+ e do Crunchyroll no Brasil, para a busca reversa
//  do "Assistindo" achar a série pelo título do episódio JÁ na primeira
//  vez que alguém a assiste — e não só depois de alguém tê-la na estante.
//  Uma chamada = uma fatia (um streaming, uma página de 20 séries). A
//  lógica e o porquê moram em _compartilhado/semeadura.ts, com teste.
//
//  QUEM PODE CHAMAR
//  Só o agendamento, pelo cabeçalho `x-cron-secret` — o mesmo
//  `CRON_SECRET` da `avisar-capitulos`. Uma chamada gasta ~100 consultas
//  da chave do TMDB do projeto e escreve com a `service_role`: não é
//  coisa que um token de pessoa logada deva disparar.
//
//  SEGREDOS (painel → Edge Functions → Secrets)
//      TMDB_KEY     a mesma da buscar-tmdb
//      CRON_SECRET  o mesmo da avisar-capitulos
//
//  CORPO (opcional)
//      {}                                   a fatia da hora (agendamento)
//      { "provedor": "netflix", "pagina": 3 }   uma fatia escolhida
//
//  Publicar: Actions → "Publicar Edge Function" → semear-episodios.
//  Agendar: supabase/README.md, seção "Semear o índice de episódios".
// ============================================================

import { recusarSemSegredo } from "../_compartilhado/autorizacao.ts";
import type { Ambiente } from "../_compartilhado/episodios.ts";
import { fatiaDoPedido, semear } from "../_compartilhado/semeadura.ts";

const ambiente: Ambiente = { get: (nome) => Deno.env.get(nome) };

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const recusa = recusarSemSegredo(req, Deno.env.get("CRON_SECRET"));
  if (recusa) return recusa;

  let dados: Record<string, unknown> = {};
  try {
    const texto = await req.text();
    if (texto.length > 1000) return json({ erro: "pedido grande demais" }, 413);
    if (texto.trim()) {
      const lido = JSON.parse(texto);
      if (lido && typeof lido === "object" && !Array.isArray(lido))
        dados = lido;
    }
  } catch {
    return json({ erro: "pedido inválido" }, 400);
  }

  const fatia = fatiaDoPedido(dados, Date.now());
  if ("invalido" in fatia) return json({ erro: "fatia inválida" }, 400);

  try {
    const relatorio = await semear(ambiente, fetch, fatia, Date.now());
    return json(relatorio);
  } catch {
    return json({ erro: "falha interna" }, 500);
  }
});
