// @ts-check
import { sb } from "../lib/supabase";
import { mensagemDoErro, problemaNoTexto } from "../lib/depoimentos";

/** @typedef {import("../tipos/tabelas").Depoimento} Depoimento */

// ---------- Camada de serviço: depoimentos ----------
// Tudo aqui é `select`, `insert`, `update` e `delete` comuns na tabela
// `depoimentos`: quem decide o que cada um pode é a RLS, e o que cada
// um pode MUDAR é o gatilho — ver supabase/depoimentos.sql. Nenhuma
// regra mora neste arquivo, e isso não é arrumação: a chave anon está
// no bundle, e regra no cliente não é regra.
//
// O que o serviço faz é traduzir: a recusa do banco vira frase
// (`mensagemDoErro`), e "a tabela ainda não existe" vira um erro de
// OUTRO tipo, porque a tela diz coisas diferentes para "ninguém rodou o
// SQL" e para "sua gravação falhou".

// As colunas que a tela lê. Nunca `*`: o `colunas-do-banco.test.js`
// confere cada nome contra o `@typedef`.
const COLUNAS = "id,autor_id,dono_id,texto,status,created_at,updated_at";

// ---------- a tabela pode ainda não existir ----------
// Só passa a existir depois de alguém rodar o depoimentos.sql no
// painel. Antes disso o PostgREST responde PGRST205 (tabela fora do
// cache de esquema) ou o Postgres 42P01 — e a diferença importa: o
// perfil precisa abrir sem o bloco, e a escrita precisa dizer que falta
// a migração. Mesmo padrão do denunciaService.
/** @param {{code?: string, message?: string}|null|undefined} erro */
const tabelaAusente = (erro) =>
  !!erro &&
  (erro.code === "PGRST205" ||
    erro.code === "42P01" ||
    /could not find the table|relation .* does not exist|schema cache/i.test(erro.message || ""));

export class DepoimentosIndisponiveis extends Error {
  constructor() {
    super("Os depoimentos precisam da migração do banco (supabase/depoimentos.sql).");
    this.name = "DepoimentosIndisponiveis";
  }
}

/**
 * Os depoimentos do perfil de alguém — os que a RLS deixa esta sessão
 * ver: para o dono, todos; para o autor, os próprios; para o resto, só
 * os aprovados. Mais novo primeiro.
 *
 * Sem a tabela devolve lista vazia, e não erro: o perfil é a tela
 * principal, e um bloco a menos é o custo certo de uma migração que
 * ainda não rodou.
 *
 * @param {string} donoId
 * @returns {Promise<Depoimento[]>}
 */
export async function doPerfil(donoId) {
  const { data, error } = await sb
    .from("depoimentos")
    .select(COLUNAS)
    .eq("dono_id", donoId)
    .order("created_at", { ascending: false });
  if (error) {
    if (tabelaAusente(error)) return [];
    throw new Error(mensagemDoErro(error));
  }
  return /** @type {Depoimento[]} */ (data || []);
}

/**
 * Quantos depoimentos esperam a moderação do dono. Só a CONTAGEM (`head`),
 * sem baixar texto nenhum: serve à bolinha da navegação, que só precisa
 * saber se há algo. Sem a tabela, zero.
 *
 * @param {string} donoId
 * @returns {Promise<number>}
 */
export async function pendentesDe(donoId) {
  const { count, error } = await sb
    .from("depoimentos")
    .select("id", { count: "exact", head: true })
    .eq("dono_id", donoId)
    .eq("status", "pendente");
  if (error) return 0;
  return count || 0;
}

/**
 * Escreve um depoimento no perfil de alguém. O `autor_id` NÃO viaja
 * daqui: a política de insert exige `auth.uid() = autor_id`, e o
 * default da coluna é… nenhum — então ele vai, mas é o id da própria
 * sessão, e o gatilho recusa qualquer outro. O `status` também não vai:
 * o gatilho força `pendente`, e mandar "aprovado" só documentaria uma
 * intenção que o banco ignora.
 *
 * @param {string} meuId
 * @param {string} donoId
 * @param {string} texto
 * @returns {Promise<Depoimento>}
 */
export async function escrever(meuId, donoId, texto) {
  const problema = problemaNoTexto(texto);
  if (problema) throw new Error(problema);
  const { data, error } = await sb
    .from("depoimentos")
    .insert({ autor_id: meuId, dono_id: donoId, texto: texto.trim() })
    .select(COLUNAS)
    .single();
  if (error) {
    if (tabelaAusente(error)) throw new DepoimentosIndisponiveis();
    throw new Error(mensagemDoErro(error));
  }
  return /** @type {Depoimento} */ (data);
}

/**
 * O autor troca o texto. O status volta a `pendente` no banco (gatilho),
 * e a linha devolvida já vem assim — a tela adota o que voltou.
 *
 * @param {string} id
 * @param {string} texto
 * @returns {Promise<Depoimento>}
 */
export async function editar(id, texto) {
  const problema = problemaNoTexto(texto);
  if (problema) throw new Error(problema);
  const { data, error } = await sb
    .from("depoimentos")
    .update({ texto: texto.trim() })
    .eq("id", id)
    .select(COLUNAS)
    .single();
  if (error) {
    if (tabelaAusente(error)) throw new DepoimentosIndisponiveis();
    throw new Error(mensagemDoErro(error));
  }
  return /** @type {Depoimento} */ (data);
}

/**
 * O dono aprova, recusa ou esconde. Só o status vai: o gatilho recusa
 * qualquer outra coluna vinda do dono, e o `select` devolve a linha
 * como ficou.
 *
 * @param {string} id
 * @param {"aprovado"|"recusado"|"oculto"} status
 * @returns {Promise<Depoimento>}
 */
export async function moderar(id, status) {
  const { data, error } = await sb
    .from("depoimentos")
    .update({ status })
    .eq("id", id)
    .select(COLUNAS)
    .single();
  if (error) {
    if (tabelaAusente(error)) throw new DepoimentosIndisponiveis();
    throw new Error(mensagemDoErro(error));
  }
  return /** @type {Depoimento} */ (data);
}

/**
 * Autor ou dono apagam. Quem não é nenhum dos dois não alcança a linha
 * (RLS), e o delete de zero linhas não é erro — é o que "apagar o que
 * já não existe" deve ser.
 *
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function apagar(id) {
  const { error } = await sb.from("depoimentos").delete().eq("id", id);
  if (error) {
    if (tabelaAusente(error)) throw new DepoimentosIndisponiveis();
    throw new Error(mensagemDoErro(error));
  }
}
