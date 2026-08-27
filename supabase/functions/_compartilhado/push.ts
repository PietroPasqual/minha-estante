// ============================================================
//  As regras do aviso de capítulo novo, sem rede e sem Deno
//
//  O `index.ts` da avisar-capitulos vira encanamento: busca, chama o
//  que está aqui, e grava. O que decide mora neste arquivo, que é o que
//  dá para testar sem publicar nada.
// ============================================================

export type Inscricao = {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type Obra = {
  id: string;
  name: string;
  last_chapter: number | string | null;
  midia_id?: string | null;
};

// ---------- uma pessoa, vários aparelhos ----------
// A varredura era POR INSCRIÇÃO, e `push_inscricoes` tem uma linha por
// APARELHO. Quem lê no celular e no PC fazia o trabalho inteiro duas
// vezes — e recebia o aviso só uma, porque a primeira volta já tinha
// gravado o `last_chapter` e a segunda via "nada novo".
/**
 * @returns pares [user_id, aparelhos], na ordem em que as contas
 *   apareceram — a ordem importa para o log ficar estável.
 */
export function agruparPorUsuario(inscricoes: Inscricao[]): [string, Inscricao[]][] {
  const porConta = new Map<string, Inscricao[]>();
  for (const inc of inscricoes || []) {
    if (!inc?.user_id) continue;
    const lista = porConta.get(inc.user_id);
    if (lista) lista.push(inc);
    else porConta.set(inc.user_id, [inc]);
  }
  return [...porConta.entries()];
}

// ---------- de onde sai o número do último capítulo ----------
// A busca era só por título, com `order[relevance]=desc&limit=1`: o
// primeiro palpite do catálogo virava verdade, ia para a notificação E
// para a coluna `last_chapter`. Uma obra com nome parecido contaminava
// a estante de quem nunca a leu.
//
// Quando a obra está ligada a uma `midia` com id do MangaDex, esse id é
// exato e não tem palpite nenhum. O título fica como último recurso.
export type Chave = { tipo: "mangadex"; id: string } | { tipo: "titulo"; termo: string };

export function chaveDaObra(obra: Obra, idsPorMidia: Map<string, string>): Chave | null {
  const id = obra?.midia_id ? idsPorMidia.get(obra.midia_id) : undefined;
  if (id) return { tipo: "mangadex", id };
  const termo = String(obra?.name ?? "").trim();
  return termo ? { tipo: "titulo", termo } : null;
}

/** Duas obras com a mesma chave são UMA consulta ao catálogo. */
export const textoDaChave = (c: Chave) => (c.tipo === "mangadex" ? `id:${c.id}` : `t:${c.termo}`);

// ---------- o que é novidade ----------
export type Novidade = { obra: Obra; total: number; ganho: number };

export function novidadesDe(obras: Obra[], totalPorChave: Map<string, number>, chaves: Map<string, Chave>): Novidade[] {
  const achadas: Novidade[] = [];
  for (const obra of obras || []) {
    const chave = chaves.get(obra.id);
    if (!chave) continue;
    const total = totalPorChave.get(textoDaChave(chave)) ?? 0;
    if (!total) continue;
    const conhecido = Number(obra.last_chapter ?? 0) || 0;
    if (total > conhecido) achadas.push({ obra, total, ganho: total - conhecido });
  }
  return achadas;
}

// ---------- a ordem que faltava ----------
// `last_chapter` era gravado DENTRO do laço das obras, antes de o push
// sair. Um envio que falhasse por qualquer motivo que não fosse 410/404
// — rede, serviço de push fora do ar — perdia o aviso para sempre: no
// dia seguinte a coluna já dizia que aquele capítulo era conhecido.
//
// Agora a coluna só avança quando ALGUM aparelho aceitou. Se nenhum
// aceitou, amanhã tenta de novo, e um aviso repetido é muito menos
// grave do que um aviso que nunca chega.
export const podeAvancar = (entregas: { ok: boolean }[]) => (entregas || []).some((e) => e?.ok);

/** Inscrição que o serviço de push disse não existir mais. */
export const inscricaoMorta = (erro: unknown) => /\b(404|410)\b/.test(String(erro ?? ""));

// ---------- o envio para TODOS os aparelhos da conta ----------
// Estava embutido no laço da função e por isso não tinha teste. É aqui
// que mora a garantia de que quem lê no celular e no PC recebe nos dois.
export type Entrega = { aparelho: Inscricao; ok: boolean; morta: boolean };

/**
 * @param enviar o `webpush.sendNotification`, injetado — é o que deixa
 *   este caminho ser testado sem rede e sem chave VAPID.
 */
export async function avisarAparelhos(
  aparelhos: Inscricao[],
  carga: string,
  enviar: (a: Inscricao, carga: string) => Promise<unknown>
): Promise<Entrega[]> {
  const entregas: Entrega[] = [];
  for (const aparelho of aparelhos || []) {
    try {
      await enviar(aparelho, carga);
      entregas.push({ aparelho, ok: true, morta: false });
    } catch (e) {
      // Um aparelho que recusa não pode interromper os outros: era um
      // `try` só em volta de um envio só, e agora são vários.
      entregas.push({ aparelho, ok: false, morta: inscricaoMorta(e) });
    }
  }
  return entregas;
}

// ---------- o texto do aviso ----------
export function textoDoAviso(novidades: Novidade[]): { titulo: string; corpo: string } {
  const nomes = novidades.map((n) => `${n.obra.name} (+${n.ganho})`);
  return {
    titulo:
      novidades.length === 1
        ? `Capítulo novo de ${novidades[0].obra.name}`
        : `${novidades.length} obras com capítulos novos`,
    corpo: nomes.slice(0, 3).join(", ") + (nomes.length > 3 ? "…" : ""),
  };
}
