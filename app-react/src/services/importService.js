// @ts-check
import * as estanteService from "./estanteService";
import * as anilist from "./importers/anilist";
import * as mal from "./importers/mal";
import * as trakt from "./importers/trakt";
import * as csv from "./importers/csv";
import { lerBuscaCompartilhada } from "./buscaCompartilhadaService";
import { termoDeBusca, resultadoDeMidia, linhaDoCatalogoConfere } from "../lib/buscaCache";

// ---------- Camada de serviço: importar uma lista de fora ----------
// Recebe o que a prévia aprovou e grava. As regras (status, duplicata,
// o formato da obra) estão no lib/importar.js; ler a fonte é dos
// importers/. Aqui só sobra o que precisa de rede e de banco.

// ---------- A porta de entrada das fontes ----------
// A tela pede "leia o AniList do @fulano" sem saber que isso é uma
// consulta GraphQL, "leia este arquivo" sem saber que ele pode vir
// comprimido, e "leia o Trakt do @fulano" sem saber que isso são seis
// requisições atrás de uma Edge Function.
//
// A terceira fonte custou uma linha aqui, como o comentário antigo
// prometia — e uma na tela, que ele não previa: o Trakt pede um @, o
// MyAnimeList pede um arquivo, e a tela precisa saber qual campo
// mostrar. É por isso que a lista de fontes de lá passou a dizer o
// `campo` de cada uma em vez de perguntar "é o AniList?".
/**
 * @param {"anilist"|"mal"|"trakt"|"letterboxd"|"goodreads"|string} fonte
 * @param {any} alvo o nick, ou o arquivo — depende da fonte
 * @returns {Promise<any>}
 */
export function lerFonte(fonte, alvo) {
  if (fonte === "anilist") return anilist.lerLista(alvo);
  if (fonte === "mal") return mal.lerArquivo(alvo);
  if (fonte === "trakt") return trakt.lerLista(alvo);
  if (fonte === "letterboxd") return csv.lerLetterboxd(alvo);
  if (fonte === "goodreads") return csv.lerGoodreads(alvo);
  return Promise.reject(new Error("Fonte de importação desconhecida."));
}

// Dez por vez, o mesmo do backup e pelo mesmo motivo: uma de cada vez
// deixa uma lista de trezentas obras lentíssima, e trezentas de uma vez
// derrubam o banco.
const BLOCO = 10;

// ---------- O que o catálogo compartilhado ainda pode dar ----------
// O AniList entrega capa e total na própria resposta da lista. O export
// do MAL não tem capa nenhuma, e deixa `series_episodes` em 0 para série
// que ainda está no ar.
//
// Então: só para o que está FALTANDO, e só contra o catálogo — nunca
// contra a API externa. Trezentas obras seriam trezentas requisições
// numa fonte com limite, para preencher enfeite. Aqui é o banco dele
// mesmo, e a falha é silenciosa: sem capa a obra entra igual.
/**
 * @param {Record<string, any>} obra
 * @param {Record<string, any>} [entrada] a linha crua da fonte de fora
 * @returns {Promise<Record<string, any>>}
 */
async function completar(obra, entrada) {
  const faltaCapa = !obra.cover_url;
  // `last_chapter` só quando a obra NÃO está finalizada: preencher o
  // total de quem terminou no 1090 com o 1122 do catálogo deixaria a
  // obra "finalizada faltando 32", que é uma contradição que nem a trava
  // de status pega.
  const faltaTotal = !obra.last_chapter && obra.status !== "finalizado";
  if (!faltaCapa && !faltaTotal) return obra;

  const titulo = entrada && entrada.titulo;
  const termo = termoDeBusca(titulo);
  if (!termo) return obra;

  // Só a linha cujo título confere com o da lista importada: o cache é
  // escrito por qualquer conta, e sem isto uma escolha adulterada punha
  // a capa de OUTRA obra na estante de quem importou. Mesma regra do
  // `lerDoCatalogo` (capitulosService).
  const linhas = await lerBuscaCompartilhada(termo, obra.tipo);
  const achado = (linhas || [])
    .filter((l) => linhaDoCatalogoConfere(titulo, l))
    .map(resultadoDeMidia)
    .find(Boolean);
  if (!achado) return obra;

  const completa = { ...obra };
  if (faltaCapa && achado.capa) completa.cover_url = achado.capa;
  if (faltaTotal && achado.total > 0 && achado.total >= completa.chapter) {
    completa.last_chapter = achado.total;
  }
  return completa;
}

// ---------- A gravação ----------
// `itens` é o que a prévia aprovou: `[{ entrada, obra }]`. Devolve as
// obras criadas e quantas falharam — a tela conta o resto.
//
// ---------- por que NÃO passa pelo salvarObra ----------
// O caminho normal de criar obra publica um evento no feed
// (`eventoDeCriacao`). Importar trezentas obras despejaria trezentas
// linhas no feed de todos os amigos de uma vez — o oposto de um feed.
// Uma importação é UM acontecimento, e por enquanto nem esse é
// publicado: ninguém pediu para anunciar que migrou de site.
/**
 * @param {{ obra: Record<string, any>, entrada?: Record<string, any> }[]} itens
 * @param {string} userId
 * @param {(p: { feitas: number, total: number }) => void} [aoAndar]
 */
export async function importarObras(itens, userId, aoAndar) {
  const lista = (itens || []).filter((i) => i && i.obra);
  /** @type {any[]} */
  const criadas = [];
  let falhas = 0;

  for (let i = 0; i < lista.length; i += BLOCO) {
    const parte = lista.slice(i, i + BLOCO);
    const feitas = await Promise.all(
      parte.map(async ({ obra, entrada }) => {
        try {
          const completa = await completar(obra, entrada);
          return await estanteService.criarObra({ ...completa, user_id: userId });
        } catch (e) {
          // Uma obra recusada pelo banco (nome gigante, caractere
          // estranho, coluna que falta) não pode levar as outras 299
          // junto. Ela vira número no resumo do fim.
          return null;
        }
      })
    );

    for (const nova of feitas) {
      if (nova) criadas.push(nova);
      else falhas++;
    }

    // O progresso é contado sobre o que já foi TENTADO, não sobre o que
    // deu certo: a barra que anda só quando acerta trava na cara de quem
    // tem obra com problema, e parece que o app morreu.
    if (aoAndar) aoAndar({ feitas: Math.min(i + BLOCO, lista.length), total: lista.length });
  }

  return { criadas, falhas };
}
