// ---------- Ranking entre amigos ----------
// Montado a partir das estantes (que são legíveis entre amigos), e não
// da tabela de leituras — que é privada de cada um.

export function montarRanking(obrasPorPessoa, nomes, meuId) {
  const linhas = Object.entries(obrasPorPessoa).map(([uid, obras]) => {
    const caps = obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0);
    const finalizadas = obras.filter((o) => o.status === "finalizado").length;

    // atividade da última semana, medida pelo que foi mexido
    const semana = Date.now() - 7 * 86400000;
    const ativas = obras.filter((o) => new Date(o.updated_at).getTime() >= semana).length;

    return {
      uid,
      nome: uid === meuId ? "Você" : ((nomes[uid] && nomes[uid].nome) || "Leitor"),
      eu: uid === meuId,
      obras: obras.length,
      caps,
      finalizadas,
      ativas,
    };
  });

  return linhas.sort((a, b) => b.caps - a.caps);
}

// Posição de alguém no ranking (1 = primeiro).
export const posicaoDe = (ranking, uid) =>
  ranking.findIndex((l) => l.uid === uid) + 1;
