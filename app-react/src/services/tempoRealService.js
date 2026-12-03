// @ts-check
import { sb } from "../lib/supabase";

// ---------- Um canal que sabe recuperar o que perdeu ----------
// Tudo que chega pelo Realtime chega AO VIVO: o que acontece com o canal
// fora do ar não é guardado em lugar nenhum para depois. Três situações
// deixam o canal fora do ar, e as três perdiam evento em silêncio:
//
//   1. a aba ficou escondida e o canal foi fechado de propósito (lib/tempoReal.js);
//   2. o servidor RECUSOU o canal — é o que acontece quando o projeto
//      passa do limite de conexões simultâneas. Antes, `.subscribe()` era
//      chamado sem callback: a pessoa 201 simplesmente nunca recebia
//      mensagem nenhuma, e nada na tela dizia isso;
//   3. a rede caiu e o `supabase-js` está tentando voltar sozinho.
//
// Para os três, o remédio é o mesmo: perguntar ao banco o estado atual
// (`recuperar`). Quando:
//
//   - `recuperarJa`: logo ao abrir, quando é uma REabertura (a aba
//     voltou). Não espera o canal confirmar: se ele for recusado de
//     novo, a pessoa ainda assim vê o que perdeu;
//   - ao confirmar (`SUBSCRIBED`) depois de uma queda;
//   - a cada `reservaMs` enquanto o canal está fora do ar. É a reserva
//     de quem ficou sem tempo real: mais lento, mas continua funcionando.
//
// A primeira confirmação de um canal recém-aberto não recupera nada: o
// estado inicial acabou de ser carregado por quem abriu o app.
//
// Devolve o cancelamento, como o `removeChannel` que ele substitui.
/**
 * @param {any} canal o canal do `sb.channel(...)`, já com os `.on`, ainda sem `.subscribe`
 * @param {{ recuperar?: () => unknown, reservaMs?: number, recuperarJa?: boolean }} [opcoes]
 * @returns {() => void} o cancelamento
 */
export function acompanharCanal(canal, { recuperar, reservaMs = 0, recuperarJa = false } = {}) {
  let encerrado = false;
  let caiu = false;
  /** @type {ReturnType<typeof setInterval> | null} */
  let reserva = null;

  const tentarRecuperar = () => {
    if (encerrado || typeof recuperar !== "function") return;
    // `then(recuperar)` pega também o erro síncrono. Falhar aqui é não
    // ter conseguido perguntar ao banco agora — a próxima tentativa (a
    // reserva, ou a volta do canal) pergunta de novo.
    Promise.resolve()
      .then(recuperar)
      .catch(() => {});
  };
  const pararReserva = () => {
    if (reserva != null) clearInterval(reserva);
    reserva = null;
  };

  canal.subscribe((/** @type {string} */ status) => {
    if (encerrado) return;
    if (status === "SUBSCRIBED") {
      pararReserva();
      if (caiu) {
        caiu = false;
        tentarRecuperar();
      }
      return;
    }
    // CHANNEL_ERROR, TIMED_OUT ou CLOSED sem ninguém ter pedido.
    caiu = true;
    if (reservaMs > 0 && reserva == null) reserva = setInterval(tentarRecuperar, reservaMs);
  });

  if (recuperarJa) tentarRecuperar();

  return () => {
    encerrado = true;
    pararReserva();
    sb.removeChannel(canal);
  };
}
