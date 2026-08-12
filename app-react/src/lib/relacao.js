// ---------- Quem vê o quê ----------
// Este arquivo é o espelho, no navegador, das políticas de RLS que
// estão em supabase/seguidores.sql. Ele não PROTEGE nada — quem protege
// é o banco, e é lá que a regra vale. Ele existe para a tela não
// oferecer o que o servidor vai recusar: um botão "ver estante" que dá
// erro é pior do que um botão que não aparece.
//
// Por isso as funções aqui repetem, em JavaScript, o que aquele arquivo
// diz em SQL. Se as duas discordarem, a do banco vence — e o sintoma
// vai ser uma tela que promete e não entrega.
//
// ---------- os dois níveis ----------
//   SEGUIR    unidirecional, sem aprovação. Dá o feed e o perfil.
//   AMIZADE   mútua, com aceite. Dá tudo acima, mais a estante e o chat.

// Os mesmos três do CHECK em `perfis.visibilidade`.
export const VISIBILIDADES = ["privado", "amigos", "publico"];
// Era "amigos" — o que o app praticava antes de a coluna existir.
// Virou "publico" (ver supabase/visibilidade-publica-padrao.sql, que
// também sobe quem já tinha conta e nunca mexeu nisso): quem quer
// fechar o perfil ainda escolhe "amigos" ou "privado" em
// Configurações, mas a conta nasce aberta, não fechada.
export const VISIBILIDADE_PADRAO = "publico";

// Perfil sem a coluna (quem não rodou o SQL) ou com lixo cai no
// padrão — hoje "publico".
export function visibilidadeDe(perfil) {
  const v = perfil && perfil.visibilidade;
  return VISIBILIDADES.includes(v) ? v : VISIBILIDADE_PADRAO;
}

// ---------- A relação entre duas pessoas ----------
// `amizades` é a lista crua do banco (de/para/status) e `seguindo` é um
// Set de ids. Devolve os três fatos que todas as regras usam.
export function relacaoCom(meuId, outroId, { amizades = [], seguindo } = {}) {
  const entre = (a) =>
    (a.de === meuId && a.para === outroId) || (a.para === meuId && a.de === outroId);

  const amizade = (amizades || []).find(entre);
  const conjunto = seguindo instanceof Set ? seguindo : new Set(seguindo || []);

  return {
    euMesmo: !!meuId && meuId === outroId,
    amigo: !!amizade && amizade.status === "aceita",
    // Convite enviado ou recebido, ainda sem resposta. Vale para a tela
    // não oferecer "convidar" duas vezes.
    pendente: !!amizade && amizade.status !== "aceita",
    euSigo: conjunto.has(outroId),
  };
}

// ---------- Perfil ----------
// Amizade aceita basta, qualquer que seja a visibilidade: a política
// antiga ("envolvidos em amizade veem o perfil") continua no banco, e
// fechar o perfil para os amigos exigiria removê-la — o que quebraria a
// tela de convites, que precisa do nome de quem convidou.
//
// Para quem só segue, a visibilidade manda. É aqui que mora a resposta
// à borda "sigo alguém que depois fecha o perfil": nada é apagado, a
// relação simplesmente para de valer.
export function podeVerPerfil(relacao, visibilidade) {
  if (!relacao) return false;
  if (relacao.euMesmo) return true;
  if (relacao.amigo || relacao.pendente) return true;
  const v = VISIBILIDADES.includes(visibilidade) ? visibilidade : VISIBILIDADE_PADRAO;
  if (v === "publico") return true;
  return v === "amigos" && relacao.euSigo;
}

// ---------- Feed ----------
// Mesma regra do perfil, com uma diferença: o pendente NÃO entra. Ter
// um convite parado não é relação nenhuma ainda, e o feed é o conteúdo,
// não o cartão de visita.
//
// `publico` abre o feed para QUALQUER pessoa logada, sem exigir seguir
// — o mesmo tanto que já abria o perfil. Antes disto o feed pedia
// `euSigo` mesmo com `publico`, e a visibilidade não fazia diferença
// nenhuma para quem só segue; agora ela faz: `amigos` continua exigindo
// seguir, `publico` não exige mais nada.
export function podeVerFeed(relacao, visibilidade) {
  if (!relacao) return false;
  if (relacao.euMesmo || relacao.amigo) return true;
  const v = VISIBILIDADES.includes(visibilidade) ? visibilidade : VISIBILIDADE_PADRAO;
  if (v === "publico") return true;
  return relacao.euSigo && v === "amigos";
}

// ---------- Estante ----------
// SÓ amizade. Seguir não abre a estante, e isto é a linha que separa os
// dois níveis: sem ela, seguir viraria um jeito de contornar a política
// "amigos veem obras" que já está no banco.
//
// A visibilidade nem entra na conta — ela fala do perfil. Quem quer
// mostrar a estante para fora tem o link `?share=`, que é outra porta.
export const podeVerEstante = (relacao) => !!relacao && (relacao.euMesmo || relacao.amigo);

// ---------- O que o botão do perfil de alguém deve dizer ----------
// Uma função só, para a tela não decidir por conta e as três telas que
// mostram gente não divergirem entre si.
export function acaoDeSeguir(relacao) {
  if (!relacao || relacao.euMesmo) return null;
  return relacao.euSigo
    ? { acao: "deixar", rotulo: "Seguindo", titulo: "Deixar de seguir" }
    : { acao: "seguir", rotulo: "Seguir", titulo: "Seguir e ver no seu feed" };
}
