// ---------- Novidades: capítulos que saíram desde a última conferida ----------
// O app já guarda o último capítulo publicado (last_chapter). Aqui a gente
// lembra qual era esse número na conferida anterior, para poder dizer
// "saíram 3 capítulos novos" em vez de só "faltam 3 para você".

const CHAVE = "caps:conhecidos";

export function lerConhecidos() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || "{}"); } catch (e) { return {}; }
}

function gravarConhecidos(mapa) {
  try { localStorage.setItem(CHAVE, JSON.stringify(mapa)); } catch (e) {}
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
    if (antes == null) return;              // nunca conferido: nada a comparar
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
    if (Number(o.last_chapter) !== total) campos.last_chapter = total;
    if (r.pub && r.pub !== o.pub_status) campos.pub_status = r.pub;
    if (Object.keys(campos).length) atualizar.push({ id: o.id, ...campos });

    conhecidos[o.id] = total;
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
