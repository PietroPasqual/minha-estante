// ---------- a conferida de capítulos novos (Passo 9f, ADR 0032) ----------
// Porte do `aplicarConferida` de `lib/novidades.js`, conferido por vetor.
// Recebe o que as fontes responderam e decide, obra por obra:
//
// - o que é NOVIDADE: o que passou do que se sabia na conferida anterior
//   (ou, na primeira, do total cadastrado);
// - o que REGRAVAR: `last_chapter` só sobe — o número da fonte é um piso,
//   e não um teto (o MangaDex é hospedagem de scan: uma obra no 112 pode
//   estar no 76 lá) — e `pub_status` quando muda;
// - o que LEMBRAR: o maior já visto, para a fonte voltando de 76 para 80
//   não anunciar quatro capítulos numa obra que o app sabe estar no 112.
//
// Na web os "conhecidos" moram no localStorage; aqui entram e saem por
// parâmetro, e quem guarda é o repositório.
//
// ---------- uma diferença de propósito ----------
// Obra sem total cadastrado e nunca conferida não tem com o que comparar.
// A web compara com `Number(null)`, que é 0, e anuncia o total inteiro
// como novidade ("🆕 120 novos" para quem só não preencheu o total). Aqui
// ela não ganha selo; ganha o total e passa a ser lembrada — a partir da
// próxima, conta como qualquer outra. É o que o próprio `novidadesDe` da
// web diz: "nunca conferido: nada a comparar".
export type ResultadoDaFonte = { total?: unknown; pub?: unknown };
export type ObraDaConferida = {
  id: string;
  lastChapter: number | string | null;
  pubStatus: string | null;
};
export type Atualizacao = { id: string; last_chapter?: number; pub_status?: string };

export function aplicarConferida(
  obras: readonly ObraDaConferida[],
  resultados: Readonly<Record<string, ResultadoDaFonte | null | undefined>>,
  conhecidosAntes: Readonly<Record<string, number>>
): {
  novidades: Record<string, number>;
  atualizar: Atualizacao[];
  conhecidos: Record<string, number>;
} {
  const conhecidos: Record<string, number> = { ...conhecidosAntes };
  const novidades: Record<string, number> = {};
  const atualizar: Atualizacao[] = [];

  for (const o of obras) {
    const r = resultados[o.id];
    if (!r || !r.total) continue;

    const total = Number(r.total);
    const sabido = conhecidos[o.id];
    const semBase = sabido == null && o.lastChapter == null;
    const antes = sabido != null ? Number(sabido) : Number(o.lastChapter);
    if (!semBase && !Number.isNaN(antes) && total > antes) novidades[o.id] = total - antes;

    const campos: Omit<Atualizacao, "id"> = {};
    const atual = o.lastChapter == null ? -Infinity : Number(o.lastChapter);
    if (total > atual) campos.last_chapter = total;
    if (r.pub && r.pub !== o.pubStatus) campos.pub_status = String(r.pub);
    if (Object.keys(campos).length) atualizar.push({ id: o.id, ...campos });

    conhecidos[o.id] = Math.max(total, Number.isNaN(atual) ? -Infinity : atual);
  }

  return { novidades, atualizar, conhecidos };
}
