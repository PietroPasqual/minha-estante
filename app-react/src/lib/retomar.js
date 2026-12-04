import { estaArquivada } from "./arquivo";

// ---------- Para retomar ----------
// A estante tratava toda obra em andamento com o mesmo peso: quem abre o
// app só para marcar o capítulo do dia rolava a aba Lendo inteira atrás
// da obra que saiu capítulo, ou da que leu ontem. Os apps de
// acompanhamento resolvem isso com uma fila de "a seguir" no topo — é o
// item UX 02 de `docs/VALIDACAO-UX-UI.md`.
//
// Esta é só a REGRA (quem entra e em que ordem). O desenho mora em
// `features/estante/ParaRetomar.jsx`.
//
// ---------- quem entra ----------
// Obra com status Lendo, fora do arquivo. "Lendo" já exclui a
// finalizada (que trava o capítulo), a da fila e a pausada: retomar é
// continuar o que está aberto, não começar nem desengavetar.
//
// ---------- em que ordem ----------
//   1. a que saiu capítulo novo desde a última conferida (`novidades`),
//      mais capítulos primeiro — é a notícia, e a razão de a faixa
//      existir;
//   2. o resto pela última vez que foi mexida. Não é a ordem da lista
//      abaixo: na ordenação padrão os FAVORITOS sobem antes da data
//      (ver `filtrarObras`), e a lista congela a ordem enquanto você
//      marca (`ordem-estavel.js`). A faixa é quem responde "o que eu
//      estava lendo", que a lista deixou de responder sozinha.
//
// ---------- quando ela NÃO aparece ----------
// Sem nenhuma novidade e com poucas obras em andamento, ela repetiria
// os cards que já estão na tela logo abaixo — e custaria uma fileira
// acima da dobra no celular por nada. Daí o `minimo`: abaixo dele, só
// aparece se houver capítulo novo.

export const LIMITE_RETOMAR = 4;
// Com até tantas obras em andamento, todas cabem na primeira tela do
// celular: a faixa só valeria a pena por uma novidade.
export const MINIMO_SEM_NOVIDADE = 5;

const quando = (o) => {
  const t = Date.parse(o.updated_at || "");
  return Number.isFinite(t) ? t : 0;
};

/**
 * @param {Array<{id: string, status?: string, tags?: string[], updated_at?: string}>} obras
 * @param {Record<string, number>} [novidades]  obraId -> capítulos novos
 * @param {{ limite?: number, minimo?: number }} [opcoes]
 */
export function paraRetomar(
  obras,
  novidades = {},
  { limite = LIMITE_RETOMAR, minimo = MINIMO_SEM_NOVIDADE } = {}
) {
  const novos = (o) => Number(novidades?.[o.id]) || 0;
  const lendo = (Array.isArray(obras) ? obras : []).filter(
    (o) => o && o.status === "lendo" && !estaArquivada(o)
  );
  const temNovidade = lendo.some((o) => novos(o) > 0);
  if (!temNovidade && lendo.length < minimo) return [];
  return [...lendo]
    .sort((a, b) => novos(b) - novos(a) || quando(b) - quando(a))
    .slice(0, limite)
    .map((obra) => ({ obra, novos: novos(obra) }));
}
