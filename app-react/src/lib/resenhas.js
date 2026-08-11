// ---------- Resenha: o texto livre sobre uma obra ----------
// Pura, como o resto de `lib/`: quem grava é o estanteSlice, quem
// desenha é HistoricoModal.jsx. Ver supabase/resenhas.sql para o porquê
// de morar como coluna em `obras`, editável, e não como evento.

// O teto acompanha a constraint do banco (obras_resenha_tamanho).
export const LIMITE_RESENHA = 2000;

// O teto do TRECHO que vai para o feed, dentro de `atividades.dados`
// (que tem seu próprio teto de 500 caracteres — ver atividades.sql).
// Bem mais folgado que a legenda de um post (280): uma resenha de
// verdade merece mais que uma legenda, mas ainda precisa caber num
// resumo, não no texto inteiro.
export const LIMITE_TRECHO_FEED = 240;

// Vazio (ou só espaço) não é resenha — a mesma regra do comentário.
export function resenhaValida(texto) {
  const limpo = (texto || "").trim();
  return limpo.length > 0 && limpo.length <= LIMITE_RESENHA;
}

// O que vai para `dados.trecho` ao publicar o evento `resenhou`. Corta
// no limite e avisa com "…" — sem tentar parar numa palavra inteira,
// que é precisão que o feed não pede de volta.
export function trechoDaResenha(texto, limite = LIMITE_TRECHO_FEED) {
  const limpo = (texto || "").trim();
  if (limpo.length <= limite) return limpo;
  return limpo.slice(0, limite).trimEnd() + "…";
}
