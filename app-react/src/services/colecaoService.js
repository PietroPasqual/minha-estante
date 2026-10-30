// @ts-check
import { sb } from "../lib/supabase";

// Pastas e sua publicação compartilham a tabela colecoes. Os membros
// continuam em obras.serie; criar a pasta não muda suas obras.
/**
 * @param {string} userId
 * @returns {Promise<any[]>}
 */
export async function listarColecoes(userId) {
  const { data, error } = await sb
    .from("colecoes")
    .select("nome, visibilidade, share_id")
    .eq("user_id", userId);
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
    .select("nome, visibilidade, share_id");
  if (error) throw error;
  return data || [];
}

// ---------- Quais pastas o SERVIDOR ainda usa ----------
// Para criar a linha de uma pasta antiga, ou apagar a de uma excluída, a
// palavra final é do servidor e não das obras do aparelho: um celular
// com a estante de ontem no cache ainda tem as obras na pasta que o PC
// acabou de excluir, e a traria de volta (revisão do PR #348).
//
// Uma consulta por nome, com `eq`, e não um `in`: o `in` do postgrest-js
// não escapa aspas, e nome de pasta é texto livre. São poucos nomes —
// só os que faltam linha.
/** @param {string} userId @param {string[]} nomes */
export async function pastasEmUso(userId, nomes) {
  const usadas = await Promise.all(
    nomes.map(async (nome) => {
      const { data, error } = await sb
        .from("obras")
        .select("id")
        .eq("user_id", userId)
        .eq("serie", nome)
        .limit(1);
      if (error) throw error;
      return data?.length ? nome : null;
    })
  );
  return new Set(usadas.filter(Boolean));
}

// Tira da pasta, no servidor, as obras que o aparelho não vê (postas
// nela em outro aparelho). Só o `excluirPasta` usa, e só depois de as
// obras que ele vê já terem saído pelo caminho de sempre. Devolve
// quantas saíram.
/** @param {string} userId @param {string} nome */
export async function tirarObrasDaPasta(userId, nome) {
  const { data, error } = await sb
    .from("obras")
    .update({ serie: null, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("serie", nome)
    .select("id");
  if (error) throw error;
  return data?.length || 0;
}

// ---------- Renomear uma pasta ----------
// A linha muda de nome no lugar, e o `share_id` vai junto: o link que a
// pessoa já mandou continua abrindo a mesma lista. Sem linha (pasta que
// nunca foi publicada nem criada pelo botão), não há o que renomear aqui
// e não é erro — o nome mora só nas obras.
/** @param {string} userId @param {string} antigo @param {string} novo */
export async function renomearColecao(userId, antigo, novo) {
  const { error } = await sb
    .from("colecoes")
    .update({ nome: novo })
    .eq("user_id", userId)
    .eq("nome", antigo);
  if (error) throw error;
}

// As obras que o aparelho não vê (postas na pasta em outro aparelho)
// mudam de pasta pelo servidor, como no `tirarObrasDaPasta`.
/** @param {string} userId @param {string} antigo @param {string} novo */
export async function moverObrasDePasta(userId, antigo, novo) {
  const { data, error } = await sb
    .from("obras")
    .update({ serie: novo, updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("serie", antigo)
    .select("id");
  if (error) throw error;
  return data?.length || 0;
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
      .select("nome, visibilidade, share_id")
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  const { data, error } = await sb
    .from("colecoes")
    .upsert({ user_id: userId, nome, visibilidade }, { onConflict: "user_id,nome" })
    .select("nome, visibilidade, share_id")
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
