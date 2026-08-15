// ---------- Ranking entre amigos ----------
// Montado a partir das estantes (que são legíveis entre amigos), e não
// da tabela de leituras — que é privada de cada um.

import { totalLido } from "./helpers";

export function montarRanking(obrasPorPessoa, nomes, meuId) {
  const linhas = Object.entries(obrasPorPessoa).map(([uid, obras]) => {
    // `caps` continua sendo a soma crua de tudo, porque é ela que ORDENA
    // o ranking — trocar por texto tiraria a comparação. Ela mistura
    // capítulo, episódio e minuto, o que já é discutível, mas mexer no
    // critério é outra conversa.
    //
    // `lido` é só a versão honesta para a TELA: antes ela escrevia "cap."
    // em cima dessa soma, e num amigo que só vê série o número saía com
    // o nome errado.
    const caps = obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0);
    const lido = totalLido(obras);
    const finalizadas = obras.filter((o) => o.status === "finalizado").length;

    // atividade da última semana, medida pelo que foi mexido
    const semana = Date.now() - 7 * 86400000;
    const ativas = obras.filter((o) => new Date(o.updated_at).getTime() >= semana).length;

    return {
      uid,
      nome: uid === meuId ? "Você" : (nomes[uid] && nomes[uid].nome) || "Leitor",
      eu: uid === meuId,
      obras: obras.length,
      caps,
      lido,
      finalizadas,
      ativas,
    };
  });

  // A posição sai do TOTAL, e não da ordem na lista: dois com o mesmo
  // número ocupam o mesmo lugar, e o seguinte pula. Pelo índice, duas
  // pessoas empatadas recebiam 🥇 e 🥈 — mesmo defeito que a Trilha
  // tinha, e numa tela que existe para comparar é o que não pode errar.
  return linhas
    .sort((a, b) => b.caps - a.caps)
    .map((l, _i, todas) => ({ ...l, pos: todas.filter((o) => o.caps > l.caps).length + 1 }));
}

// Posição de alguém no ranking (1 = primeiro).
export const posicaoDe = (ranking, uid) => ranking.findIndex((l) => l.uid === uid) + 1;
