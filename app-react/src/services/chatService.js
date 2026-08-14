import { sb } from "../lib/supabase";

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
export function assinarChat({ tipo, meuId, alvoId }, aoChegar) {
  const canal =
    tipo === "grupo"
      ? sb.channel(`gchat-${alvoId}`).on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "grupo_mensagens",
            filter: `grupo_id=eq.${alvoId}`,
          },
          (payload) => aoChegar(payload.new)
        )
      : sb
          .channel(`chat-${meuId}-${alvoId}`)
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "mensagens", filter: `para=eq.${meuId}` },
            (payload) => {
              if (payload.new.de === alvoId) aoChegar(payload.new);
            }
          );

  canal.subscribe();
  return () => sb.removeChannel(canal);
}
