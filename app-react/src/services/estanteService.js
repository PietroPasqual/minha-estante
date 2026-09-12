// @ts-check
import { sb } from "../lib/supabase";

/** @typedef {import("../tipos/tabelas").Obra} Obra */

// ---------- Camada de serviço: Estante ----------
// Isola TODA a comunicação com o Supabase sobre "obras".
// Os componentes/store nunca chamam o sb diretamente — chamam essas
// funções. Vantagem: se um dia trocar de banco, muda só aqui.
//
// ---------- o `// @ts-check` lá em cima ----------
// Este foi o primeiro arquivo verificado, e é o mais exposto: aqui é
// onde nome de coluna vira texto (`select("*")`, `eq("user_id", …)`) e
// onde `data` pode ser nulo em toda chamada. Ver `jsconfig.json` para o
// que já entrou e o que falta.

// ---------- a anotação mudou de tabela ----------
// `obras.notes` era a anotação privada, e a RLS é por LINHA: as
// políticas "amigos podem ver obras" e "colegas de grupo veem obras"
// entregam a linha INTEIRA para quem passa por elas. O app nunca pedia
// esse campo para outra pessoa — há três arquivos de teste guardando
// isso — mas o app não é a regra: bastava um amigo montar
// `?select=notes` na mão.
//
// Agora ela mora na `obras_notas`, que só tem política para o dono (ver
// supabase/notas-em-tabela-propria.sql). Daqui para fora nada mudou: as
// telas continuam recebendo e mandando `obra.notes`, e é esta camada
// que junta e separa. Foi de propósito — `Card`, `ObraForm`,
// `conquistas` e os importadores não precisam saber de nada disso.
const CAMPO = "notes";

// Cursor pela chave imutável: atualizar o progresso durante a leitura
// não desloca as páginas. Continuamos até uma página vazia, inclusive
// quando o servidor impõe um limite menor que o solicitado.
/**
 * @param {"obras"|"obras_notas"} tabela
 * @param {string} colunas
 * @param {"id"|"obra_id"} chave
 * @param {string} userId
 * @returns {Promise<any[]>}
 */
async function lerPaginas(tabela, colunas, chave, userId) {
  const linhas = [];
  let cursor = null;
  for (;;) {
    let consulta = sb
      .from(tabela)
      .select(colunas)
      .eq("user_id", userId)
      .order(chave, { ascending: true })
      .limit(500);
    if (cursor) consulta = consulta.gt(chave, cursor);
    const { data, error } = await consulta;
    if (error) throw error;
    if (!data?.length) return linhas;
    const pagina = /** @type {any[]} */ (data);
    const proximo = pagina[pagina.length - 1][chave];
    if (!proximo || (cursor && proximo <= cursor)) {
      throw new Error("Não foi possível avançar a leitura da estante.");
    }
    linhas.push(...pagina);
    cursor = proximo;
  }
}

// Junta as anotações do dono em páginas, sem uma consulta por obra.
/**
 * @param {Obra[]} obras
 * @param {string} userId
 * @returns {Promise<Obra[]>}
 */
async function comNotas(obras, userId) {
  if (!obras.length) return obras;
  try {
    const data = await lerPaginas("obras_notas", "obra_id, texto", "obra_id", userId);
    const porObra = new Map(data.map((n) => [n.obra_id, n.texto]));
    return obras.map((o) => ({ ...o, [CAMPO]: porObra.get(o.id) ?? null }));
  } catch {
    // Uma página incompleta não prova que as outras anotações são vazias.
    // Mantém o campo ausente (ou o valor legado) até a leitura completar.
    return obras;
  }
}

// Grava (ou apaga) a anotação de uma obra. Texto vazio vira remoção da
// linha, em vez de uma linha com string vazia: "sem anotação" é ausência.
/**
 * @param {string} obraId
 * @param {string} userId
 * @param {string|null|undefined} texto
 * @returns {Promise<void>}
 */
async function salvarNota(obraId, userId, texto) {
  const limpo = (texto || "").trim();
  // ---------- o `{ error }` era descartado nos dois caminhos ----------
  // A obra gravava, a anotação não, e a tela dizia "Obra atualizada".
  // Anotação é texto que a pessoa escreveu — some sem deixar rastro e
  // sem ninguém saber que sumiu.
  if (!limpo) {
    const { error } = await sb.from("obras_notas").delete().eq("obra_id", obraId);
    if (error) throw error;
    return;
  }
  const { error } = await sb
    .from("obras_notas")
    .upsert(
      { obra_id: obraId, user_id: userId, texto: limpo, updated_at: new Date().toISOString() },
      { onConflict: "obra_id" }
    );
  if (error) throw error;
}

// ---------- a obra foi, a anotação não ----------
// Não são uma transação: são duas tabelas e duas requisições. Quando a
// primeira passa e a segunda falha, nenhuma das duas respostas simples
// serve — "salvou" esconde a perda, e "não salvou" é mentira sobre a
// obra, que está gravada.
//
// Então o erro CARREGA a obra salva: quem chamou põe a mudança na tela
// (ela é real) e avisa sobre a anotação, com essas palavras.
export class NotaNaoSalva extends Error {
  /**
   * @param {any} obra a obra que FOI gravada
   * @param {any} causa o erro do banco na anotação
   */
  constructor(obra, causa) {
    super("A obra foi salva, mas a anotação não.");
    this.name = "NotaNaoSalva";
    this.obra = obra;
    this.causa = causa;
  }
}

// Separa a anotação do resto: ela não vai mais no insert/update da
// `obras`, e depois da parte 2 do SQL a coluna nem existe lá.
/**
 * O tipo de saída é `ObraLinha`, e não `Obra`: é ele que diz, para o
 * verificador e para quem lê, que daqui não sai mais nada que a tabela
 * `obras` não tenha. Sem essa troca o `tsc` acusa o `insert`/`update`
 * logo abaixo — e acusa com razão, porque `notes` não é coluna de lá.
 *
 * @param {Partial<Obra>} campos
 * @returns {Partial<import("../tipos/tabelas").ObraLinha>}
 */
const semNota = (campos) => {
  const copia = { ...campos };
  delete copia[CAMPO];
  return copia;
};

// busca todas as obras de um usuário
/**
 * @param {string} userId
 * @returns {Promise<Obra[]>}
 */
export async function listarObras(userId) {
  const data = await lerPaginas("obras", "*", "id", userId);
  data.sort(
    (a, b) =>
      String(b.updated_at || "").localeCompare(String(a.updated_at || "")) ||
      a.id.localeCompare(b.id)
  );
  return comNotas(data, userId);
}

// cria uma nova obra
/**
 * @param {Partial<Obra>} obra
 * @returns {Promise<Obra>}
 */
export async function criarObra(obra) {
  const { data, error } = await sb.from("obras").insert(semNota(obra)).select().single();
  if (error) throw error;
  // A anotação só pode ser gravada DEPOIS: a `obras_notas` tem chave
  // estrangeira para a obra, que até aqui não existia.
  const criada = { ...data, [CAMPO]: (obra[CAMPO] || "").trim() || null };
  if (CAMPO in obra) {
    try {
      await salvarNota(data.id, data.user_id, obra[CAMPO]);
    } catch (e) {
      // A obra existe no banco. Devolvê-la dentro do erro é o que
      // permite a tela mostrá-la sem fingir que a anotação foi junto.
      throw new NotaNaoSalva({ ...data, [CAMPO]: null }, e);
    }
  }
  return criada;
}

// Lê UMA obra do banco. Serve para recolocar na tela a verdade do
// servidor quando uma gravação é recusada — sem baixar a estante toda.
/**
 * @param {string} id
 * @returns {Promise<Obra|null>}
 */
export async function lerObra(id) {
  const { data, error } = await sb.from("obras").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data || null;
}

// atualiza campos de uma obra
/**
 * @param {string} id
 * @param {Partial<Obra>} campos
 * @returns {Promise<Obra>}
 */
export async function atualizarObra(id, campos) {
  const { data, error } = await sb
    .from("obras")
    .update({ ...semNota(campos), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  // `in` e não um teste de valor: quem manda `notes: ""` está APAGANDO a
  // anotação, e quem não manda o campo não quis mexer nela.
  if (CAMPO in campos) {
    try {
      await salvarNota(id, data.user_id, campos[CAMPO]);
    } catch (e) {
      throw new NotaNaoSalva(data, e);
    }
    return { ...data, [CAMPO]: (campos[CAMPO] || "").trim() || null };
  }
  return data;
}

// remove uma obra
/**
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function removerObra(id) {
  const { error } = await sb.from("obras").delete().eq("id", id);
  if (error) throw error;
}
