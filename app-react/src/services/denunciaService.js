// @ts-check
import { sb } from "../lib/supabase";
import { mensagemDoErro, problemaNoPedido } from "../lib/denuncias";

// ---------- Camada de serviço: denúncias ----------
// Tudo passa por função do banco — `denunciar` e `cancelar_denuncia`,
// as duas `security definer`. Não existe insert direto daqui, e isso é
// a razão de ser do arquivo supabase/denuncias.sql: quem escreve o
// `denunciante_id` é o `auth.uid()` do token, nunca um campo que o
// navegador mande.
//
// Ler é o contrário: a leitura das PRÓPRIAS denúncias é um `select`
// comum, e quem a limita é a política de RLS. Não precisa de função
// porque não há nada a esconder de quem já é o dono da linha.

// ---------- a função pode ainda não existir ----------
// Ela só passa a existir depois de alguém rodar o denuncias.sql no
// painel. Antes disso o PostgREST responde 404/42883, e a diferença
// importa: "ainda não instalado" não é "sua denúncia falhou". Mesmo
// padrão do notasService.
/** @param {{code?: string, message?: string}|null|undefined} erro */
const funcaoAusente = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    erro.code === "PGRST205" ||
    /could not find|does not exist|schema cache/i.test(erro.message || ""));

export class DenunciaIndisponivel extends Error {
  constructor() {
    super("As denúncias ainda não foram ativadas neste servidor.");
    this.name = "DenunciaIndisponivel";
  }
}

/**
 * @param {{ tipo: string, alvoId: string, motivo: string, detalhes?: string }} pedido
 * @returns {Promise<string>} o id da denúncia criada
 */
export async function denunciar({ tipo, alvoId, motivo, detalhes = "" }) {
  // A checagem local não substitui a do banco — ela evita a ida quando
  // já dá para saber a resposta. O que vale é o `check` de lá, porque é
  // o único que uma chamada montada à mão também atravessa.
  const problema = problemaNoPedido({ tipo, alvoId, motivo, detalhes });
  if (problema) throw new Error(problema);

  const { data, error } = await sb.rpc("denunciar", {
    p_tipo: tipo,
    p_alvo: alvoId,
    p_motivo: motivo,
    p_detalhes: detalhes.trim() || null,
  });
  if (error) {
    if (funcaoAusente(error)) throw new DenunciaIndisponivel();
    throw new Error(mensagemDoErro(error));
  }
  return /** @type {string} */ (data);
}

/**
 * As próprias, mais recentes primeiro. A RLS é que faz o "próprias" —
 * o filtro por usuário nem precisa vir daqui.
 * @returns {Promise<Array<{ id: string, tipo_alvo: string, alvo_titulo: string|null, motivo: string, status: string, created_at: string }>>}
 */
export async function minhasDenuncias() {
  const { data, error } = await sb
    .from("denuncias")
    .select("id, tipo_alvo, alvo_titulo, motivo, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) {
    if (funcaoAusente(error)) return [];
    throw new Error(mensagemDoErro(error));
  }
  return data || [];
}

/**
 * @param {string} id
 * @returns {Promise<boolean>} falso quando não havia pendente própria com esse id
 */
export async function cancelar(id) {
  const { data, error } = await sb.rpc("cancelar_denuncia", { p_id: id });
  if (error) {
    if (funcaoAusente(error)) throw new DenunciaIndisponivel();
    throw new Error(mensagemDoErro(error));
  }
  return !!data;
}
