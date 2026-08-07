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
const comLimite = (promessa) =>
  Promise.race([promessa, new Promise((r) => setTimeout(() => r({ demorou: true }), ESPERA))]);

// ---------- Ler ----------
// Devolve as linhas de `midias` que responderam àquele termo, na ordem
// em que a busca original as devolveu, ou `[]` para qualquer problema.
// A validade de 7 dias é aplicada pela função no banco: linha velha
// simplesmente não vem.
export async function lerBuscaCompartilhada(termo, tipo) {
  if (!termo || estaOffline()) return [];
  try {
    const r = await comLimite(sb.rpc("busca_em_cache", { p_termo: termo, p_tipo: tipo }));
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
// Os três de uma vez porque são o mesmo fato visto de três ângulos: o
// total daquela obra, quantas vezes ela foi procurada, e qual termo leva
// até ela. Nenhum é esperado: quem escolheu uma sugestão quer preencher
// o formulário, não olhar uma barra de progresso.
export function registrarEscolha({ midiaId, termo, tipo, total, pub }) {
  if (!midiaId || estaOffline()) return;
  const engolir = () => {};

  // O total e a situação da publicação, que a `midias` não tinha até o
  // busca-cache.sql. A função no banco usa MAIOR GANHA — mandar um total
  // menor não rebaixa o de ninguém.
  if (total > 0 || pub) {
    sb.rpc("registrar_total", {
      p_midia: midiaId,
      p_total: total > 0 ? Math.min(99999, Math.floor(total)) : null,
      p_pub: pub || null,
    }).then(engolir, engolir);
  }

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
