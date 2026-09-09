// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: bloqueio ----------
// A regra inteira mora em supabase/bloqueio.sql, e este arquivo é só o
// telefone. Isso não é arrumação: a chave `anon` viaja no bundle, então
// qualquer pessoa monta estas chamadas à mão — regra escrita aqui não é
// regra, é sugestão.
//
// ---------- por que bloquear passa por função e desbloquear não ----------
// Bloquear tem efeito colateral: desfaz a amizade e o seguir, nos dois
// sentidos. São quatro comandos que precisam acontecer juntos, e três
// chamadas daqui não são uma transação — um `insert` que dá certo
// seguido de um `delete` que falha deixaria a pessoa bloqueada e ainda
// amiga, que é o pior dos dois mundos. Por isso a tabela não tem
// política de INSERT e a escrita é só pela `bloquear()`.
//
// Desbloquear é apagar a própria linha e não desfaz nada: cabe numa
// política de DELETE, e um `delete` comum basta. Mesmo desenho que o
// `deixarDeSeguir` do socialService já usa.

// ---------- a função pode ainda não existir ----------
// Ela só passa a existir depois de alguém rodar o bloqueio.sql no
// painel. Antes disso o PostgREST responde 404/42883, e a diferença
// importa: "ainda não instalado" não é "o bloqueio falhou". Mesmo
// padrão do denunciaService e do notasService.
/** @param {{code?: string, message?: string}|null|undefined} erro */
const funcaoAusente = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    erro.code === "PGRST205" ||
    /could not find|does not exist|schema cache/i.test(erro.message || ""));

export class BloqueioIndisponivel extends Error {
  constructor() {
    super("O bloqueio ainda não foi ativado neste servidor.");
    this.name = "BloqueioIndisponivel";
  }
}

/**
 * Bloqueia alguém. Desfaz a amizade e o seguir nos dois sentidos, do
 * lado do banco e numa transação só.
 * @param {string} quem
 * @returns {Promise<void>}
 */
export async function bloquear(quem) {
  const { error } = await sb.rpc("bloquear", { p_alvo: quem });
  if (error) {
    if (funcaoAusente(error)) throw new BloqueioIndisponivel();
    throw new Error(mensagem(error));
  }
}

/**
 * @param {string} quem
 * @returns {Promise<void>}
 */
export async function desbloquear(quem) {
  // Sem `.eq("bloqueador", …)`: a política de DELETE já limita à
  // própria linha, e repetir o filtro aqui daria a impressão de que é
  // ele que protege. Não é — ele viajaria num pedido que qualquer um
  // reescreve.
  const { error } = await sb.from("bloqueios").delete().eq("bloqueado", quem);
  if (error) {
    if (funcaoAusente(error)) throw new BloqueioIndisponivel();
    throw new Error(mensagem(error));
  }
}

/**
 * Só os que EU bloqueei. Quem faz o "só os meus" é a RLS, não este
 * filtro — a política de SELECT alcança apenas `bloqueador = auth.uid()`.
 *
 * O nome de quem foi bloqueado NÃO sai daqui junto, e o motivo é a
 * própria costura: as políticas de `perfis` escondem o perfil do
 * bloqueado, então um `join` devolveria nome nulo. Quem monta a lista
 * busca o nome por fora, ou mostra o que guardou.
 * @returns {Promise<Array<{ bloqueado: string, created_at: string }>>}
 */
export async function meusBloqueios() {
  const { data, error } = await sb
    .from("bloqueios")
    .select("bloqueado, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    // Tabela ausente devolve lista vazia, e não erro: uma tela de
    // "Bloqueados" que explode num servidor sem o SQL rodado é pior que
    // uma tela vazia.
    if (funcaoAusente(error)) return [];
    throw new Error(mensagem(error));
  }
  return data || [];
}

// As frases que a `bloquear()` levanta são de `raise exception`, e
// chegam cruas ("nao da para bloquear a si mesmo"). Traduzir aqui evita
// pôr texto de banco na tela — e o que não se reconhece vira uma frase
// genérica, nunca o erro cru, que costuma trazer nome de tabela.
/** @param {{message?: string}|null|undefined} erro */
function mensagem(erro) {
  const cru = String(erro?.message || "");
  if (/bloquear a si mesmo/i.test(cru)) return "Não dá para bloquear você mesmo.";
  if (/pessoa nao encontrada/i.test(cru)) return "Essa pessoa não existe mais.";
  if (/precisa estar logado/i.test(cru)) return "Entre na sua conta para bloquear.";
  return "Não consegui completar. Tente de novo.";
}
