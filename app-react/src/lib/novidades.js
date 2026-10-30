// ---------- Novidades: capítulos que saíram desde a última conferida ----------
// O app já guarda o último capítulo publicado (last_chapter). Aqui a gente
// lembra qual era esse número na conferida anterior, para poder dizer
// "saíram 3 capítulos novos" em vez de só "faltam 3 para você".

import { escreverJson, lerJson } from "./armazenamento";

const CHAVE = "caps:conhecidos";

export function lerConhecidos() {
  const m = lerJson(CHAVE, {});
  return m && typeof m === "object" && !Array.isArray(m) ? m : {};
}

function gravarConhecidos(mapa) {
  escreverJson(CHAVE, mapa);
}

// Registra o estado atual como "já conhecido" (sem novidade a mostrar).
export function marcarComoVisto(obras) {
  const mapa = lerConhecidos();
  obras.forEach((o) => {
    if (o.last_chapter != null) mapa[o.id] = Number(o.last_chapter);
  });
  gravarConhecidos(mapa);
  return mapa;
}

// Quantos capítulos novos apareceram em cada obra desde a última conferida.
// Devolve { [obraId]: quantidade } só para quem teve novidade.
export function novidadesDe(obras, conhecidos = lerConhecidos()) {
  const saida = {};
  obras.forEach((o) => {
    if (o.last_chapter == null) return;
    const atual = Number(o.last_chapter);
    const antes = conhecidos[o.id];
    if (antes == null) return; // nunca conferido: nada a comparar
    const novos = atual - Number(antes);
    if (novos > 0) saida[o.id] = novos;
  });
  return saida;
}

// Aplica o resultado de uma conferida: guarda os novos totais e devolve
// as novidades encontradas.
export function aplicarConferida(obras, resultados) {
  const conhecidos = lerConhecidos();
  const novidades = {};
  const atualizar = [];

  obras.forEach((o) => {
    const r = resultados[o.id];
    if (!r || !r.total) return;

    const total = Number(r.total);
    const antes = conhecidos[o.id] != null ? Number(conhecidos[o.id]) : Number(o.last_chapter);

    if (antes != null && !isNaN(antes) && total > antes) novidades[o.id] = total - antes;

    // As APIs devolvem a situação da publicação junto com a contagem, e
    // até agora ela era jogada fora. É por aqui que uma estante antiga
    // descobre de uma vez o que já acabou e o que ainda está saindo.
    const campos = {};

    // NUNCA rebaixar o total. O número que volta da API é o maior
    // capítulo que AQUELA fonte tem — um piso, não um teto. O MangaDex é
    // hospedagem de scan: uma obra que já está no 112 no site onde você
    // lê pode estar no 76 lá, porque ninguém subiu o resto. Sobrescrever
    // apagaria tanto a correção feita à mão quanto o número maior que uma
    // conferida anterior já tinha achado.
    const atual = o.last_chapter == null ? -Infinity : Number(o.last_chapter);
    if (total > atual) campos.last_chapter = total;

    if (r.pub && r.pub !== o.pub_status) campos.pub_status = r.pub;
    if (Object.keys(campos).length) atualizar.push({ id: o.id, ...campos });

    // guardar o maior já visto, pela mesma razão: senão a fonte voltando
    // de 76 para 80 anunciaria "4 capítulos novos" numa obra que o app
    // já sabe estar no 112
    conhecidos[o.id] = Math.max(total, isNaN(atual) ? -Infinity : atual);
  });

  gravarConhecidos(conhecidos);
  return { novidades, atualizar };
}

// Limpa a marca de novidade de uma obra (quando você abre/lê ela).
export function limparNovidade(obraId, valorAtual) {
  const mapa = lerConhecidos();
  if (valorAtual != null) mapa[obraId] = Number(valorAtual);
  gravarConhecidos(mapa);
}

// ---------- quem a conferida vigia ----------
// Obra que ainda pode ganhar capítulo novo: em leitura, ou finalizada
// com a PUBLICAÇÃO ainda saindo (ver `conferirNovidades` para por que a
// segunda entra). E só mangá e anime, os dois tipos com fonte boa.
//
// Saiu de dentro do estanteSlice porque um TERCEIRO lugar precisava da
// mesma lista: o AvisosCard, que diz quantas obras estão sendo vigiadas.
// As duas portas da conferida já tinham divergido uma vez.
/** @param {{ status?: string, pub_status?: string, tipo?: string }} o */
export const emConferida = (o) =>
  (o.status === "lendo" || (o.status === "finalizado" && o.pub_status === "lancamento")) &&
  (o.tipo === "manga" || o.tipo === "anime");
