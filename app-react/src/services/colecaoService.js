// @ts-check
import { sb } from "../lib/supabase";

const CAMPOS = "nome, visibilidade, share_id, capas_obras, ordem_obras";

// Pastas e sua publicação compartilham a tabela colecoes. Os membros
// continuam em obras.serie; criar a pasta não muda suas obras.
/**
 * @param {string} userId
 * @returns {Promise<any[]>}
 */
export async function listarColecoes(userId) {
  const { data, error } = await sb.from("colecoes").select(CAMPOS).eq("user_id", userId);
  if (error) throw error;
  return data || [];
}

// Cria apenas o que falta. Nunca sobrescreve visibilidade nem share_id
// de uma pasta antiga ou criada em outro dispositivo.
/** @param {string} userId @param {string[]} nomes */
export async function garantirPastas(userId, nomes) {
  if (!nomes.length) return [];
  const { data, error } = await sb
    .from("colecoes")
    .upsert(
      nomes.map((nome) => ({ user_id: userId, nome })),
      {
        onConflict: "user_id,nome",
        ignoreDuplicates: true,
      }
    )
    .select(CAMPOS);
  if (error) throw error;
  return data || [];
}

// ---------- Publicar, agora em três estados ----------
// `upsert` porque os casos são o mesmo gesto para quem usa: publicar
// pela primeira vez (não há linha) e mudar de estado (há linha). O
// `share_id` NÃO vai no payload de propósito — assim voltar para `link`
// devolve o endereço antigo a funcionar, em vez de emitir um token novo
// e furar o que a pessoa já mandou para alguém.
//
// Uma função para os três estados, e não uma por estado: com três
// valores exclusivos, "publicar" e "despublicar" deixaram de ser os dois
// lados de uma coisa só. Quem chama diz o estado que quer.
/**
 * @param {string} userId
 * @param {string} nome
 * @param {"privada"|"perfil"|"link"} visibilidade
 */
export async function definirVisibilidadeColecao(userId, nome, visibilidade) {
  // Voltar para privada é `update` e não `upsert`: criar uma linha para
  // registrar "isto está privado" seria guardar o padrão como se fosse
  // escolha. Sem linha, não faz nada e não é erro — já estava privada.
  if (visibilidade === "privada") {
    const { data, error } = await sb
      .from("colecoes")
      .update({ visibilidade })
      .eq("user_id", userId)
      .eq("nome", nome)
      .select(CAMPOS)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  const { data, error } = await sb
    .from("colecoes")
    .upsert({ user_id: userId, nome, visibilidade }, { onConflict: "user_id,nome" })
    .select(CAMPOS)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Apagar a linha é diferente de despublicar: mata o token. É o que serve
// para a coleção órfã (a pasta foi renomeada e a linha ficou para trás)
// e para quem quer que o link velho nunca mais funcione, nem se
// republicar depois.
/**
 * @param {string} userId
 * @param {string} nome
 */
export async function removerColecao(userId, nome) {
  const { error } = await sb.from("colecoes").delete().eq("user_id", userId).eq("nome", nome);
  if (error) throw error;
}

/**
 * @param {string} userId
 * @param {string} nome
 * @param {{capas_obras?: string[], ordem_obras?: string[]}} mudanca
 */
export async function salvarOrganizacaoPasta(userId, nome, mudanca) {
  const campos = {};
  if (Object.hasOwn(mudanca, "capas_obras")) campos.capas_obras = mudanca.capas_obras;
  if (Object.hasOwn(mudanca, "ordem_obras")) campos.ordem_obras = mudanca.ordem_obras;
  const { data, error } = await sb
    .from("colecoes")
    .update(campos)
    .eq("user_id", userId)
    .eq("nome", nome)
    .select(CAMPOS)
    .single();
  if (error) throw error;
  if (!data) throw new Error("A pasta não foi encontrada.");
  return data;
}

// Uma transação para toda a seleção. JSON evita o limite de linhas de
// resposta do PostgREST em estantes com mais de mil obras selecionadas.
/** @param {string[]} ids @param {string|null} destino @returns {Promise<any[]>} */
export async function moverObrasParaPasta(ids, destino) {
  const { data, error } = await sb.rpc("mover_obras_pasta", { obras_ids: ids, destino });
  if (error) throw error;
  return data || [];
}

// ---------- Retirar o anúncio da lista ----------
// Despublicar apaga os eventos `listou` daquela coleção.
//
// ---------- por que apagar, e não esconder ----------
// O bloco 4 do atividades.sql proíbe guardar em `atividades` uma cópia
// do que outra tabela governa, e o nome da coleção é exatamente isso: a
// visibilidade dela mora em `colecoes`. O plano era o feed juntar as
// duas tabelas e deixar a visibilidade decidir.
//
// Só que a RLS de `colecoes` é de DONO — e tem de ser, porque a linha
// carrega o `share_id`. Então o feed de um amigo não consegue fazer esse
// join: para ele, a tabela não existe. A opção de abrir `colecoes` para
// terceiros está fora de questão pelo token.
//
// Sobra apagar, e isso está de acordo com a casa: `atividades` já não
// tem UPDATE de propósito ("quem se arrepende apaga"). Despublicar é
// arrepender-se, e deixar "Ana publicou a lista X" no feed de todo mundo
// depois que a Ana retirou a lista é justamente o que o bloco 4 queria
// evitar.
//
// Falha em silêncio é problema de quem chama: não conseguir apagar o
// anúncio não pode impedir a despublicação de acontecer.
/**
 * @param {string} userId
 * @param {string} nome
 */
export async function apagarEventosDaLista(userId, nome) {
  const { error } = await sb
    .from("atividades")
    .delete()
    .eq("user_id", userId)
    .eq("tipo", "listou")
    .eq("colecao", nome);
  if (error) throw error;
}

// ---------- As listas que aparecem num perfil ----------
// Nome, quantas obras e até quatro capas. NUNCA o `share_id`: a RLS de
// `colecoes` é de dono justamente porque a linha carrega o token, e a
// função no banco nem lê a coluna. Ver supabase/listas-no-perfil.sql.
//
// A autorização é a mesma da estante (`pode_ver_estante`), então uma
// lista no perfil não pode ser mais aberta que a estante de onde ela
// sai. Perfil sem lista nenhuma devolve `[]`, e não é erro.
/**
 * @param {string} dono
 * @returns {Promise<any[]>}
 */
export async function listasDoPerfil(dono) {
  const { data, error } = await sb.rpc("listas_do_perfil", { dono });
  if (error) throw error;
  return data || [];
}

// Uma dessas listas, aberta. Endereçada por (dono, nome) e não por
// token — o token é do link, e esta porta não é o link.
/**
 * @param {string} dono
 * @param {string} lista
 * @returns {Promise<any[]>}
 */
export async function listaDoPerfil(dono, lista) {
  const { data, error } = await sb.rpc("lista_do_perfil", { dono, lista });
  if (error) throw error;
  return data || [];
}

// ---------- A lista aberta por link ----------
// Sem login, como a estante pública. Quem protege é a função no banco:
// ela só responde para coleção com `visibilidade = 'link'`.
/**
 * @param {string} shareId
 * @returns {Promise<any[]>}
 */
export async function listaPublica(shareId) {
  const { data, error } = await sb.rpc("colecao_publica", { share: shareId });
  if (error) throw error;
  return data || [];
}
