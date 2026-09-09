// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: a nota da comunidade ----------
// A média que os OUTROS usuários do Estanty deram a uma obra do catálogo
// compartilhado. Quem calcula é o banco, numa função `security definer`
// — ver supabase/notas-comunidade.sql para o motivo e para o mínimo de
// três notas, que mora LÁ e não aqui.

// ---------- a função pode simplesmente não existir ----------
// Ela só passa a existir depois de alguém rodar o notas-comunidade.sql
// no painel. Antes disso o PostgREST responde 404/42883, e o app precisa
// continuar inteiro: o selo some do card, e nada mais muda.
//
// Mesmo padrão do `temCatalogo` no socialService, e pelo mesmo motivo:
// uma tentativa perdida por sessão, e nada quebra — nem antes de rodar o
// SQL, nem depois.
let temFuncao = true;

/** @param {{code?: string, message?: string}|null|undefined} erro */
const funcaoAusente = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    /could not find|does not exist|schema cache/i.test(erro.message || ""));

// ---------- o teto de 50 é do banco, e por isso aqui se FATIA ----------
// A função corta em `midias[1:50]` para que nenhuma chamada varra a
// tabela inteira — ver o comentário no SQL. Uma estante grande tem mais
// que 50 obras do catálogo, e mandar as 200 de uma vez não daria erro:
// daria as 50 primeiras em silêncio, e o selo sumiria de tudo que ficou
// para trás sem nada indicando o motivo.
//
// Cortar aqui em vez de aumentar o teto lá mantém o limite por chamada
// intacto: continua não existindo uma requisição capaz de varrer tudo.
const TETO_POR_CHAMADA = 50;

/**
 * @template T
 * @param {T[]} lista
 * @param {number} tamanho
 * @returns {T[][]}
 */
const fatiar = (lista, tamanho) => {
  const fatias = [];
  for (let i = 0; i < lista.length; i += tamanho) fatias.push(lista.slice(i, i + tamanho));
  return fatias;
};

// Recebe os `midia_id` das obras da tela e devolve um mapa
// `{ [midiaId]: { media, n } }`. Só vêm as que passaram do mínimo — o
// banco não devolve as outras, então "não está no mapa" quer dizer
// "ainda não há notas suficientes", e a tela não desenha nada.
/**
 * @param {(string|null|undefined)[]|null|undefined} midiaIds
 * @returns {Promise<Record<string, { media: number, n: number }>>}
 */
export async function notasDaComunidade(midiaIds) {
  const ids = [...new Set((midiaIds || []).filter(Boolean))];
  if (!temFuncao || !ids.length) return {};

  /** @type {Record<string, { media: number, n: number }>} */
  const mapa = {};

  // `Promise.all` e não um `for await`: as fatias não dependem umas das
  // outras, e uma estante de 200 obras viraria quatro esperas em fila.
  const respostas = await Promise.all(
    fatiar(ids, TETO_POR_CHAMADA).map((fatia) => sb.rpc("notas_da_comunidade", { midias: fatia }))
  );

  for (const { data, error } of respostas) {
    if (error) {
      if (funcaoAusente(error)) temFuncao = false;
      // Sem nota é melhor que erro na cara: este número é enfeite
      // informativo, não pode derrubar a estante. As outras fatias que
      // deram certo continuam valendo.
      continue;
    }
    for (const linha of data || []) {
      if (!linha || !linha.midia_id) continue;
      mapa[linha.midia_id] = { media: Number(linha.media), n: Number(linha.n) };
    }
  }
  return mapa;
}
