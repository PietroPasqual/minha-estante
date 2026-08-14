import { sb } from "../lib/supabase";
import { ouvirMensagens } from "../lib/mensagensRecebidas";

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

export async function enviarMensagem(paraId, texto) {
  const { error } = await sb.from("mensagens").insert({ para: paraId, texto });
  if (error) throw new Error("A mensagem não foi enviada — vocês precisam ser amigos.");
}

// O grupo tinha o mesmo defeito, e nele é pior: a conversa é de várias
// pessoas, então o teto de 100 se atinge muito mais rápido.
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

export async function enviarMensagemGrupo(grupoId, texto) {
  const { error } = await sb.from("grupo_mensagens").insert({ grupo_id: grupoId, texto });
  if (error) throw new Error("A mensagem não foi enviada.");
}

// Assina mensagens novas em tempo real.
// Devolve a função de cancelamento — o componente chama isso ao fechar,
// o que evita o vazamento de canais que o app antigo precisava controlar na mão.
export function assinarChat({ tipo, alvoId }, aoChegar) {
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
    return ouvirMensagens((msg) => {
      if (msg && msg.de === alvoId) aoChegar(msg);
    });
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

  canal.subscribe();
  return () => sb.removeChannel(canal);
}
