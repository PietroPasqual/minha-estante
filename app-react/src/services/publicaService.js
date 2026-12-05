// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: estante pública ----------
// Aberta por link (?share=...), sem precisar de login.
/**
 * @param {string} shareId
 * @returns {Promise<any[]>}
 */
export async function estantePublica(shareId) {
  const { data, error } = await sb.rpc("estante_publica", { share: shareId });
  if (error) throw error;
  return data || [];
}

// ---------- a aparência de quem é dono do link ----------
// Título, id da cor, os uuid da vitrine e o que a Fase 2 acrescentou.
// Nada de nome de obra nem de capa — as capas saem destes uuid
// resolvidos contra a lista que a `estantePublica` acima já baixou, e um
// uuid é MENOS dado que uma URL, não mais.
//
// Falha em silêncio, virando `null`: num banco sem a migração a função
// não existe (PGRST202), e a estante pública tem de abrir do mesmo jeito
// — só sem cor e sem vitrine, que é como ela sempre foi.
//
// ---------- por que este arquivo aceita DOIS formatos ----------
// A função nasceu `returns table (titulo, cor_destaque, destaques)` e
// vira `returns jsonb` na migração da Fase 2. O motivo da troca está no
// .sql; o motivo de o APP aceitar os dois é a ordem em que as duas
// coisas chegam ao ar.
//
// `create or replace` NÃO muda o tipo de retorno de uma função: é
// preciso `drop` e `create`. Entre os dois há uma janela de segundos em
// que a estante pública de todo mundo quebra. E o deploy do app e a
// execução do SQL no painel são gestos separados, feitos por gente, em
// ordem que ninguém garante.
//
// Com este código no ar ANTES da migração, as duas ordens funcionam: com
// a função velha ele lê a linha, com a nova lê o objeto. Depois que a
// migração estiver rodada em todo lugar, o ramo do array pode sair — e
// só então.
/**
 * @param {string} shareId
 * @returns {Promise<import("../tipos/tabelas").AparenciaPublica|null>}
 */
export async function aparenciaPublica(shareId) {
  const { data, error } = await sb.rpc("aparencia_publica", { share: shareId });
  if (error) return null;
  // `jsonb` chega como objeto; `returns table` chega como array de uma
  // linha. `data[0]` de um array vazio é `undefined`, e o `if` abaixo
  // trata — é o caso do link desligado, que devolve zero linhas.
  const linha = Array.isArray(data) ? data[0] : data;
  if (!linha) return null;
  /** @param {unknown} v */
  const texto = (v) => (typeof v === "string" && v ? v : null);
  /** @param {unknown} v @returns {string[]} */
  const lista = (v) => (Array.isArray(v) ? v : []);
  return {
    titulo: texto(linha.titulo),
    cor: texto(linha.cor_destaque),
    destaques: lista(linha.destaques),
    // ---------- daqui para baixo, só a função nova devolve ----------
    // Na função velha estas chaves não existem, e `undefined` passa
    // pelos normalizadores virando `null` ou `[]`. Ou seja: um banco sem
    // a migração desenha exatamente o que desenhava antes, sem um `if`
    // de versão em lugar nenhum.
    banner: texto(linha.banner_url),
    moldura: texto(linha.moldura),
    molduraCor: texto(linha.moldura_cor),
    insignias: lista(linha.insignias),
    // O status só chega se ainda valer: quem decide isso é o banco, na
    // própria consulta. O relógio de quem visita não entra na conta — e
    // não deveria mesmo, porque ele é de quem está olhando.
    statusEmoji: texto(linha.status_emoji),
    statusTexto: texto(linha.status_texto),
    lendoAgora: texto(linha.lendo_agora),
    obraDaVez: texto(linha.obra_da_vez),
    listaDestaque: texto(linha.lista_destaque),
    ordemModulos: lista(linha.ordem_modulos),
    // `!== false` e não `|| true`: antes da migração a chave não existe
    // e chega `undefined`, que quer dizer "mostra" — o mesmo que o
    // `default true` da coluna. Só um `false` explícito esconde.
    mostrarNivel: linha.mostrar_nivel !== false,
  };
}

// ---------- o perfil pelo endereço: estanty.com.br/<nick>, sem conta ----------
// Ver supabase/perfil-sem-login.sql. A régua é a de Configurações →
// Privacidade: só o perfil em "Qualquer pessoa" responde, e a estante (com
// o nível e a vitrine) só se ela TAMBÉM estiver em "Qualquer pessoa".
//
// Três respostas, e a tela precisa distinguir as três:
//   - o perfil                       → desenha
//   - `null`                         → não existe, ou não abre para quem
//                                      não tem conta (o banco responde
//                                      igual de propósito: fechado e
//                                      inexistente não se distinguem)
//   - `PerfilPublicoIndisponivel`    → o banco ainda não tem a função
//                                      (SQL não rodado): a tela volta a
//                                      ser a porta de entrada de antes
// Qualquer outro erro (rede, banco fora) sobe como veio.

/** O banco ainda não tem a `perfil_por_nick` (o SQL não rodou). */
export class PerfilPublicoIndisponivel extends Error {
  constructor() {
    super("perfil_por_nick ainda não existe neste banco");
    this.name = "PerfilPublicoIndisponivel";
  }
}

/** @param {{ code?: string } | null | undefined} erro */
const funcaoAusente = (erro) =>
  Boolean(erro && (erro.code === "PGRST202" || erro.code === "42883"));

/**
 * @typedef {object} PerfilPublico
 * @property {string} nick
 * @property {string} nome
 * @property {string|null} avatarUrl
 * @property {string|null} bio
 * @property {string|null} titulo
 * @property {string|null} cor
 * @property {string|null} moldura
 * @property {string|null} molduraCor
 * @property {string[]} insignias
 * @property {boolean} mostrarNivel
 * @property {string|null} statusEmoji
 * @property {string|null} statusTexto
 * @property {boolean} estanteAberta
 * @property {string[]} destaques
 * @property {import("../lib/nivel").Totais|null} totais
 */

/**
 * @param {string} nick
 * @returns {Promise<PerfilPublico|null>}
 */
export async function perfilPorNick(nick) {
  const { data, error } = await sb.rpc("perfil_por_nick", { nick });
  if (error) {
    if (funcaoAusente(error)) throw new PerfilPublicoIndisponivel();
    throw error;
  }
  if (!data || typeof data !== "object") return null;
  /** @param {unknown} v */
  const texto = (v) => (typeof v === "string" && v ? v : null);
  /** @param {unknown} v @returns {string[]} */
  const lista = (v) => (Array.isArray(v) ? v : []);
  const t = data.totais;
  return {
    nick: texto(data.nick) || nick,
    nome: texto(data.nome) || texto(data.nick) || nick,
    avatarUrl: texto(data.avatar_url),
    bio: texto(data.bio),
    titulo: texto(data.titulo),
    cor: texto(data.cor_destaque),
    moldura: texto(data.moldura),
    molduraCor: texto(data.moldura_cor),
    insignias: lista(data.insignias),
    // O mesmo `!== false` da aparência: só um `false` explícito esconde.
    mostrarNivel: data.mostrar_nivel !== false,
    statusEmoji: texto(data.status_emoji),
    statusTexto: texto(data.status_texto),
    estanteAberta: data.estante_aberta === true,
    destaques: lista(data.destaques),
    // Nulo com a estante fechada: o nível é a soma do que a pessoa leu.
    totais:
      t && typeof t === "object"
        ? {
            capitulos: Number(t.capitulos) || 0,
            episodios: Number(t.episodios) || 0,
            paginas: Number(t.paginas) || 0,
            minutos: Number(t.minutos) || 0,
          }
        : null,
  };
}

/**
 * A estante do perfil aberto pelo endereço. Vazia quando ela não abre
 * para quem não tem conta — o banco confere de novo, e não confia que a
 * tela só pergunta quando `estanteAberta` veio verdadeiro.
 *
 * @param {string} nick
 * @returns {Promise<any[]>}
 */
export async function estantePorNick(nick) {
  const { data, error } = await sb.rpc("estante_por_nick", { nick });
  if (error) throw error;
  return data || [];
}
