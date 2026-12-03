// @ts-check
import { sb } from "../lib/supabase";
import { ouvirMensagens, ouvirRecuperacao } from "../lib/mensagensRecebidas";
import { acompanharCanal } from "./tempoRealService";

// Fora do ar, de quanto em quanto tempo o grupo aberto recarrega.
// O mesmo ritmo das mensagens 1:1 (`useMensagens`).
export const RESERVA_GRUPO_MS = 60 * 1000;

// ---------- Camada de serviço: Chat ----------
// Cobre os dois modos: conversa com um amigo e chat de grupo.

// ---------- as 100 mais NOVAS, e não as 100 mais velhas ----------
// `limit` recorta DEPOIS de ordenar, então pedir a ordem crescente e
// limitar em 100 devolvia o COMEÇO da conversa. Numa conversa de 50 mil
// mensagens (medido, ver abaixo) a pessoa abria o chat e via mensagens de
// um mês atrás, com as recentes inalcançáveis — não havia como rolar até
// elas, porque elas nunca chegavam ao aparelho.
//
// Isto morde a partir da mensagem 101, e não no milhão: qualquer conversa
// que passe do teto mostra o pedaço errado.
//
// Medido num Postgres 16 com 2 milhões de mensagens e um par com 50 mil:
// a consulta devolvia até 10/07 numa conversa cuja última mensagem era do
// dia 14/08.
//
// A ordem de exibição continua sendo a cronológica, então o `reverse`
// desfaz o `desc` depois do recorte. É o recorte que precisa da ordem
// invertida, não a tela.
const RECENTES = 100;

/**
 * @param {string} meuId
 * @param {string} amigoId
 * @returns {Promise<any[]>}
 */
export async function listarMensagens(meuId, amigoId) {
  const { data, error } = await sb
    .from("mensagens")
    .select("*")
    .or(`and(de.eq.${meuId},para.eq.${amigoId}),and(de.eq.${amigoId},para.eq.${meuId})`)
    .order("created_at", { ascending: false })
    .limit(RECENTES);
  if (error) throw error;
  // `slice()` antes: `reverse` mexe no próprio array, e o `data` do
  // supabase-js não é nosso para virar do avesso.
  return (data || []).slice().reverse();
}

/**
 * @param {string} paraId
 * @param {string} texto
 */
export async function enviarMensagem(paraId, texto) {
  const { error } = await sb.from("mensagens").insert({ para: paraId, texto });
  if (error) throw new Error("A mensagem não foi enviada — vocês precisam ser amigos.");
}

// O grupo tinha o mesmo defeito, e nele é pior: a conversa é de várias
// pessoas, então o teto de 100 se atinge muito mais rápido.
/**
 * @param {string} grupoId
 * @returns {Promise<any[]>}
 */
export async function listarMensagensGrupo(grupoId) {
  const { data, error } = await sb
    .from("grupo_mensagens")
    .select("*")
    .eq("grupo_id", grupoId)
    .order("created_at", { ascending: false })
    .limit(RECENTES);
  if (error) throw error;
  return (data || []).slice().reverse();
}

/**
 * @param {string} grupoId
 * @param {string} texto
 */
export async function enviarMensagemGrupo(grupoId, texto) {
  const { error } = await sb.from("grupo_mensagens").insert({ grupo_id: grupoId, texto });
  if (error) throw new Error("A mensagem não foi enviada.");
}

// Assina mensagens novas em tempo real.
// Devolve a função de cancelamento — o componente chama isso ao fechar,
// o que evita o vazamento de canais que o app antigo precisava controlar na mão.
//
// ---------- e o que se perdeu com o canal fora do ar ----------
// `aoRecuperar` (opcional) é chamado quando a conversa precisa pedir o
// histórico de novo, porque mensagens podem ter chegado sem passar pelo
// tempo real — ver lib/tempoReal.js. `retomando` diz que esta assinatura
// é a aba voltando, e não a conversa abrindo.
/**
 * @param {{ tipo: string, alvoId: string }} alvo
 * @param {(msg: any) => void} aoChegar
 * @param {{ aoRecuperar?: () => unknown, retomando?: boolean }} [opcoes]
 * @returns {() => void} o cancelamento
 */
export function assinarChat({ tipo, alvoId }, aoChegar, opcoes = {}) {
  const { aoRecuperar, retomando = false } = opcoes;
  // ---------- o 1:1 NÃO abre canal, e é de propósito ----------
  // Ele abria: `chat-<meuId>-<alvoId>`, em `mensagens`, com filtro
  // `para=eq.<meuId>`. O `useMensagens` (montado no App, sempre ligado)
  // já assinava a MESMA tabela com o MESMO filtro, byte a byte.
  //
  // O `meuId` saiu junto do parâmetro: ele existia SÓ para montar aquele
  // filtro. Quem filtra por destinatário agora é o canal de sempre, com
  // o id da sessão — este lado só precisa saber de quem é a conversa.
  //
  // Dois canais com o mesmo filtro recebem duas ENTREGAS do mesmo
  // INSERT, e a cota de Realtime conta as duas: com uma conversa aberta,
  // toda mensagem custava o dobro. E não havia dado a mais para buscar —
  // o canal de sempre já recebe tudo dirigido a você; este só filtrava
  // `de === alvoId` no cliente.
  //
  // Agora ele escuta o carteiro local, que o `useMensagens` alimenta.
  // O contrato para quem chama não mudou: mesma função, mesmos
  // argumentos, e o retorno continua sendo o cancelamento.
  //
  // A dependência nova, dita: sem o `useMensagens` montado, isto não
  // recebe nada. Ele vive no App e cobre toda a sessão — mas é uma
  // ligação que antes não existia, e há teste prendendo as duas pontas.
  if (tipo !== "grupo") {
    const pararMensagens = ouvirMensagens(
      /** @param {{ de?: string }} msg */ (msg) => {
        if (msg && msg.de === alvoId) aoChegar(msg);
      }
    );
    // Quem sabe que o canal caiu e voltou é o `useMensagens`, dono do
    // canal: ele avisa por `pedirRecuperacao`, e é aqui que a conversa
    // ouve. `retomando` não se aplica: este lado não tem canal.
    const pararRecuperacao = aoRecuperar ? ouvirRecuperacao(aoRecuperar) : () => {};
    return () => {
      pararMensagens();
      pararRecuperacao();
    };
  }

  // ---------- o grupo continua com canal próprio ----------
  // Outra tabela (`grupo_mensagens`), outro filtro (`grupo_id`), e
  // ninguém mais a assina — nunca houve duplicata aqui.
  const canal = sb.channel(`gchat-${alvoId}`).on(
    "postgres_changes",
    {
      event: "INSERT",
      schema: "public",
      table: "grupo_mensagens",
      filter: `grupo_id=eq.${alvoId}`,
    },
    (payload) => aoChegar(payload.new)
  );

  return acompanharCanal(canal, {
    recuperar: aoRecuperar,
    reservaMs: aoRecuperar ? RESERVA_GRUPO_MS : 0,
    recuperarJa: retomando,
  });
}

// ---------- não lida que sobrevive a fechar o app ----------
// O aviso vivia SÓ na memória do navegador: uma lista no store,
// preenchida por um evento do Realtime que chega ao vivo. App fechado,
// outro aparelho, chat de grupo, reconexão do canal e troca de conta —
// os cinco perdiam o aviso, cada um do seu jeito.
//
// Agora quem guarda é o banco (supabase/nao-lidas.sql), e a contagem é
// DERIVADA do marcador de leitura: não há contador para manter em dia,
// e por isso não há contador para dessincronizar.

/** A função ainda não existe neste banco: quem não rodou o SQL. */
/** @param {{code?: string, message?: string}|null|undefined} e */
const semAFuncao = (e) =>
  e &&
  (e.code === "42883" || e.code === "PGRST202" || /nao_lidas|marcar_lida/.test(e.message || ""));

/**
 * Quantas não lidas por conversa, do servidor.
 *
 * `null` — e não lista vazia — quando o banco ainda não tem a função:
 * quem chama precisa distinguir "não há nada não lido" de "não dá para
 * saber", senão apagaria da tela um aviso que o Realtime pôs lá.
 *
 * @returns {Promise<{tipo: string, alvo_id: string, quantas: number,
 *   ultima: string}[] | null>}
 */
export async function naoLidasDoServidor() {
  const { data, error } = await sb.rpc("nao_lidas");
  if (error) {
    if (semAFuncao(error)) return null;
    throw error;
  }
  return (data || []).map(
    /** @param {{ quantas?: unknown }} r */
    (r) => ({ ...r, quantas: Number(r.quantas) || 0 })
  );
}

/**
 * Marca a conversa como lida AGORA, pelo relógio do servidor.
 *
 * O horário não sai daqui de propósito: o relógio do aparelho pode estar
 * adiantado, e um marcador no futuro esconderia mensagem que ainda vai
 * chegar. A função também não deixa o marcador andar para trás.
 *
 * Falha em silêncio: marcar leitura é consequência de abrir a conversa,
 * e um erro aqui não pode impedir a pessoa de ler.
 *
 * @param {"amigo"|"grupo"} tipo
 * @param {string} alvoId
 * @returns {Promise<boolean>} se o servidor registrou
 */
export async function marcarLidaNoServidor(tipo, alvoId) {
  if (!alvoId) return false;
  try {
    const { error } = await sb.rpc("marcar_lida", { p_tipo: tipo, p_alvo: alvoId });
    return !error;
  } catch {
    return false;
  }
}
