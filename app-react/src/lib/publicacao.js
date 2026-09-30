import { estaArquivada } from "./arquivo";

// ---------- Situação da publicação (pub_status) ----------
// A coluna guarda em que pé está a OBRA no mundo — não o seu progresso
// nela. São os três valores que o banco aceita (obras_pub_status_check):
//
//   lancamento  ainda saindo capítulo/episódio
//   finalizada  acabou, o total não muda mais
//   pausada     hiato, cancelada
//
// Quem preenche é a busca nas APIs (MangaDex/AniList devolvem isso junto
// com a contagem) e o campo manual do formulário.

// Alinhada à mão: rótulo longo e curto lado a lado, para dar para ver
// se os dois dizem a mesma coisa.
// prettier-ignore
export const PUB = {
  lancamento: { label: "Em lançamento", curto: "no ar" },
  finalizada: { label: "Finalizada",    curto: "finalizada" },
  pausada:    { label: "Em hiato",      curto: "em hiato" },
};

// Linha antiga ou valor estranho conta como lançamento, que é o default
// da coluna no banco.
export const pubDe = (obra) => (PUB[obra && obra.pub_status] ? obra.pub_status : "lancamento");

// As obras que ainda têm coisa saindo. Arquivada fica de fora: ela saiu
// da estante de propósito.
//
// Obra já finalizada POR VOCÊ continua entrando se a publicação segue —
// é justamente o caso de quem está em dia e esperando o próximo.
export function noAr(obras) {
  return (obras || [])
    .filter((o) => !estaArquivada(o) && pubDe(o) === "lancamento")
    .sort((a, b) => {
      // quem está lendo agora vem primeiro; depois a fila; depois o resto;
      // e a dropada por último. Ela continua na lista — Dropado não some
      // da estante, e a obra ainda está saindo —, mas é a que a pessoa
      // decidiu não acompanhar, e não pode ficar à frente da que espera
      // o próximo capítulo.
      const peso = { lendo: 0, comecar: 1, dropado: 3 };
      const pa = peso[a.status] ?? 2;
      const pb = peso[b.status] ?? 2;
      if (pa !== pb) return pa - pb;
      return new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
    });
}

// O default da coluna é 'lancamento', e até hoje NADA no app React
// escrevia nela — o campo existia só no app antigo. Então uma estante
// onde nenhuma obra tem 'finalizada' nem 'pausada' quase certamente
// nunca foi conferida, e mostrar "tudo no ar" seria mentira com cara de
// dado. Nesse caso a tela avisa em vez de fingir que sabe.
export function nuncaConferido(obras) {
  return !(obras || []).some((o) => pubDe(o) !== "lancamento");
}

// Quantas obras têm capítulo/episódio esperando você.
export const atrasadas = (obras) =>
  (obras || []).filter(
    (o) => o.last_chapter != null && Number(o.chapter || 0) < Number(o.last_chapter)
  ).length;
