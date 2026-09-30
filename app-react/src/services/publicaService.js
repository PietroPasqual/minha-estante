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
