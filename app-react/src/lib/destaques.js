import { estaArquivada } from "./arquivo";

// ---------- A vitrine de destaques ----------
// Até quatro obras favoritas, na ordem que a pessoa escolheu, em capas
// grandes logo abaixo do nome — a ideia dos quatro favoritos do
// Letterboxd.
//
// O banco guarda uma lista de uuid (`perfis.destaques`). Quem transforma
// isso em obras é esta função, e ela roda IGUAL nas três telas que
// mostram a vitrine: o perfil do dono, o de quem visita e o link
// público. Uma regra só, porque são as mesmas quatro capas.

// Quatro é o limite do DESENHO, antes de ser o limite do dado: quatro
// capas cabem numa linha de 360px sem rolagem horizontal. O CHECK do
// `supabase/aparencia-perfil.sql` repete o número porque a coluna é
// gravável pela API, e o `slice` aqui existe pelo mesmo motivo — este
// app já viu o banco chegar na frente do código.
export const LIMITE_DESTAQUES = 4;

// ---------- o que some, e por que some calado ----------
// Uma obra escolhida para a vitrine pode deixar de valer sem ninguém
// mexer na vitrine: a pessoa desfavorita, arquiva ou apaga a obra; ou
// quem está olhando simplesmente não pode vê-la, e ela nem chegou na
// lista que esta função recebe.
//
// Nos quatro casos o item SOME, e os outros mantêm a ordem — não há
// buraco, não há "obra indisponível", não há preenchimento automático
// com um favorito qualquer. Um aviso ali seria contar a quem visita
// algo sobre a estante de outra pessoa que ela não escolheu contar; e
// completar sozinho transformaria uma escolha numa sugestão do app.
//
// É de propósito que a função não distinga os quatro casos: para a
// vitrine, "não está aqui" é uma coisa só.
/**
 * @param {string[]|null|undefined} ids  a ordem escolhida, de `perfis.destaques`
 * @param {{id: string, favorite?: boolean, tags?: string[]}[]|null|undefined} obras
 *        as obras que ESTA tela pode mostrar
 * @returns {object[]} as obras da vitrine, na ordem escolhida
 */
export function destaquesVisiveis(ids, obras) {
  if (!Array.isArray(ids) || !ids.length || !Array.isArray(obras)) return [];
  // Um índice em vez de um `find` por id: a estante de alguém tem
  // centenas de obras, e a vitrine é desenhada a cada redesenho do
  // perfil.
  const porId = new Map(obras.map((o) => [o.id, o]));
  return ids
    .slice(0, LIMITE_DESTAQUES)
    .map((id) => porId.get(id))
    .filter((o) => o && o.favorite && !estaArquivada(o));
}
