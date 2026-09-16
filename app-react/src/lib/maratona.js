// ---------- A maior maratona ----------
// O dia em que a pessoa mais leu: quantos capítulos, e quais obras.
//
// ---------- este arquivo é um GÊMEO, e a palavra importa ----------
// A conta oficial é a da `estatisticas_publicas` (supabase/
// perfil-fase-2-leitura.sql): é ela que responde para quem visita, e é
// ela que enxerga o histórico INTEIRO. O app só guarda os últimos seis
// meses (`leiturasRecentes`), então esta função não substitui aquela —
// ela existe para o dia em que a função não está no banco (rule: o app
// roda antes da migração) e para a tela dizer algo enquanto a resposta
// não chega.
//
// Por serem duas contas da mesma coisa, elas têm de bater REGRA A REGRA,
// e é isso que o `maratona.test.js` guarda: a fixture de lá é a mesma do
// bloco 11 do `supabase/instalacao/provas.sql`, com os mesmos números
// esperados dos dois lados.
//
// As quatro regras, na ordem em que o SQL as escreve:
//
//   1. o dia é o dia LOCAL, e não o UTC — `at time zone fuso` lá,
//      `diaLocal()` aqui. Sem isso quem lê à noite no Brasil tem metade
//      das leituras contadas no dia seguinte;
//   2. soma `delta`, e não conta linhas: marcar "li até o 12" de uma vez
//      é uma linha com delta 5;
//   3. dia que soma zero ou menos não entra. Em tese não existe (a
//      tabela tem `delta > 0`), mas a constraint é `NOT VALID` e nunca
//      foi conferida contra o que já estava lá;
//   4. o maior é por total, e o desempate é pelo dia MAIS RECENTE
//      (`order by total desc, dia desc`) — porque entre dois empates a
//      pessoa reconhece o de ontem, não o de 2023.

import { diaLocal } from "./datas";

/**
 * Soma por dia local. Exportada porque o mapa da maratona e o teste
 * querem ver o agrupamento, e não só o vencedor.
 *
 * @param {any[]|null|undefined} leituras  linhas com `delta` e `created_at`
 * @returns {Map<string, number>} dia "AAAA-MM-DD" → total
 */
export function totalPorDia(leituras) {
  const porDia = new Map();
  for (const l of leituras || []) {
    const delta = Number(l && l.delta);
    if (!Number.isFinite(delta)) continue;
    const dia = diaLocal(l.created_at);
    porDia.set(dia, (porDia.get(dia) || 0) + delta);
  }
  return porDia;
}

/**
 * O dia de maior leitura.
 *
 * Devolve sempre um objeto, e `dia: null` quando não há nada — o mesmo
 * formato da RPC, que responde `maior_maratona = 0` e `maior_maratona_dia
 * = null` para quem nunca marcou capítulo. Duas formas de "vazio" dariam
 * dois caminhos na tela.
 *
 * @param {any[]|null|undefined} leituras
 * @returns {{ total: number, dia: string|null }}
 */
export function maiorMaratona(leituras) {
  let melhorDia = null;
  let melhorTotal = 0;
  for (const [dia, total] of totalPorDia(leituras)) {
    if (total <= 0) continue;
    // `>` no total e `>` no dia: empate fica com o mais recente, que é o
    // `order by total desc, dia desc` do SQL.
    if (total > melhorTotal || (total === melhorTotal && melhorDia !== null && dia > melhorDia)) {
      melhorTotal = total;
      melhorDia = dia;
    }
  }
  return { total: melhorDia === null ? 0 : melhorTotal, dia: melhorDia };
}

/**
 * As obras daquele dia, da que mais rendeu para a que menos.
 *
 * ---------- só o dono vê esta parte ----------
 * A RPC devolve o dia e o total, e mais nada: `leituras` é histórico
 * privado, com uma linha por capítulo e hora, e nada nesta fase abre o
 * que hoje está fechado. Quem visita vê "312 capítulos em 4 de janeiro";
 * quais obras foram, só quem leu.
 *
 * Leitura de obra apagada some da lista (não há o que mostrar) mas
 * continua contando no total — é a mesma escolha do SQL, que soma sem
 * fazer join com `obras`: a leitura aconteceu.
 *
 * @param {any[]|null|undefined} leituras
 * @param {any[]|null|undefined} obras
 * @param {string|null} dia
 */
export function obrasDoDia(leituras, obras, dia) {
  if (!dia) return [];
  const porObra = new Map();
  for (const l of leituras || []) {
    const delta = Number(l && l.delta);
    if (!l || !l.obra_id || !Number.isFinite(delta) || delta <= 0) continue;
    if (diaLocal(l.created_at) !== dia) continue;
    porObra.set(l.obra_id, (porObra.get(l.obra_id) || 0) + delta);
  }

  const achar = new Map((obras || []).map((o) => [o.id, o]));
  return [...porObra.entries()]
    .flatMap(([id, total]) => {
      const obra = achar.get(id);
      return obra ? [{ obra, total }] : [];
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        String(a.obra.name || "").localeCompare(String(b.obra.name || ""), "pt-BR")
    );
}
