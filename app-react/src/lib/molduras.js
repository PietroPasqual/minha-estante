// ---------- A moldura do avatar ----------
// A segunda coisa que a pessoa escolhe, depois da cor. E a primeira que
// se GANHA: a cor está aberta a todo mundo desde o primeiro dia, a
// moldura pede uma conquista ou uma sequência de leitura.
//
// ---------- por que desenhadas em CSS, e não imagens ----------
// Uma moldura em PNG seria oito arquivos baixados por quem abre um feed
// com oito autores diferentes, e cada um precisaria de duas versões
// (tema claro e escuro) e de uma terceira para tela retina. Em CSS elas
// custam bytes uma vez, no `perfil.css` que já viaja com o perfil, e
// seguem o `--acento` de quem é dono delas sem precisar de variante.
//
// É por isso também que elas são FORMAS e não desenhos: anel, anel
// duplo, serrilha, tracejado. Nada que exija um traço que só imagem
// resolve.
//
// ---------- a lista fechada também mora no banco ----------
// `supabase/perfil-fase-2.sql`, função `moldura_valida`. Os dois lados
// são comparados pelo `lib/listas-e-sql.test.js`, que lê o .sql — uma
// lista duplicada e não conferida vira duas listas diferentes na
// primeira distração.
import { CONQUISTAS, conquistaPorId, progressoDe } from "./conquistas";
import { melhorStreak } from "./streak";

// ---------- o requisito de streak usa a MELHOR, não a atual ----------
// A sequência atual quebra quando a pessoa passa um dia sem ler, e uma
// moldura que sumisse por isso seria uma punição por tirar folga —
// exatamente o contrário do que ela celebra. `melhorStreak` guarda o
// recorde, e recorde não se perde.
//
// É a mesma escolha que o título faz ao se apoiar em conquista: o que
// se ganhou fica ganho, e o que some é o que deixou de ser VERDADE (uma
// obra apagada derruba "Colecionador" porque a estante realmente
// encolheu).
export const MOLDURAS = [
  { id: "anel", nome: "Anel", requisito: { conquista: "primeira-pagina" } },
  { id: "pontilhada", nome: "Pontilhada", requisito: { conquista: "colecionador" } },
  { id: "tracejada", nome: "Tracejada", requisito: { streak: 7 } },
  { id: "anel-duplo", nome: "Anel duplo", requisito: { conquista: "maratonista" } },
  { id: "serrilha", nome: "Serrilha", requisito: { conquista: "biblioteca" } },
  { id: "cantos", nome: "Cantos", requisito: { streak: 30 } },
  { id: "brilho", nome: "Brilho", requisito: { conquista: "lendario" } },
  { id: "chama", nome: "Chama", requisito: { streak: 100 } },
];

export const IDS_DAS_MOLDURAS = MOLDURAS.map((m) => m.id);

/**
 * A moldura de um id, ou `null` para id desconhecido — de um banco à
 * frente do app, ou de alguém escrevendo direto na API.
 *
 * @param {string|null|undefined} id
 */
export const molduraPorId = (id) => MOLDURAS.find((m) => m.id === id) || null;

/**
 * A pessoa cumpriu o requisito desta moldura?
 *
 * @param {(typeof MOLDURAS)[number]} moldura
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 */
export function molduraLiberada(moldura, stats, leituras) {
  const { conquista, streak } = moldura.requisito;
  if (conquista) {
    const c = conquistaPorId(conquista);
    // Conquista que não existe mais: a moldura fica TRANCADA, e não
    // liberada. O lado certo de errar — uma trava que falha aberta não é
    // trava. O `listas-e-sql.test.js` impede que isso aconteça em
    // silêncio.
    return !!c && !!stats && c.test(stats);
  }
  if (streak) return melhorStreak(leituras || []) >= streak;
  return false;
}

/**
 * Os ids que ESTA pessoa pode usar agora, na ordem do catálogo (do mais
 * fácil ao mais difícil).
 *
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 * @returns {string[]}
 */
export function moldurasDisponiveis(stats, leituras) {
  return MOLDURAS.filter((m) => molduraLiberada(m, stats, leituras)).map((m) => m.id);
}

// ---------- uma moldura não sobrevive ao que a justificava ----------
// Mesma regra do `tituloEmUso`, e pelo mesmo motivo: o banco guarda a
// ESCOLHA; o direito de usá-la é recalculado a cada desenho. Apagar
// obras derruba "Colecionador", e com ele a Pontilhada.
//
// ---------- e por que só o DONO vê isso acontecer ----------
// Quem visita não lê `leituras` nem as obras de outra pessoa, então não
// tem como recalcular. Ele vê o valor guardado, e a moldura que deixou
// de valer continua aparecendo para ele até o dono abrir o próprio app.
// É o mesmo efeito colateral que o item 24 do PENDENTE já registra para
// o título — não é defeito novo, é o mesmo.
/**
 * @param {string|null|undefined} id
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 * @returns {string|null} o id que deve ser desenhado, ou `null`
 */
export function molduraEmUso(id, stats, leituras) {
  const m = molduraPorId(id);
  if (!m) return null;
  return molduraLiberada(m, stats, leituras) ? m.id : null;
}

/**
 * O que falta para liberar. Devolve `{ atual, alvo, pct }` quando dá
 * para medir, e `null` quando o requisito é de sim-ou-não (uma conquista
 * sem campo de progresso, como "deu nota 10 a alguma obra").
 *
 * @param {(typeof MOLDURAS)[number]} moldura
 * @param {object|null|undefined} stats
 * @param {unknown[]|null|undefined} leituras
 */
export function progressoDaMoldura(moldura, stats, leituras) {
  const { conquista, streak } = moldura.requisito;
  if (streak) {
    const atual = melhorStreak(leituras || []);
    return {
      atual: Math.min(atual, streak),
      alvo: streak,
      pct: Math.max(0, Math.min(100, Math.round((atual / streak) * 100))),
    };
  }
  const c = conquistaPorId(conquista);
  return c && stats ? progressoDe(c, stats) : null;
}

/**
 * A frase que diz como se ganha. Sai da descrição da própria conquista
 * quando há uma — duas redações da mesma exigência divergiriam, e a da
 * conquista é a que a pessoa já leu na tela de estatísticas.
 *
 * @param {(typeof MOLDURAS)[number]} moldura
 */
export function requisitoEmTexto(moldura) {
  const { conquista, streak } = moldura.requisito;
  if (streak) return `${streak} dias seguidos de leitura`;
  const c = conquistaPorId(conquista);
  return c ? `Conquista: ${c.nome}` : "Requisito indisponível";
}

// Só para o teste-gêmeo: garante que todo requisito de conquista aponta
// para uma que existe. Um id errado aqui trancaria a moldura para
// sempre, em silêncio.
export const CONQUISTAS_EXIGIDAS = MOLDURAS.map((m) => m.requisito.conquista).filter(Boolean);
export const TODAS_AS_CONQUISTAS = CONQUISTAS.map((c) => c.id);
