// ---------- O feed: agrupar antes de mostrar ----------
// A tabela `atividades` guarda um evento por vez que algo acontece. A
// tela não mostra um por um — mostra o que dá para ler.
//
// ---------- por que agrupar, se não existe evento por capítulo ----------
// A regra clássica ("quem lê 12 capítulos numa noite geraria 12 posts")
// não se aplica aqui, porque não geramos evento por capítulo: ver o
// cabeçalho de supabase/atividades.sql. Não gerar protege melhor do que
// agrupar depois.
//
// O volume neste app nasce de OUTRO lugar: adicionar obras em lote.
// Importar uma lista, ou passar a tarde cadastrando o que já se lia,
// vira dezenas de `adicionou` no mesmo dia. Sem agrupamento, uma pessoa
// nova enterra o feed de todo mundo no dia em que se cadastra.
//
// ---------- o que se agrupa e o que não ----------
// Só os eventos de VOLUME, e só do mesmo autor, mesmo tipo, mesmo dia:
//
//   adicionou  entra em lote por natureza
//   favoritou  idem — dá para favoritar dez de uma vez
//
// Os outros ficam um por linha, de propósito. "Finalizou 3 obras hoje"
// esconde justamente o que interessa: QUAIS. Terminar uma obra é o
// evento mais raro e mais comentável do app, e amontoá-lo com outros
// dois é jogar fora o motivo de o feed existir.
//
// ---------- o dia é o do relógio de quem lê ----------
// Sempre `diaLocal`, nunca `toISOString().slice(0,10)`. Um evento das
// 22h de terça no Brasil já é quarta em UTC — e o agrupamento por dia
// partiria a noite de alguém em dois. Ver lib/datas.js.

import { diaLocal } from "./datas";

// Os tipos que se acumulam. Os outros nunca se juntam.
export const AGRUPAVEIS = new Set(["adicionou", "favoritou"]);

// Uma linha do feed. `eventos` traz sempre o conjunto — mesmo com um
// só —, para a tela não precisar de dois caminhos de renderização.
const linha = (eventos) => ({
  id: eventos[0].id,
  user_id: eventos[0].user_id,
  tipo: eventos[0].tipo,
  quando: eventos[0].created_at,
  dia: diaLocal(eventos[0].created_at),
  eventos,
  n: eventos.length,
});

// ---------- Agrupa uma página de eventos ----------
// Espera a lista JÁ ordenada do mais recente para o mais antigo, que é
// como o banco devolve (ver o índice em atividades.sql). Não reordena:
// reordenar aqui esconderia um erro de consulta em vez de deixá-lo
// aparecer.
//
// Agrupa só o que está ENCOSTADO. Dois `adicionou` do mesmo dia com um
// `finalizou` no meio continuam duas linhas — juntá-los teria de mover
// um evento para fora do lugar dele na ordem, e a linha do tempo
// deixaria de ser uma linha do tempo.
export function agruparFeed(eventos) {
  const lista = (Array.isArray(eventos) ? eventos : []).filter((e) => e && e.created_at);
  const linhas = [];
  let atual = null;

  for (const ev of lista) {
    const podeJuntar =
      atual &&
      AGRUPAVEIS.has(ev.tipo) &&
      atual[0].tipo === ev.tipo &&
      atual[0].user_id === ev.user_id &&
      diaLocal(atual[0].created_at) === diaLocal(ev.created_at);

    if (podeJuntar) {
      atual.push(ev);
    } else {
      atual = [ev];
      linhas.push(atual);
    }
  }
  return linhas.map(linha);
}

// ---------- O cursor ----------
// Paginação por (created_at, id) e nunca por offset. Offset relê e
// descarta as linhas puladas — a página 10 custa dez vezes a página 1 —
// e ainda pula ou repete item quando alguém publica entre uma página e
// outra, que num feed acontece o tempo todo.
//
// O `id` entra junto porque `created_at` EMPATA: uma importação em lote
// grava várias linhas no mesmo instante. Medido contra PostgreSQL 16
// com 25 eventos, seis deles empatados: com o id no cursor, 25 de 25
// vistas e nenhuma repetida; só com `created_at`, 20 de 25 — as cinco
// que sumiram eram as empatadas na borda da página.
//
// Sai do ÚLTIMO EVENTO, não da última linha: a linha agrupada
// representa vários, e usar o primeiro deles mandaria o banco devolver
// de novo os outros do mesmo grupo.
export function cursorDe(eventos) {
  const lista = Array.isArray(eventos) ? eventos : [];
  const ultimo = lista[lista.length - 1];
  if (!ultimo || !ultimo.created_at || !ultimo.id) return null;
  return { created_at: ultimo.created_at, id: ultimo.id };
}

// Se a página veio cheia, há mais para buscar. Vem da contagem de
// EVENTOS e não de linhas: vinte eventos que viraram três linhas ainda
// são uma página cheia, e parar aí deixaria o feed curto sem motivo.
export const temMais = (eventos, limite) => (eventos || []).length >= limite;
