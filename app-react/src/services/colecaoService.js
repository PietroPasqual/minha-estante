import { sb } from "../lib/supabase";

// ---------- Camada de serviço: listas públicas ----------
// Só existe depois do supabase/listas-publicas.sql. Antes disso tudo
// aqui falha, e quem chama trata — não conseguir publicar uma lista não
// pode derrubar a estante.

// As coleções que TÊM linha. A maioria não tem: a linha só nasce quando
// se publica pela primeira vez, e coleção sem linha é privada (a regra
// está em lib/colecoes.js, e o padrão dela é fechado).
export async function listarColecoes(userId) {
  const { data, error } = await sb
    .from("colecoes")
    .select("nome, visibilidade, share_id")
    .eq("user_id", userId);
  if (error) throw error;
  return data || [];
}

// ---------- Publicar ----------
// `upsert` porque os dois casos são o mesmo gesto para quem usa:
// publicar pela primeira vez (não há linha) e republicar (há linha
// privada). O `share_id` NÃO vai no payload de propósito — assim a
// republicação devolve o link antigo a funcionar, em vez de emitir um
// token novo e furar o endereço que a pessoa já mandou para alguém.
export async function publicarColecao(userId, nome) {
  const { data, error } = await sb
    .from("colecoes")
    .upsert({ user_id: userId, nome, visibilidade: "link" }, { onConflict: "user_id,nome" })
    .select("nome, visibilidade, share_id")
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Sem linha, não faz nada e não é erro: já estava privada. Por isso é
// `update` e não `upsert` — criar uma linha para registrar "isto está
// privado" seria guardar o padrão como se fosse escolha.
export async function despublicarColecao(userId, nome) {
  const { data, error } = await sb
    .from("colecoes")
    .update({ visibilidade: "privada" })
    .eq("user_id", userId)
    .eq("nome", nome)
    .select("nome, visibilidade, share_id")
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Apagar a linha é diferente de despublicar: mata o token. É o que serve
// para a coleção órfã (a pasta foi renomeada e a linha ficou para trás)
// e para quem quer que o link velho nunca mais funcione, nem se
// republicar depois.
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
export async function apagarEventosDaLista(userId, nome) {
  const { error } = await sb
    .from("atividades")
    .delete()
    .eq("user_id", userId)
    .eq("tipo", "listou")
    .eq("colecao", nome);
  if (error) throw error;
}

// ---------- A lista aberta por link ----------
// Sem login, como a estante pública. Quem protege é a função no banco:
// ela só responde para coleção com `visibilidade = 'link'`.
export async function listaPublica(shareId) {
  const { data, error } = await sb.rpc("colecao_publica", { share: shareId });
  if (error) throw error;
  return data || [];
}
