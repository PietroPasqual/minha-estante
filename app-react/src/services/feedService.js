import { sb } from "../lib/supabase";

// ---------- Camada de serviço: Feed ----------
// A tabela `atividades` só existe depois de rodar o
// supabase/atividades.sql. Até lá tudo aqui falha em silêncio, e é o
// certo: não publicar um evento social não pode impedir alguém de
// marcar um capítulo.

// Publica uma leva de eventos. Um insert só, e não um por evento:
// adicionar dez obras em lote seria dez requisições para gerar uma
// linha de feed.
export async function publicarAtividades(eventos) {
  const linhas = (eventos || []).filter((e) => e && e.tipo);
  if (!linhas.length) return;
  const { error } = await sb.from("atividades").insert(
    linhas.map((e) => ({
      tipo: e.tipo,
      obra_id: e.obra_id || null,
      // O assunto do `listou`. Nulo em todos os outros tipos, e o CHECK
      // do banco exige exatamente isso — ver listas-publicas.sql.
      colecao: e.colecao || null,
      dados: e.dados || {},
      // `created_at` vai junto quando o evento veio da fila: sem ele o
      // banco põe `now()`, que é a hora da SINCRONIZAÇÃO. O que
      // aconteceu na sexta apareceria no feed como se fosse de segunda.
      ...(e.quando ? { created_at: e.quando } : {}),
    }))
  );
  if (error) throw error;
}

// ---------- A página do feed ----------
// Cursor em (created_at, id) e nunca offset — ver o índice em
// supabase/atividades.sql para a medição que sustenta isso.
//
// O join de obras é FROUXO (sem `!inner`), e isso mudou por causa do
// `listou`: ele não é sobre uma obra e tem `obra_id` nulo, então o join
// estrito o descartava — a lista publicada nunca chegava ao feed.
//
// O que o `!inner` fazia (sumir com o evento cuja obra a RLS esconde)
// não se perdeu: virou regra no `agruparFeed`. Está lá, e não aqui,
// porque a página precisa voltar CRUA — `temMais` e `cursorDe` decidem a
// paginação pela contagem que o banco devolveu.
export async function paginaDoFeed(ids, cursor, limite = 20) {
  if (!ids || !ids.length) return [];
  let q = sb
    .from("atividades")
    .select("id,user_id,tipo,obra_id,colecao,dados,created_at,obras(id,name,tipo,cover_url)")
    .in("user_id", ids)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite);

  // A forma composta `(created_at, id) < (a, b)` não existe no
  // PostgREST, então ela vira o mesmo em OR: ou a data é menor, ou a
  // data empata e o id é menor. É o que o índice composto atende.
  if (cursor && cursor.created_at && cursor.id) {
    q = q.or(
      `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`
    );
  }

  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
