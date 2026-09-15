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

// O campo da marca, ao lado do `CAMPO` do texto. Separado porque a obra
// carrega os dois e nenhum lugar deve escrever a string à mão.
const CAMPO_PUBLICA = "notes_publica";

// ---------- a coluna que talvez não exista ainda ----------
// Mesma situação do `midia_id` no socialService, e o mesmo desenho: o
// `publica` só passa a existir quando alguém roda o
// `notas-no-perfil.sql` no painel. Antes disso o PostgREST responde
// 42703 e recusa a consulta inteira — se ninguém tratasse, a estante
// abriria sem NENHUMA anotação, que é bem pior do que abrir sem a marca.
/** @param {{code?: string, message?: string}|null|undefined} erro */
const colunaPublicaAusente = (erro) =>
  !!erro &&
  (erro.code === "42703" ||
    /publica|column .* does not exist|schema cache/i.test(erro.message || ""));

/**
 * @param {Obra[]} obras
 * @param {{obra_id: string, texto?: string|null, publica?: boolean}[]} linhas
 * @returns {Obra[]}
 */
function juntarNotas(obras, linhas) {
  const porObra = new Map(linhas.map((n) => [n.obra_id, n]));
  return obras.map((o) => {
    const n = porObra.get(o.id);
    return { ...o, [CAMPO]: (n && n.texto) ?? null, [CAMPO_PUBLICA]: !!(n && n.publica) };
  });
}

// O caminho de antes do SQL: texto sim, marca não. Todas ficam
// `false` — que é a verdade, porque sem a coluna nada está publicado.
/**
 * @param {Obra[]} obras
 * @param {string} userId
 * @returns {Promise<Obra[]>}
 */
async function semPublica(obras, userId) {
  try {
    const data = await lerPaginas("obras_notas", "obra_id, texto", "obra_id", userId);
    return juntarNotas(obras, data);
  } catch {
    return obras;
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
    // ---------- a marca vem junto com o texto ----------
    // Uma segunda consulta para saber quais estão publicadas seria a
    // mesma tabela, as mesmas linhas e as mesmas páginas — e as duas
    // poderiam discordar no meio, deixando a tela dizer "no perfil" para
    // uma anotação cujo texto ela ainda não tem.
    //
    // Pedir a coluna que talvez não exista é o risco conhecido do
    // `midia_id` no socialService: o PostgREST recusa a consulta INTEIRA
    // (42703) e a estante ficaria sem anotação nenhuma até alguém rodar
    // o `notas-no-perfil.sql`. Por isso o `catch` lá embaixo tenta de
    // novo sem ela — ver `semPublica`.
    const data = await lerPaginas("obras_notas", "obra_id, texto, publica", "obra_id", userId);
    return juntarNotas(obras, data);
  } catch (erro) {
    if (colunaPublicaAusente(/** @type {any} */ (erro))) return semPublica(obras, userId);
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
 * @param {boolean|undefined} [publica]
 * @returns {Promise<void>}
 */
async function salvarNota(obraId, userId, texto, publica) {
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
  // ---------- apagar o texto apaga a marca junto ----------
  // O `delete` acima já faz isso, e é o comportamento certo: a linha some
  // inteira. O que esta função não pode é deixar a marca sobreviver a um
  // texto novo — quem apagou e reescreveu não renovou uma permissão de
  // publicar; por isso `publica` vem sempre de quem chamou, e nunca do
  // que estava na linha.
  const linha = {
    obra_id: obraId,
    user_id: userId,
    texto: limpo,
    publica: !!publica,
    updated_at: new Date().toISOString(),
  };
  const { error } = await sb.from("obras_notas").upsert(linha, { onConflict: "obra_id" });
  if (!error) return;

  // Antes do `notas-no-perfil.sql` a coluna não existe, e o upsert
  // inteiro seria recusado — a anotação pararia de salvar em silêncio,
  // que é justamente o sintoma que o SQL daquele arquivo avisa. Então
  // grava sem ela: o texto é o que a pessoa escreveu e não pode se
  // perder por causa de uma marca que este banco ainda não conhece.
  if (!colunaPublicaAusente(error)) throw error;
  const { publica: _fora, ...semMarca } = linha;
  const { error: erro2 } = await sb.from("obras_notas").upsert(semMarca, { onConflict: "obra_id" });
  if (erro2) throw erro2;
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
  // A marca mora na MESMA linha que o texto, e portanto também não é
  // coluna da `obras`. Deixá-la passar daria o mesmo 42703 do `notes`,
  // só que num caminho que ninguém testava.
  delete copia[CAMPO_PUBLICA];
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
  const criada = {
    ...data,
    [CAMPO]: (obra[CAMPO] || "").trim() || null,
    [CAMPO_PUBLICA]: !!obra[CAMPO_PUBLICA],
  };
  if (CAMPO in obra) {
    try {
      await salvarNota(data.id, data.user_id, obra[CAMPO], obra[CAMPO_PUBLICA]);
    } catch (e) {
      // A obra existe no banco. Devolvê-la dentro do erro é o que
      // permite a tela mostrá-la sem fingir que a anotação foi junto.
      throw new NotaNaoSalva({ ...data, [CAMPO]: null, [CAMPO_PUBLICA]: false }, e);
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
      await salvarNota(id, data.user_id, campos[CAMPO], campos[CAMPO_PUBLICA]);
    } catch (e) {
      throw new NotaNaoSalva(data, e);
    }
    return {
      ...data,
      [CAMPO]: (campos[CAMPO] || "").trim() || null,
      [CAMPO_PUBLICA]: !!campos[CAMPO_PUBLICA],
    };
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

// ---------- o erro que tem nome ----------
// A tela precisa distinguir "falhou" de "este banco ainda não sabe o que
// é publicar anotação" — a segunda tem uma saída (rodar o SQL) e a
// primeira não. Uma classe, e não um código solto, pelo mesmo motivo do
// `NotaNaoSalva` acima.
export class ColunaPublicaAusente extends Error {
  constructor() {
    super("A coluna obras_notas.publica não existe neste banco.");
    this.name = "ColunaPublicaAusente";
  }
}

// ---------- a marca de TODAS as anotações, de uma vez ----------
// O caminho normal é obra a obra, no formulário, e continua sendo: este
// aqui existe para quem já decidiu sobre a estante inteira e não quer
// abrir cinquenta obras para dizer a mesma coisa cinquenta vezes.
//
// ---------- por que ele é `eq("user_id", …)` e não uma lista de ids ----------
// Mandar os ids obrigaria a tela a ter TODAS as obras carregadas para
// acertar o alcance — e a estante grande deste projeto tem 736. Com o
// `eq`, o banco é quem varre, a RLS de dono é quem recorta ("só o dono
// muda suas notas"), e o resultado não depende de a tela estar em dia.
//
// Não cria linha nenhuma: `update` só toca no que já existe, então obra
// sem anotação continua sem. Publicar o vazio não significaria nada.
/**
 * @param {string} userId
 * @param {boolean} publica
 * @returns {Promise<number>} quantas anotações mudaram de estado
 */
export async function marcarTodasAsNotas(userId, publica) {
  const { data, error } = await sb
    .from("obras_notas")
    .update({ publica: !!publica })
    .eq("user_id", userId)
    // Só o que está no outro estado: sem isto, "esconder todas" com nada
    // publicado ainda gastaria uma escrita por linha e mexeria no
    // `updated_at` de anotações que ninguém tocou.
    .eq("publica", !publica)
    .select("obra_id");
  if (error) {
    // Antes do `notas-no-perfil.sql` a coluna não existe. Dizer "0
    // mudaram" seria mentira tranquilizadora; quem chamou precisa saber
    // que o botão não fez nada e por quê.
    if (colunaPublicaAusente(error)) throw new ColunaPublicaAusente();
    throw error;
  }
  return (data || []).length;
}
