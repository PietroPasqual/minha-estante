// ---------- O capítulo que ainda está em voo ----------
// Relato do dono: "quando fico clicando para tirar e colocar capítulo
// ele fica indo e vindo, e às vezes para alguns capítulos antes e não no
// que gostaria".
//
// A causa é o ECO do próprio aparelho. O caminho, em ordem:
//
//   1. o `+` muda o número na tela na hora e agenda a gravação (450ms,
//      para dez cliques virarem uma ida ao banco);
//   2. a gravação sai com o valor daquele instante — digamos 105;
//   3. o Postgres avisa a mudança pelo `postgres_changes`, e o
//      `useRealtimeObras` deste MESMO aparelho recebe o aviso de volta;
//   4. só que os dedos não pararam no 105: a tela já está em 108, com
//      outra gravação agendada. O aviso chega com `chapter: 105` e o
//      espalhamento (`{ ...o, ...payload.new }`) devolve o número para
//      105 — na cara de quem está clicando.
//
// E o estrago não é só visual: o clique seguinte parte do 105 e refaz a
// leva a partir dali, então a gravação final vale 106 em vez de 108.
// "Para alguns capítulos antes e não no que gostaria" é exatamente isso.
//
// O realtime existe para o outro caso — marcar no celular e ver o PC
// mudar sozinho —, e esse continua funcionando. O que muda é uma regra:
// enquanto ESTE aparelho tem um capítulo em voo para uma obra, o
// `chapter` que chega pelo aviso é ignorado; o resto do aviso (status,
// capa, tags, total) continua sendo aplicado normalmente.
//
// O voo termina de dois jeitos: o eco chega com o valor que estávamos
// esperando (o servidor alcançou a tela), ou a janela expira — sem ela,
// um aviso perdido deixaria a obra surda ao realtime para sempre.

const emVoo = new Map();

// Generosa de propósito: o agrupamento do + já gasta 450ms, e o aviso
// ainda faz o caminho banco → websocket → aparelho. O custo de uma
// janela grande é uma obra ignorar por alguns segundos a mudança feita
// em OUTRO aparelho — que é o caso raro, e que a próxima gravação ou a
// próxima abertura acertam. O custo de uma janela curta é o defeito
// voltar.
const JANELA = 15000;

/**
 * Diz que este aparelho acabou de mexer no capítulo desta obra, e qual
 * é o valor que o servidor precisa confirmar.
 */
export function anotarCapEmVoo(id, valor, agora = Date.now()) {
  emVoo.set(id, { valor: Number(valor), ate: agora + JANELA });
}

/**
 * O `chapter` que chegou pelo realtime pode ser aplicado?
 * Sim quando não há nada em voo, quando o voo expirou, ou quando o valor
 * recebido é justamente o que estávamos esperando — nos três casos o
 * voo termina aqui.
 */
export function capDoEventoVale(id, recebido, agora = Date.now()) {
  const voo = emVoo.get(id);
  if (!voo) return true;
  if (agora > voo.ate) {
    emVoo.delete(id);
    return true;
  }
  if (Number(recebido) === voo.valor) {
    emVoo.delete(id);
    return true;
  }
  return false;
}

// Para os testes, e para o logout: nada aqui pode sobreviver à troca de
// conta.
export function esquecerCapsEmVoo() {
  emVoo.clear();
}
