// @ts-check
import { sb } from "../lib/supabase";
import { estaOffline } from "../lib/fila";

// ---------- Camada de serviço: o cache de busca COMPARTILHADO ----------
// A camada local (buscaCacheService) evita repetir a busca no MESMO
// aparelho. Esta evita repetir a que OUTRA PESSOA já fez — é a `midias`,
// o catálogo canônico, servindo de cache. Ver supabase/busca-cache.sql.
//
// ---------- a regra que manda neste arquivo ----------
// A mesma do midiasService, e pelo mesmo motivo: NADA aqui pode impedir
// alguém de salvar uma obra ou de conferir capítulo. Toda falha vira
// "não sei" e a busca de sempre acontece. Por isso não há `throw` em
// lugar nenhum e nada é relatado ao observador — enquanto o
// busca-cache.sql não for rodado, TODA chamada falharia, e isso encheria
// o registro de erro com uma coisa só, que já se sabe qual é.

const ESPERA = 4000;

// Cache que demora não é cache. Se o banco não responder rápido, sai da
// frente e deixa a busca normal acontecer — esperar 8 segundos por uma
// resposta que serve para EVITAR espera é o contrário do objetivo.
/**
 * @template T
 * @param {PromiseLike<T>} promessa
 * @returns {Promise<T | { demorou: true }>}
 */
const comLimite = (promessa) =>
  Promise.race([promessa, new Promise((r) => setTimeout(() => r({ demorou: true }), ESPERA))]);

// ---------- Ler ----------
// Devolve as linhas de `midias` que responderam àquele termo, na ordem
// em que a busca original as devolveu, ou `[]` para qualquer problema.
// A validade de 7 dias é aplicada pela função no banco: linha velha
// simplesmente não vem.
/**
 * @param {string} termo
 * @param {string} [tipo]
 * @returns {Promise<any[]>}
 */
export async function lerBuscaCompartilhada(termo, tipo) {
  if (!termo || estaOffline()) return [];
  try {
    // As três perguntas da linha de baixo, na forma que o corpo já
    // trata: o verificador não estreita a união por `r.demorou`,
    // porque a propriedade só existe num dos lados da corrida.
    const r = /** @type {{ demorou?: true, data?: unknown, error?: unknown }} */ (
      await comLimite(sb.rpc("busca_em_cache", { p_termo: termo, p_tipo: tipo }))
    );
    if (!r || r.demorou || r.error) return [];
    return Array.isArray(r.data) ? r.data : [];
  } catch (e) {
    return [];
  }
}

// ---------- Escrever ----------
// Acontece quando alguém ESCOLHE uma sugestão — o momento de maior
// sinal que existe. É a diferença entre guardar "estes cinco apareceram"
// e guardar "esta é a que as pessoas queriam".
//
// O contador e o termo são sinais de busca. Total e situação de publicação
// só podem ser atualizados pelo caminho que consulta o provedor no servidor.
// Nenhuma gravação aqui é esperada pelo formulário.
/**
 * @param {{ midiaId: string, termo?: string, tipo?: string,
 *           total?: number|null, pub?: string|null }} escolha
 */
export function registrarEscolha({ midiaId, termo, tipo }) {
  if (!midiaId || estaOffline()) return;
  const engolir = () => {};

  sb.rpc("marcar_busca", { p_midia: midiaId }).then(engolir, engolir);

  // O termo já vem normalizado por lib/buscaCache.js. O banco NÃO
  // normaliza de novo de propósito: duas definições de "mesma busca"
  // divergiriam, e o CHECK de tamanho mínimo recusaria em silêncio o que
  // o app achasse curto demais.
  if (termo && termo.length >= 3) {
    sb.rpc("registrar_busca", {
      p_termo: termo,
      p_tipo: tipo || "manga",
      p_midias: [midiaId],
    }).then(engolir, engolir);
  }
}
