// ============================================================
//  Edge Function: repassa consultas à API do MangaDex
//
//  ESTA FUNÇÃO NÃO EXISTIA NO REPOSITÓRIO.
//  O app a chama desde sempre (`capitulosService.js`, `mangadexFetch`),
//  e quando ela não respondia caía em três proxies CORS públicos —
//  api.codetabs.com, api.allorigins.win, corsproxy.org. Todo termo que
//  alguém digita na busca de mangá passava por um desses serviços, que
//  não são nossos, e a resposta deles voltava para dentro do app sem
//  ninguém saber de onde veio de verdade.
//
//  Versioná-la é o que permite tirar os proxies do caminho.
//
//  POR QUE UM REPASSE, E NÃO UMA BUSCA
//  A api.mangadex.org não manda Access-Control-Allow-Origin, então o
//  navegador recusa a chamada direta. O que o app precisa não é de UMA
//  consulta: são várias rotas (/manga, /manga/{id}/aggregate,
//  /manga/{id}/feed), e a leitura de todas mora no `capitulosService.js`,
//  com teste em cima da resposta real. Interpretar aqui obrigaria a
//  republicar a função para corrigir a leitura de um campo.
//
//  Então isto repassa — e a lista fechada de rotas abaixo é o que
//  impede que "repassar" vire "buscar qualquer coisa em nome do
//  projeto".
//
//  Publicar:
//      npx supabase functions deploy buscar-mangadex
//
//  Sem --no-verify-jwt: quem chama é o formulário da estante, que só
//  existe depois do login.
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
} from "../_compartilhado/porteiro.ts";
import { caminhoPermitido } from "../_compartilhado/mangadex.ts";

const API = "https://api.mangadex.org";

// A busca dispara enquanto a pessoa digita, e uma obra escolhida gasta
// mais duas rotas (aggregate e feed). 60 por minuto cobre isso com folga.
const JANELA_MS = 60_000;
const permitir = criarLimite({ janelaMs: JANELA_MS, maximo: 60 });

// Dez minutos: capítulo novo aparece uma vez por semana, e a mesma
// consulta se repete muitas vezes na mesma sessão.
const cache = criarCache<unknown>({ ttlMs: 10 * 60_000 });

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

    // Sem esta conferência, `path` livre transformaria a função num
    // proxy aberto: qualquer pessoa logada mandaria o servidor buscar o
    // que quisesse, com o IP e o nome do projeto.
    const caminho = caminhoPermitido(corpo.dados.path);
    if (!caminho) return json({ erro: "consulta não suportada" }, 400);

    const guardado = cache.ler(caminho);
    if (guardado !== undefined) return json(guardado);

    const r = await fetch(API + caminho, { headers: { Accept: "application/json" } });
    if (r.status === 429) return json({ limite: true }, 429);
    if (!r.ok) return erroDaFonte(CORS);

    const dados = await r.json();
    cache.gravar(caminho, dados);
    return json(dados);
  } catch {
    return erroInterno(CORS);
  }
});
