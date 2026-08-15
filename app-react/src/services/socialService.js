import { sb } from "../lib/supabase";
import { ehDuplicata } from "../lib/fila";

// ---------- Camada de serviço: Social ----------
// Amizades, grupos e leitura da estante de um amigo.

// Dada uma linha de amizade, devolve o "outro lado" (quem não sou eu).
export const outroLado = (amizade, meuId) => (amizade.de === meuId ? amizade.para : amizade.de);

export async function listarAmizades() {
  const { data, error } = await sb.from("amizades").select("*");
  if (error) throw error;
  return data || [];
}

// Nomes/@nicks/fotos das pessoas envolvidas, para exibir nos cards.
export async function nomesDe(ids) {
  if (!ids.length) return {};
  const { data } = await sb
    .from("perfis")
    .select("user_id,display_name,username,avatar_url,bio")
    .in("user_id", ids);
  const mapa = {};
  (data || []).forEach((p) => {
    mapa[p.user_id] = {
      nome: p.display_name || "Leitor",
      nick: p.username || "",
      avatarUrl: p.avatar_url || "",
      bio: p.bio || "",
    };
  });
  return mapa;
}

// Convida alguém pelo @nick.
//
// ---------- por que o `de` vai explícito ----------
// Ele NÃO tem default no banco. Toda outra tabela do app tem
// `default auth.uid()` na coluna do dono (`obras.user_id`,
// `mensagens.de`, `seguidores.seguidor`, `atividades.user_id`…), e a
// `amizades.de` é a única que ficou de fora — é `not null` e mais nada.
//
// Omiti-lo mandava a coluna nula, e a política de insert
// (`with check (auth.uid() = de)`) comparava com nulo: nem verdadeiro
// nem falso, então RECUSA. O convite morria com "new row violates
// row-level security policy for table amizades", que aponta para a
// política — o lugar errado. A política está certa; faltava o valor.
export async function convidarPorNick(nick, meuId) {
  const { data, error } = await sb.rpc("buscar_por_nick", { nick });
  if (error) throw error;
  const achado = Array.isArray(data) ? data[0] : data;
  if (!achado) throw new Error(`Ninguém encontrado com o @${nick}.`);
  if (!meuId) throw new Error("Faça login de novo para convidar alguém.");
  if (achado.user_id === meuId) throw new Error("Esse @ é o seu.");
  const { error: e2 } = await sb.from("amizades").insert({ de: meuId, para: achado.user_id });
  if (e2)
    throw new Error(
      /duplicate|unique/i.test(e2.message) ? "Vocês já têm um convite ou amizade." : e2.message
    );
  return achado;
}

export async function aceitarAmizade(id) {
  const { error } = await sb.from("amizades").update({ status: "aceita" }).eq("id", id);
  if (error) throw error;
}

export async function removerAmizade(id) {
  const { error } = await sb.from("amizades").delete().eq("id", id);
  if (error) throw error;
}

// ---------- grupos ----------

export async function listarGrupos(meuId) {
  const { data: gm } = await sb.from("grupo_membros").select("grupo_id").eq("user_id", meuId);
  const ids = (gm || []).map((g) => g.grupo_id);
  if (!ids.length) return { grupos: [], membros: {} };

  // as duas consultas seguintes não dependem uma da outra: vão juntas
  const [{ data: grupos }, { data: todos }] = await Promise.all([
    sb.from("grupos").select("*").in("id", ids).order("created_at", { ascending: false }),
    sb.from("grupo_membros").select("grupo_id,user_id").in("grupo_id", ids),
  ]);

  const membros = {};
  (todos || []).forEach((m) => {
    (membros[m.grupo_id] = membros[m.grupo_id] || []).push(m.user_id);
  });
  return { grupos: grupos || [], membros };
}

export async function criarGrupo(nome, emoji, meuId, convidados = []) {
  const { data: g, error } = await sb
    .from("grupos")
    .insert({ nome, emoji, dono: meuId })
    .select()
    .single();
  if (error) throw error;
  const linhas = [{ grupo_id: g.id, user_id: meuId, papel: "dono" }].concat(
    convidados.map((uid) => ({ grupo_id: g.id, user_id: uid, papel: "membro" }))
  );
  // ---------- o erro daqui NÃO pode ser engolido ----------
  // O `grupo-so-com-amigos.sql` fechou a política de INSERT: só entra
  // quem é amigo ACEITO do dono (ou o próprio dono). Um convidado que
  // deixou de ser amigo entre carregar a lista e tocar em "criar" faz a
  // RLS recusar — e como é UM insert só, ele cai INTEIRO, o dono
  // incluso.
  //
  // Sem conferir, o que sobrava era um grupo sem nenhum membro: como
  // `listarGrupos` parte de `grupo_membros`, ele nem aparece na tela do
  // dono — fica órfão no banco, e a pessoa vê "Grupo criado!" sem grupo
  // nenhum. Apagar o grupo recém-criado devolve a tela ao que era, e o
  // `throw` deixa o NovoGrupo dizer que não deu.
  const { error: erroMembros } = await sb.from("grupo_membros").insert(linhas);
  if (erroMembros) {
    await sb.from("grupos").delete().eq("id", g.id);
    throw erroMembros;
  }
  return g;
}

// Dono apaga o grupo; membro apenas sai.
export async function sairDoGrupo(grupoId, meuId, souDono) {
  if (souDono) {
    const { error } = await sb.from("grupos").delete().eq("id", grupoId);
    if (error) throw error;
  } else {
    const { error } = await sb
      .from("grupo_membros")
      .delete()
      .eq("grupo_id", grupoId)
      .eq("user_id", meuId);
    if (error) throw error;
  }
}

// ---------- estante do amigo (somente leitura) ----------

// As colunas que as telas de amigo realmente mostram. Era select("*"),
// que trazia junto o campo `notes` — a anotação PRIVADA de cada obra. A
// tela não desenha isso, mas o dado chegava ao navegador do amigo, a um
// F12 de distância. O que a interface não mostra também não deve descer.
const COLUNAS_VISIVEIS =
  "id,user_id,name,chapter,last_chapter,status,tipo,cover_url,favorite,rating,tags,updated_at";

// `midia_id` é o vínculo com o catálogo canônico, e é o que vai deixar
// a trilha comparar obras por IDENTIDADE em vez de adivinhar pelo nome.
//
// Só que a coluna existe depois de o `supabase/midias.sql` ser rodado no
// painel — e pedir coluna que não existe faz o PostgREST recusar a
// consulta INTEIRA (código 42703). A estante do amigo e a trilha
// ficariam vazias até alguém rodar o SQL.
//
// Então: pede; se o banco disser que não conhece a coluna, anota e passa
// a pedir sem ela. Uma tentativa perdida por sessão, e nada quebra —
// nem antes de rodar o SQL, nem depois.
let temCatalogo = true;

const colunaAusente = (erro) =>
  !!erro && (erro.code === "42703" || /midia_id/.test(erro.message || ""));

const comCatalogo = (colunas) => (temCatalogo ? `${colunas},midia_id` : colunas);

// Roda a consulta e, se ela só falhou por causa da coluna nova, tenta
// de novo sem ela.
async function tolerandoSemCatalogo(consultar) {
  let r = await consultar(comCatalogo);
  if (r.error && temCatalogo && colunaAusente(r.error)) {
    temCatalogo = false;
    r = await consultar(comCatalogo);
  }
  return r;
}

export async function obrasDoAmigo(uid) {
  const { data, error } = await tolerandoSemCatalogo((com) =>
    sb
      .from("obras")
      .select(com(COLUNAS_VISIVEIS))
      .eq("user_id", uid)
      .order("updated_at", { ascending: false })
  );
  if (error) throw error;
  return data || [];
}

// Obras de vários amigos de uma vez (usado pela Trilha).
export async function obrasDeVarios(ids) {
  if (!ids.length) return [];
  // `status` entrou aqui para esta busca servir também à "última obra
  // que o amigo mexeu", que antes era uma segunda consulta à mesma tabela
  const { data } = await tolerandoSemCatalogo((com) =>
    sb
      .from("obras")
      .select(com("user_id,name,chapter,last_chapter,status,updated_at"))
      .in("user_id", ids)
  );
  return data || [];
}

// ---------- curtidas ----------

export async function curtidasDe(obraIds, meuId) {
  if (!obraIds.length) return {};
  const { data } = await sb.from("curtidas").select("obra_id,user_id").in("obra_id", obraIds);
  const mapa = {};
  (data || []).forEach((c) => {
    mapa[c.obra_id] = mapa[c.obra_id] || { n: 0, eu: false };
    mapa[c.obra_id].n++;
    if (c.user_id === meuId) mapa[c.obra_id].eu = true;
  });
  return mapa;
}

export async function alternarCurtida(obraId, jaCurtiu, meuId) {
  if (jaCurtiu) {
    await sb.from("curtidas").delete().eq("obra_id", obraId).eq("user_id", meuId);
  } else {
    const { error } = await sb.from("curtidas").insert({ obra_id: obraId });
    if (error) throw error;
  }
}
// ---------- por que NÃO há mais um `atividadeDeAmigos` ----------
// Existia, e já não era chamado por ninguém: o "está lendo X" da lista
// de conversas passou a sair de `obrasDeVarios` + `ultimaDeCada`, e
// esta função ficou para trás com um defeito dentro — o `limit(80)`
// dela era para TODOS os amigos somados, então um amigo que editasse 80
// obras esconderia todos os outros.
//
// Saiu junto com o cartão "Últimas atualizações", que o feed
// substituiu. Deixá-la seria guardar um bug para quem um dia precisasse
// de "a última obra de cada amigo" e a encontrasse pelo nome.

// Quantas visualizações a sua estante recebeu.
export async function totalVisitas() {
  const { data } = await sb.from("visitas").select("total").maybeSingle();
  return data ? data.total : 0;
}

// Registra que você visitou a estante de alguém (não bloqueia a tela).
export function registrarVisita(donoId) {
  sb.rpc("registrar_visita", { dono_id: donoId }).then(
    () => {},
    () => {}
  );
}

export function registrarVisitaShare(shareId) {
  sb.rpc("registrar_visita_share", { share: shareId }).then(
    () => {},
    () => {}
  );
}

// Estantes de vários amigos de uma vez (usado pelo ranking).
export async function estantesDe(ids) {
  if (!ids.length) return {};
  const { data } = await sb
    .from("obras")
    .select("user_id,chapter,status,updated_at")
    .in("user_id", ids);
  const porPessoa = {};
  (data || []).forEach((o) => {
    (porPessoa[o.user_id] = porPessoa[o.user_id] || []).push(o);
  });
  return porPessoa;
}

// ---------- seguir ----------
// Só existe depois do supabase/seguidores.sql. Antes disso tudo aqui
// falha, e quem chama trata — não seguir alguém não pode derrubar a
// tela do perfil.

// Quem eu sigo. Devolve um Set porque é sempre usado como "está aí?".
export async function quemEuSigo(meuId) {
  const { data, error } = await sb.from("seguidores").select("seguido").eq("seguidor", meuId);
  if (error) throw error;
  return new Set((data || []).map((r) => r.seguido));
}

// ---------- Quem deixou o perfil público ----------
// A visibilidade `publico` abre o feed para QUALQUER pessoa logada, sem
// exigir seguir (ver supabase/feed-publico.sql). Por isso o feed de
// todo mundo passa a incluir esta lista, e não só amigos + quem eu
// sigo — a RLS já garante isto do lado do banco; esta busca é só para
// o `carregarFeed` saber de QUEM pedir.
export async function listarIdsPublicos() {
  const { data, error } = await sb.from("perfis").select("user_id").eq("visibilidade", "publico");
  if (error) throw error;
  return (data || []).map((r) => r.user_id);
}

export async function seguir(quem) {
  const { error } = await sb.from("seguidores").insert({ seguido: quem });
  // 23505 é "já seguia" — sucesso disfarçado de erro, igual ao que a
  // lib/fila.js já trata. Dois toques rápidos não devem virar aviso.
  if (error && !ehDuplicata(error)) throw error;
}

export async function deixarDeSeguir(quem) {
  const { error } = await sb.from("seguidores").delete().eq("seguido", quem);
  if (error) throw error;
}

// Quantos seguem uma pessoa. `head: true` pede só a contagem, sem
// trazer as linhas — a lista de seguidores de alguém não é sua para ver
// (ver a RLS em seguidores.sql), e o número é o que a tela mostra.
export async function contarSeguidores(quem) {
  const { count, error } = await sb
    .from("seguidores")
    .select("seguido", { count: "exact", head: true })
    .eq("seguido", quem);
  if (error) throw error;
  return count || 0;
}
