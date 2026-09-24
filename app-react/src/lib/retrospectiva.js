// @ts-check
// ---------- A retrospectiva do ano — a conta, sem tela ----------
// Recebe as obras, as leituras desde o começo do ano e (quando há) os
// totais de sempre, e devolve os números que a `RetrospectivaModal`
// desenha e o `cartaoRetrospectiva` pinta. Nada de React, nada de rede.
//
// ---------- o ano é o LOCAL, como no `anos.js` ----------
// Um carimbo de 2025-01-01T02:00:00Z é 31/12/2024 no Brasil: para quem
// leu, aquilo aconteceu em 2024. Toda pergunta de "em que ano" aqui usa
// `getFullYear()` no fuso do aparelho — e a virada de fuso tem teste.
//
// ---------- de onde vem cada número, e o que ele NÃO sabe ----------
// `leituras` são as linhas de `leituras` desde 1º de janeiro do ano
// pedido até agora (`leiturasDesde`). Elas dão os totais por tipo, o
// mês mais ativo, a maratona e a sequência. As obras dão o que começou e
// terminou (pelas datas que `lib/releitura.js` já sabe ler) e a nota. Os
// totais de sempre (`estatisticas_publicas`) dão o nível — quando a
// função está no banco; sem ela, a tela de nível não aparece.
//
// As conquistas "do ano" são uma RECONSTRUÇÃO, e o nome importa: o app
// não guarda quando cada uma foi ganha. O que dá para saber é o que
// estava desbloqueado no fim do ano e o que estava no começo, refazendo
// a estante de então (obras registradas até a data, com os capítulos
// lidos depois dela descontados). Favorito, nota e tag não têm data e
// entram como estão hoje — está escrito no teste, e na tela.

import { TIPOS } from "./helpers";
// A janela e as datas moram num arquivo sem dependência nenhuma, porque
// a LOJA precisa delas — ver o cabeçalho de lá.
import { MESES, anosDisponiveis, diaPorExtenso, inicioDoAno } from "./anosDaRetrospectiva";
import { diaLocal } from "./datas";
import { BALDE_DO_TIPO, nivelDosTotais, totaisPorUnidade } from "./nivel";
import { maiorMaratona, obrasDoDia } from "./maratona";
import { melhorStreak } from "./streak";
import { datasDeFim, datasDeReleitura, inicioDaPrimeira } from "./releitura";
import { porGenero } from "./estatisticas";
import { tagsVisiveis } from "./arquivo";
import { CONQUISTAS, calcularStats, idsDesbloqueados } from "./conquistas";

// Reexportadas para quem pensa na retrospectiva como um arquivo só.
export { MESES, anosDisponiveis, diaPorExtenso, inicioDoAno };

/** @param {unknown} iso */
const anoDe = (iso) => {
  const t = new Date(/** @type {any} */ (iso)).getTime();
  return isNaN(t) ? null : new Date(t).getFullYear();
};
/** @param {unknown} iso */
const mesDe = (iso) => new Date(/** @type {any} */ (iso)).getMonth();

/**
 * @typedef {{ delta?: number|string|null, created_at?: string|null, obra_id?: string|null }} Leitura
 * @typedef {{ capitulos: number, episodios: number, paginas: number, minutos: number }} Totais
 */

/**
 * Só as leituras que caíram no ano, e com delta que é número.
 * @param {Leitura[]|null|undefined} leituras
 * @param {number} ano
 * @returns {Leitura[]}
 */
function leiturasDoAno(leituras, ano) {
  return (leituras || []).filter(
    (l) => l && Number.isFinite(Number(l.delta)) && anoDe(l.created_at) === ano
  );
}

/**
 * As leituras DEPOIS do fim do ano (só existem para o ano anterior).
 * @param {Leitura[]|null|undefined} leituras
 * @param {number} ano
 * @returns {Leitura[]}
 */
function leiturasDepois(leituras, ano) {
  return (leituras || []).filter((l) => l && (anoDe(l.created_at) ?? 0) > ano);
}

/**
 * Subtrai totais, sem deixar negativo: a conta reconstrói o passado.
 * @param {Totais} a
 * @param {Totais} b
 * @returns {Totais}
 */
function menos(a, b) {
  const s = (/** @type {unknown} */ x) => Math.max(0, Number(x) || 0);
  return {
    capitulos: Math.max(0, s(a.capitulos) - s(b.capitulos)),
    episodios: Math.max(0, s(a.episodios) - s(b.episodios)),
    paginas: Math.max(0, s(a.paginas) - s(b.paginas)),
    minutos: Math.max(0, s(a.minutos) - s(b.minutos)),
  };
}

// ---------- a estante como ela era numa data ----------
// Obra registrada até ali, com os capítulos lidos DEPOIS dela
// descontados, e sem o carimbo de "finalizado" se todos os fins são
// posteriores. É o suficiente para `calcularStats` responder o que
// estava desbloqueado então — com as ressalvas escritas no cabeçalho.
/**
 * @param {any[]} obras
 * @param {Leitura[]} leituras
 * @param {Date} instante
 * @returns {any[]}
 */
function estanteEm(obras, leituras, instante) {
  const limite = instante.getTime();
  const lidoDepois = new Map();
  for (const l of leituras || []) {
    const t = new Date(/** @type {any} */ (l && l.created_at)).getTime();
    if (!l || !l.obra_id || isNaN(t) || t <= limite) continue;
    lidoDepois.set(l.obra_id, (lidoDepois.get(l.obra_id) || 0) + (Number(l.delta) || 0));
  }
  return (obras || []).flatMap((/** @type {any} */ o) => {
    if (!o) return [];
    const registro = new Date(o.created_at).getTime();
    if (!isNaN(registro) && registro > limite) return [];
    const fins = datasDeFim(o).filter((d) => new Date(d).getTime() <= limite);
    const terminadaEntao = fins.length > 0 || (o.status === "finalizado" && !datasDeFim(o).length);
    const chapter = Math.max(0, (Number(o.chapter) || 0) - (lidoDepois.get(o.id) || 0));
    return [
      {
        ...o,
        chapter,
        status: o.status === "finalizado" && !terminadaEntao ? "lendo" : o.status,
        finalizacoes: fins,
      },
    ];
  });
}

/**
 * A retrospectiva inteira.
 *
 * @param {object} p
 * @param {number} p.ano
 * @param {any[]} p.obras  a estante inteira, arquivadas incluídas
 * @param {Leitura[]} p.leituras  desde 1º de janeiro do ano até hoje
 * @param {Totais|null} [p.totaisAgora]  os quatro totais de sempre, ou nulo sem a RPC
 * @param {Date} [p.hoje]
 */
export function calcularRetrospectiva({ ano, obras, leituras, totaisAgora = null, hoje }) {
  const agora = hoje || new Date();
  const doAno = leiturasDoAno(leituras, ano);
  const lista = (obras || []).filter(Boolean);

  // ---------- totais por tipo ----------
  // O `TIPOS` é um objeto com seis chaves conhecidas, e o tipo de uma
  // obra é texto vindo do banco: indexar um pelo outro é exatamente o
  // que o `if` acima confere, e o molde só precisa saber disso.
  const tipos = /** @type {Record<string, { label: string, unidade: string }>} */ (TIPOS);
  const tipoDe = new Map(lista.map((o) => [o.id, o.tipo || "manga"]));
  /** @type {Map<string, number>} */
  const porTipoMapa = new Map();
  for (const l of doAno) {
    const tipo = String(tipoDe.get(l.obra_id) || "");
    if (!tipo || !tipos[tipo]) continue;
    porTipoMapa.set(tipo, (porTipoMapa.get(tipo) || 0) + Number(l.delta));
  }
  const porTipo = [...porTipoMapa.entries()]
    .filter(([, total]) => total > 0)
    .map(([tipo, total]) => ({
      tipo,
      label: tipos[tipo].label,
      unidade: tipos[tipo].unidade,
      total,
    }))
    .sort((a, b) => b.total - a.total);
  const totais = totaisPorUnidade(doAno, lista);

  // ---------- começadas e terminadas ----------
  const iniciadas = lista.filter((o) => {
    const inicio = inicioDaPrimeira(
      o,
      doAno.filter((/** @type {Leitura} */ l) => l.obra_id === o.id)
    );
    if (inicio && anoDe(inicio.quando) === ano) return true;
    return datasDeReleitura(o).some((d) => anoDe(d) === ano);
  });
  const finalizadas = lista.filter((o) => datasDeFim(o).some((d) => anoDe(d) === ano));

  // ---------- o mês mais ativo ----------
  const porMes = new Array(12).fill(0);
  for (const l of doAno) porMes[mesDe(l.created_at)] += Number(l.delta);
  /** @type {{ mes: number, nome: string, total: number }|null} */
  let mesMaisAtivo = null;
  porMes.forEach((total, mes) => {
    // `>=`: empate fica com o mês mais recente, como o melhor ano.
    if (total > 0 && (!mesMaisAtivo || total >= mesMaisAtivo.total))
      mesMaisAtivo = { mes, nome: MESES[mes], total };
  });

  // ---------- maratona e sequência ----------
  const maratona = maiorMaratona(doAno);
  const obrasDaMaratona = obrasDoDia(doAno, lista, maratona.dia);
  const melhorSequencia = melhorStreak(doAno);

  // ---------- a nota média das que terminou ----------
  const notas = finalizadas.map((o) => Number(o.rating)).filter((n) => Number.isFinite(n) && n > 0);
  const notaMedia = notas.length
    ? {
        media: Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10,
        n: notas.length,
      }
    : null;

  // ---------- o gênero (ou a tag) mais frequente ----------
  // Entre as obras que a pessoa TOCOU no ano: começou, terminou ou leu.
  const tocadas = new Set([
    ...iniciadas.map((o) => o.id),
    ...finalizadas.map((o) => o.id),
    ...doAno.map((/** @type {Leitura} */ l) => l.obra_id),
  ]);
  const obrasDoAno = lista.filter((o) => tocadas.has(o.id));
  const generos = porGenero(obrasDoAno).sort((a, b) => b.n - a.n);
  /** @type {{ nome: string, n: number, tipo: "genero"|"tag" }|null} */
  let maisFrequente = generos.length
    ? { nome: generos[0].genero, n: generos[0].n, tipo: "genero" }
    : null;
  if (!maisFrequente) {
    const tags = new Map();
    for (const o of obrasDoAno)
      for (const t of tagsVisiveis(o)) tags.set(t, (tags.get(t) || 0) + 1);
    const top = [...tags.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) maisFrequente = { nome: top[0], n: top[1], tipo: "tag" };
  }

  // ---------- as conquistas do ano (reconstruídas) ----------
  const fimDoAno = new Date(Math.min(agora.getTime(), new Date(ano + 1, 0, 1).getTime() - 1));
  const inicioDoAnoData = new Date(ano, 0, 1);
  const antes = new Set(
    idsDesbloqueados(calcularStats(estanteEm(lista, leituras, inicioDoAnoData)))
  );
  const depois = idsDesbloqueados(calcularStats(estanteEm(lista, leituras, fimDoAno)));
  const conquistasDoAno = depois
    .filter((id) => !antes.has(id))
    .map((id) => CONQUISTAS.find((c) => c.id === id))
    .filter(Boolean);

  // ---------- o nível, no começo e no fim ----------
  // `totaisAgora` é a foto de HOJE. O fim do ano é hoje menos o que veio
  // depois dele (zero para o ano corrente); o começo é o fim menos o
  // próprio ano.
  let nivel = null;
  if (totaisAgora) {
    const fim = menos(totaisAgora, totaisPorUnidade(leiturasDepois(leituras, ano), lista));
    const inicio = menos(fim, totais);
    nivel = { inicio: nivelDosTotais(inicio), fim: nivelDosTotais(fim) };
  }

  const vazio = doAno.length === 0 && iniciadas.length === 0 && finalizadas.length === 0;

  return {
    ano,
    vazio,
    totais,
    porTipo,
    iniciadas,
    finalizadas,
    mesMaisAtivo,
    // `obras` são pares `{ obra, total }` — é o que o `obrasDoDia`
    // devolve, e a tela mostra quanto de cada uma naquele dia.
    maratona: { total: maratona.total, dia: maratona.dia, obras: obrasDaMaratona },
    melhorSequencia,
    notaMedia,
    maisFrequente,
    conquistasDoAno,
    nivel,
    // A data por extenso do dia da maratona, para a tela e para o
    // cartão dizerem a mesma coisa.
    diaDaMaratona: maratona.dia ? diaPorExtenso(maratona.dia) : null,
    hoje: diaLocal(agora),
  };
}

// Só para o balde por tipo ser reaproveitado pelo cartão sem importar o
// nivel.js de novo.
export { BALDE_DO_TIPO };
