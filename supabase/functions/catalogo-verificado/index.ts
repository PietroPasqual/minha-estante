// ============================================================
//  Edge Function: catalogo-verificado
//
//  A única porta de escrita do catálogo compartilhado (`midias`) depois
//  do `catalogo-corte.sql`. O app manda só o id escolhido; esta função
//  consulta a fonte e grava o que a FONTE respondeu. Ver o cabeçalho do
//  `atender.ts` e do `supabase/catalogo-verificado.sql`.
//
//  Publicar (Actions → "Publicar Edge Function", ou):
//      npx supabase functions deploy catalogo-verificado
//
//  SEM --no-verify-jwt: quem chama é o formulário da estante, que só
//  existe depois do login — e o gateway conferir o token é a primeira
//  das duas conferências (a segunda é o `/auth/v1/user` no atender.ts).
//
//  Segredos (Edge Functions → Secrets no painel):
//      TMDB_KEY  a mesma chave v3 da `buscar-tmdb`
//  A `SUPABASE_URL` e as chaves do projeto o Supabase já injeta. A
//  secreta fica no servidor: não vai para VITE_*, bundle nem navegador.
//
//  Este arquivo é casca: toda decisão está em `atender.ts` e `fonte.ts`,
//  que rodam na suíte do projeto.
// ============================================================

import { criarAtendente } from "./atender.ts";

Deno.serve(criarAtendente({ get: (nome) => Deno.env.get(nome) }, fetch));
