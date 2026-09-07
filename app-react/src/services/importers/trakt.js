import { sb } from "../../lib/supabase";
import { entradasDaResposta } from "../../lib/trakt";

// ---------- Importador: Trakt ----------
// Lê a lista pública de alguém pelo @ e devolve ENTRADAS no formato do
// lib/importar.js. Não grava nada, não decide o que é duplicata e não
// interpreta a resposta — quem lê os campos é o lib/trakt.js, que tem
// teste sem rede.
//
// Sem OAuth: no Trakt, assistidos, watchlist e notas de perfil PÚBLICO
// respondem só com o `trakt-api-key`, que é o mesmo caso da lista
// pública do AniList. Perfil fechado devolve 401, e ele vira uma frase
// em português aqui embaixo.
//
// A requisição não sai daqui: ela passa pela Edge Function
// `buscar-trakt`, porque a chave do projeto não pode ir embutida no
// JavaScript do navegador — o cabeçalho da função explica.
//
// ---------- este arquivo está no ar? não, e é de propósito ----------
// Desde 30/07/2026 o Trakt só dá chave de API a quem assina VIP. Sem
// chave, tudo aqui responderia a mesma frase ("não está configurada"),
// então o chip do Trakt não é oferecido na tela do Importar. O
// `lerFonte` do importService continua roteando "trakt", com teste: o
// que falta é a chave, não o caminho.

// ---------- o @ é conferido dos DOIS lados ----------
// A função também confere, e é lá que a conferência protege alguma coisa
// (o @ entra no caminho da URL do Trakt). Aqui ela serve a outra: dizer
// "confira o @" ANTES de uma ida e volta à rede, que no celular é a
// diferença entre um aviso imediato e três segundos de "Lendo…".
const USUARIO = /^[A-Za-z0-9._-]{1,50}$/;

export function usuarioValido(bruto) {
  const limpo = String(bruto || "")
    .trim()
    .replace(/^@/, "");
  return USUARIO.test(limpo) ? limpo : null;
}

// ---------- Erros que a pessoa entende ----------
// A função devolve uma marca por caso, e não uma frase: a frase mora
// aqui, onde tem teste e onde corrigir a palavra é um deploy do app —
// não da Edge Function.
function erroDaMarca(data) {
  if (data.semChave) {
    return "A importação do Trakt não está configurada neste app (falta a chave do servidor).";
  }
  if (data.naoAchei) return "Esse usuário não existe no Trakt. Confira o @.";
  if (data.privado) {
    return "O perfil desse usuário está privado no Trakt. Só perfis públicos podem ser lidos.";
  }
  if (data.limite) return "O Trakt pediu uma pausa. Tente de novo daqui a pouco.";
  return null;
}

export async function lerLista(usuario) {
  const nome = usuarioValido(usuario);
  if (!nome) throw new Error("Escreva o @ da conta no Trakt.");

  let data;
  let error;
  try {
    ({ data, error } = await sb.functions.invoke("buscar-trakt", { body: { usuario: nome } }));
  } catch (e) {
    // Rede fora, ou a função nem publicada. Diferente das buscas de
    // catálogo, aqui não há "outra fonte" para onde cair: a importação é
    // do Trakt ou não é.
    throw new Error("Não consegui falar com o Trakt agora. Tente de novo daqui a pouco.");
  }

  if (error || !data) {
    throw new Error("Não consegui falar com o Trakt agora. Tente de novo daqui a pouco.");
  }

  const conhecido = erroDaMarca(data);
  if (conhecido) throw new Error(conhecido);
  if (data.erro)
    throw new Error("O Trakt não respondeu como esperado. Tente de novo daqui a pouco.");

  const entradas = entradasDaResposta(data);
  if (!entradas.length) throw new Error("Não há obras nesse perfil do Trakt.");
  return entradas;
}
