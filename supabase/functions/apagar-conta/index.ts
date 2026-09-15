// ============================================================
//  Apagar a conta
//
//  Publicar:
//      npx supabase functions deploy apagar-conta
//
//  SEM --no-verify-jwt, e isso não é detalhe: o gateway confere a
//  assinatura do token, e é essa conferência que permite confiar no
//  `sub`. Com `--no-verify-jwt`, qualquer pessoa montaria um token com o
//  `sub` de outra e apagaria a conta dela.
//
//  Precisa do segredo:
//      npx supabase secrets set SUPABASE_SERVICE_ROLE_KEY=...
//
//  Ela é a chave que ignora RLS e abre o banco inteiro — é justamente
//  por isso que a exclusão não pode acontecer no navegador.
//
//  ---------- este arquivo é casca, de propósito ----------
//  Toda decisão está em `plano.ts` e `executar.ts`, que não importam
//  `Deno` nem `createClient` e rodam na suíte do projeto. O que sobra
//  aqui é o que não dá para testar sem publicar: montar o cliente,
//  traduzir cada operação para uma chamada, devolver JSON.
//
//  Quem mexer aqui: se der vontade de escrever um `if` neste arquivo,
//  ele provavelmente pertence ao `executar.ts`.
// ============================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  erroInterno,
  recusarExcesso,
  recusarMetodo,
  resposta,
  subDoToken,
  criarLimite,
  identificarChamador,
} from "../_compartilhado/porteiro.ts";
import { contaAApagar } from "./plano.ts";
import { executarExclusao, Operacoes } from "./executar.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) => resposta(corpo, status, CORS);

// Apagar a própria conta é ato único. O limite existe contra o laço
// acidental, não contra abuso: quem já apagou não tem o que repetir.
const JANELA_MS = 60_000;
const permitir = criarLimite({ janelaMs: JANELA_MS, maximo: 5 });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const metodoRuim = recusarMetodo(req, ["POST", "OPTIONS"], CORS);
  if (metodoRuim) return metodoRuim;

  if (!permitir(identificarChamador(req))) return recusarExcesso(CORS, JANELA_MS);

  // O `sub` do token, e nada mais. O corpo nem é lido: ver o
  // `contaAApagar` no plano.ts, e o teste que prova que mandar o
  // `user_id` de outra pessoa não muda nada.
  const auth = req.headers.get("authorization") || "";
  const uid = contaAApagar(subDoToken(auth.replace(/^Bearer\s+/i, "")), null);
  if (!uid) return json({ erro: "não autorizado" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const chave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !chave) {
    // Segredo faltando é recusa, e não liberação — o mesmo princípio do
    // `segredoConfere` no `autorizacao.ts`. Uma função que segue sem a
    // chave só conseguiria apagar pela metade.
    return erroInterno(CORS);
  }

  const admin = createClient(url, chave, { auth: { persistSession: false } });

  const ops: Operacoes = {
    async anularCapas(padrao) {
      const { error } = await admin
        .from("obras")
        .update({ cover_url: null })
        .like("cover_url", padrao);
      if (error) throw error;
    },

    async listarArquivos(balde, pasta) {
      const { data, error } = await admin.storage.from(balde).list(pasta, { limit: 1000 });
      if (error) throw error;
      return (data || []).map((a) => `${pasta}${a.name}`);
    },

    async apagarArquivos(balde, caminhos) {
      const { error } = await admin.storage.from(balde).remove(caminhos);
      if (error) throw error;
    },

    async anonimizarDenuncias(quem) {
      // Duas colunas, dois updates: a mesma pessoa pode ser denunciante
      // numa linha e alvo em outra.
      //
      // Isto exigia o `alter table` da seção 4.2, aplicado em
      // 15/09/2026: `denuncias.denunciante_id` era `not null`, e sem o
      // afrouxamento o update estourava, o passo entrava em `faltou` e o
      // Auth NÃO era apagado — que era o comportamento certo para a
      // pendência. As duas colunas aceitam nulo agora.
      const a = await admin
        .from("denuncias")
        .update({ denunciante_id: null })
        .eq("denunciante_id", quem);
      if (a.error) throw a.error;
      const b = await admin
        .from("denuncias")
        .update({ alvo_dono_id: null })
        .eq("alvo_dono_id", quem);
      if (b.error) throw b.error;
    },

    async apagarUsuario(quem) {
      const { error } = await admin.auth.admin.deleteUser(quem);
      if (error) throw error;
    },
  };

  try {
    const resultado = await executarExclusao(ops, uid);
    // 200 mesmo com pendência: a tela lê `faltou` e decide o que dizer.
    // Um 500 aqui esconderia o que DEU certo, e a pessoa repetiria o que
    // já estava feito sem saber.
    return json(resultado);
  } catch {
    return erroInterno(CORS);
  }
});
