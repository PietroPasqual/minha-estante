import { indiceDaEstante } from "./vinculoCatalogo";
import { estaArquivada } from "./arquivo";

// ---------- vocês dois: o que duas estantes têm em comum ----------
// O perfil de um amigo mostrava a estante DELE, isolada. A pergunta de
// quem visita é outra — "o que a gente tem em comum, e a gente gosta das
// mesmas coisas?" —, e as duas metades da resposta já estão na memória:
// a minha estante na loja, a dele na `estante_do_perfil` que o perfil
// acabou de baixar. Nenhuma consulta nova.
//
// "Em comum" usa a MESMA conferência da aba Em alta e da estante do
// amigo (lib/vinculoCatalogo.js): vínculo do catálogo quando há, nome e
// tipo quando não. Uma segunda régua aqui diria "em comum" para uma obra
// que a estante do amigo mostra como "＋ Adicionar".
//
// Arquivadas ficam de fora dos dois lados: arquivar é tirar da estante,
// e quem arquivou não está mais "lendo junto".

/**
 * @param {any[]} minhas
 * @param {any[]} deles
 */
export function afinidadeEntre(minhas, deles) {
  const indice = indiceDaEstante((minhas || []).filter((o) => !estaArquivada(o)));
  const pares = [];
  for (const dele of deles || []) {
    if (estaArquivada(dele)) continue;
    const minha = indice.obraDe(dele);
    if (minha) pares.push({ minha, dele });
  }

  const favoritas = pares.filter((p) => p.minha.favorite && p.dele.favorite);

  // ---------- a sintonia de notas ----------
  // Só conta onde OS DOIS deram nota: nota ausente não é zero. A régua é
  // a distância média numa escala de 0 a 10, virada em porcentagem —
  // 100% é dar sempre a mesma nota, 0% é discordar por 10 pontos em tudo.
  // Com menos de três notas em comum a porcentagem não diz nada, e sai
  // `null` em vez de um "100%" vindo de uma obra só.
  const comNota = pares.filter(
    (p) =>
      Number.isFinite(Number(p.minha.rating)) &&
      p.minha.rating != null &&
      Number.isFinite(Number(p.dele.rating)) &&
      p.dele.rating != null
  );
  const distancia =
    comNota.reduce((s, p) => s + Math.abs(Number(p.minha.rating) - Number(p.dele.rating)), 0) /
    (comNota.length || 1);
  const sintonia = comNota.length >= 3 ? Math.round(100 - distancia * 10) : null;

  // As que os dois amam: nota máxima dos dois lados. É a frase que a
  // pessoa quer dizer ("a gente deu 10 para Berserk"), e por isso vem
  // pronta.
  const amamJuntos = comNota.filter(
    (p) => Number(p.minha.rating) >= 10 && Number(p.dele.rating) >= 10
  );

  return { pares, favoritas, notasEmComum: comNota.length, sintonia, amamJuntos };
}
