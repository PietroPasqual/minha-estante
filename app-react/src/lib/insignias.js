// ---------- As insígnias ----------
// Até três conquistas que a pessoa põe ao lado do próprio nome. É a
// terceira escolha da Fase 2, e a que mais aparece: o selo do título é
// um só e some em tela estreita; a insígnia é emoji, cabe onde o texto
// não cabe, e viaja em cada card do feed.
//
// ---------- por que ID, e não nome ----------
// `perfis.insignias` é `text[]` no banco, e guarda os ids congelados em
// `lib/conquistas.js`. O nome é texto de interface e pode ser reescrito;
// o id não muda. Foi o motivo de a Etapa 1.1 existir.
import { conquistaPorId, idsDesbloqueados } from "./conquistas";
import { ICONES_CONQUISTA } from "../components/IconesConquista";

// Três, e o número está no CHECK do `supabase/perfil-fase-2.sql`. O
// `listas-e-sql.test.js` não cobre número (só listas), então este é
// repetido em dois lugares de propósito — e o teste daqui lê o .sql.
export const LIMITE_INSIGNIAS = 3;

// ---------- quantas cabem, por largura ----------
// Três emoji ao lado de um nome comem ~60px. Num card de feed a 320px o
// nome já briga com o horário e o menu "⋯", e a conta não fecha: o nome
// quebraria em duas linhas para o terceiro emoji caber.
//
// Então a lista é CORTADA, e não encolhida: emoji menor vira mancha. Uma
// insígnia continua dizendo "esta pessoa tem insígnias" e leva ao perfil
// quem quiser ver as outras.
export const INSIGNIAS_EM_TELA_ESTREITA = 1;

/**
 * As insígnias que ESTA pessoa pode mostrar agora, na ordem que ela
 * escolheu.
 *
 * Mesma regra do `tituloEmUso` e do `molduraEmUso`: o banco guarda a
 * ESCOLHA, o direito de usá-la é recalculado. Apagar obras derruba
 * "Colecionador", e a insígnia dele some da tela sem sumir do banco —
 * para voltar sozinha se a obra voltar.
 *
 * @param {string[]|null|undefined} ids
 * @param {object|null|undefined} stats
 * @returns {string[]}
 */
export function insigniasEmUso(ids, stats) {
  if (!Array.isArray(ids) || !ids.length) return [];
  const liberadas = new Set(idsDesbloqueados(stats));
  return (
    ids
      // Id desconhecido (banco à frente do app, ou alguém escrevendo
      // direto na API) sai em silêncio, como a cor fora da paleta.
      .filter((id) => liberadas.has(id) && conquistaPorId(id))
      // ---------- o corte é DEPOIS do filtro ----------
      // Cortar antes deixaria "três escolhidas, uma válida" mostrando
      // uma só quando poderiam aparecer as outras duas que a pessoa
      // também escolheu. O limite é de EXIBIÇÃO, e o que não vale nem
      // chega a disputar vaga.
      .slice(0, LIMITE_INSIGNIAS)
  );
}

/**
 * O que quem visita mostra: a lista guardada, sem recalcular nada.
 *
 * Quem visita não lê as obras nem as leituras de outra pessoa, então não
 * tem como saber se a conquista ainda vale. Ele desenha o que veio do
 * banco — mesmo efeito colateral que o item 24 já registra para o
 * título, e que o dono resolve ao abrir o próprio app.
 *
 * O que ele FILTRA é o que não existe: um id que o app não conhece não
 * tem emoji nem nome para desenhar.
 *
 * @param {string[]|null|undefined} ids
 * @returns {string[]}
 */
export function insigniasGuardadas(ids) {
  if (!Array.isArray(ids)) return [];
  return ids.filter((id) => conquistaPorId(id)).slice(0, LIMITE_INSIGNIAS);
}

/**
 * O que desenhar por insígnia: o id, o nome e o TRAÇADO.
 *
 * ---------- e não o emoji, pelo motivo que esta casa já decidiu ----------
 * O `IconesConquista.jsx` existe porque 📖 é chapado, 🏆 é lustroso e 🐉
 * é 3D — três famílias de desenho lado a lado, cada uma renderizada de
 * um jeito diferente em cada aparelho. A tela de estatísticas trocou os
 * emoji por traçados na mesma época; as insígnias nasceram com o emoji
 * por descuido meu, e o dono viu na foto.
 *
 * A tabela de lá é chaveada pelo NOME, e há teste exigindo que os 43
 * tenham desenho. O `conquistaPorId` faz a ponte id → nome.
 *
 * @param {string[]} ids
 */
export function desenharInsignias(ids) {
  return ids
    .map((id) => conquistaPorId(id))
    .filter(Boolean)
    .map((c) => ({ id: c.id, nome: c.nome, Icone: ICONES_CONQUISTA[c.nome] }))
    .filter((i) => i.Icone);
}

/**
 * Trocar uma insígnia de lugar. Devolve uma lista NOVA — a de entrada
 * não é tocada, porque ela vem da loja.
 *
 * Índice fora da lista devolve a lista igual: é o caso do botão "subir"
 * na primeira, que fica `disabled` mas pode ser chamado por teclado em
 * navegador que ignore o atributo.
 *
 * @param {string[]} ids
 * @param {number} de
 * @param {number} para
 */
export function mover(ids, de, para) {
  if (de === para || de < 0 || para < 0 || de >= ids.length || para >= ids.length) return ids;
  const nova = [...ids];
  const [item] = nova.splice(de, 1);
  nova.splice(para, 0, item);
  return nova;
}

/**
 * Ligar ou desligar uma insígnia. Devolve `null` quando o limite já foi
 * atingido — quem chama avisa; empurrar a mais antiga para fora seria
 * desfazer uma escolha que ninguém pediu para desfazer.
 *
 * @param {string[]} ids
 * @param {string} id
 * @returns {string[]|null}
 */
export function alternar(ids, id) {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  if (ids.length >= LIMITE_INSIGNIAS) return null;
  return [...ids, id];
}
