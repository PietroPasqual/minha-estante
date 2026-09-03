// ---------- Ranking entre amigos ----------
// Montado a partir das estantes (que são legíveis entre amigos), e não
// da tabela de leituras — que é privada de cada um.

import { totalLido, totalLidoDeTipos } from "./helpers";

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
  return ordenarComPosicao(linhas);
}

// Posição de alguém no ranking (1 = primeiro).
export const posicaoDe = (ranking, uid) => ranking.findIndex((l) => l.uid === uid) + 1;


// ---------- o mesmo ranking, a partir do que o banco somou ----------
// `montarRanking` acima recebe a ESTANTE INTEIRA de cada pessoa e soma
// no navegador. Isso significava baixar toda obra de todo amigo — 30
// amigos de 200 obras são 6.000 linhas — para produzir 30 números.
//
// `resumo_dos_amigos` devolve os números prontos. Esta função monta as
// mesmas linhas a partir deles, e a SUA continua saindo da estante que
// já está na memória: ela muda na hora, sem ir à rede.
//
// A ordenação e o cálculo de posição são os mesmos, e de propósito
// ficam num lugar só (`ordenarComPosicao`): o empate que dava duas
// medalhas de ouro foi corrigido uma vez, e não pode voltar por uma
// segunda implementação.
/**
 * @param {Record<string, {obras:number,caps:number,finalizadas:number,ativas:number,porTipo:Record<string,number>}>} resumos
 * @param {object[]} minhasObras
 * @param {Record<string, {nome?: string}>} nomes
 * @param {string} meuId
 */
export function montarRankingDeResumos(resumos, minhasObras, nomes, meuId) {
  const semana = Date.now() - 7 * 86400000;
  const minhas = minhasObras || [];

  const linhas = Object.entries(resumos || {}).map(([uid, r]) => ({
    uid,
    nome: (nomes[uid] && nomes[uid].nome) || "Leitor",
    eu: false,
    obras: r.obras,
    caps: r.caps,
    lido: totalLidoDeTipos(r.porTipo),
    finalizadas: r.finalizadas,
    ativas: r.ativas,
  }));

  // A sua linha, da memória — o mesmo cálculo do `montarRanking`.
  linhas.push({
    uid: meuId,
    nome: "Você",
    eu: true,
    obras: minhas.length,
    caps: minhas.reduce((s, o) => s + (Number(o.chapter) || 0), 0),
    lido: totalLido(minhas),
    finalizadas: minhas.filter((o) => o.status === "finalizado").length,
    ativas: minhas.filter((o) => new Date(o.updated_at).getTime() >= semana).length,
  });

  return ordenarComPosicao(linhas);
}

// A posição sai do TOTAL, e não da ordem na lista: dois com o mesmo
// número ocupam o mesmo lugar, e o seguinte pula. Pelo índice, duas
// pessoas empatadas recebiam 🥇 e 🥈 — numa tela que existe para
// comparar, é o que não pode errar.
function ordenarComPosicao(linhas) {
  return linhas
    .sort((a, b) => b.caps - a.caps)
    .map((l, _i, todas) => ({ ...l, pos: todas.filter((o) => o.caps > l.caps).length + 1 }));
}
