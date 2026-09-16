// ---------- "Lendo agora" ----------
// Qual obra a pessoa está lendo NESTE momento. Duas fontes, e a manual
// vence a automática.
//
// ---------- por que existe uma regra automática ----------
// Porque quase ninguém vai escolher à mão, e um "Lendo agora" vazio na
// maioria dos perfis seria um módulo que não diz nada. A escolha manual
// existe para quem se importa — e para quem lê três coisas ao mesmo
// tempo e quer mostrar uma delas.
//
// Esta biblioteca nasceu na Etapa 4, antes do módulo: a sugestão rápida
// do status ("📖 lendo OBRA") precisa da mesma resposta.

import { estaArquivada } from "./arquivo";
import { fmtChap, tipoDe } from "./helpers";

/**
 * A obra escolhida à mão, se ela ainda serve.
 *
 * "Ainda serve" é: existe e não está arquivada. Uma obra apagada some
 * sozinha (o `on delete set null` da FK zera a coluna), mas ARQUIVAR não
 * apaga — e mostrar "Lendo agora: X" de uma obra que a pessoa arquivou
 * seria o app afirmando algo que ela desfez.
 *
 * @param {any[]} obras
 * @param {string|null|undefined} id
 */
function escolhidaAMao(obras, id) {
  if (!id) return null;
  const o = obras.find((x) => x.id === id);
  return o && !estaArquivada(o) ? o : null;
}

/**
 * A obra que o app escolhe sozinho.
 *
 * ---------- a ordem das duas perguntas ----------
 * Primeiro "o que foi lido mais recentemente", pelas `leituras`: é o
 * dado mais próximo de "agora", porque cada linha é um capítulo marcado
 * com hora.
 *
 * Só depois cai no `updated_at` das obras em `lendo`. Ele é mais fraco:
 * muda quando alguém edita a nota, troca a capa ou renomeia — nada disso
 * é ler. Serve como último recurso para quem nunca marcou capítulo.
 *
 * @param {any[]} obras
 * @param {any[]} leituras
 */
function escolhidaSozinha(obras, leituras) {
  const ativas = obras.filter((o) => !estaArquivada(o));
  const porId = new Map(ativas.map((o) => [o.id, o]));

  // As leituras já chegam da mais nova para a mais velha (ver
  // `estanteSlice`), mas ordenar aqui é barato e não depende disso.
  const recentes = [...(leituras || [])].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );
  for (const l of recentes) {
    const o = porId.get(l.obra_id);
    if (o) return o;
  }

  const lendo = ativas.filter((o) => o.status === "lendo");
  if (!lendo.length) return null;
  return [...lendo].sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0))[0];
}

/**
 * A obra de "Lendo agora", ou `null`.
 *
 * @param {any[]} obras
 * @param {any[]} leituras
 * @param {string|null|undefined} escolhida  `perfis.lendo_agora`
 */
export function obraEmLeitura(obras, leituras, escolhida) {
  const lista = Array.isArray(obras) ? obras : [];
  return escolhidaAMao(lista, escolhida) || escolhidaSozinha(lista, leituras);
}

/**
 * Onde a pessoa parou, em uma linha.
 *
 * ---------- a unidade não é escolhida aqui ----------
 * Ela vem do `TIPOS` do helpers.js, que é a única tabela do app que sabe
 * que mangá se conta em capítulo e filme em minuto. Escrever "Cap." solto
 * aqui faria o módulo dizer "Cap. 45" embaixo de um filme.
 *
 * `unidadeLonga` e não `unidade` porque aqui o texto é uma frase, e não o
 * rótulo apertado do card da estante: "Episódio 5 de 12" cabe, e "ep. 5"
 * num bloco desta largura pareceria abreviação sem motivo.
 *
 * ---------- a temporada só entra em quem tem temporada ----------
 * E a pergunta é ao tipo, não ao valor: uma obra que trocou de tipo pode
 * ter ficado com `temporada` preenchida, e "T2 · Página 130" seria o app
 * mostrando lixo de banco.
 *
 * Quem visita não recebe `temporada` (ela não está no recorte da
 * `estante_do_perfil`), então para o visitante a linha sai sem o "T2" —
 * o certo dos dois lados, porque abrir a coluna para o perfil abriria
 * para toda estante alheia, e esta fase não abre dado nenhum.
 *
 * @param {any} obra
 */
export function posicaoEmTexto(obra) {
  const t = tipoDe(obra);
  const temporada = t.temporadas && obra.temporada ? `T${fmtChap(obra.temporada)} · ` : "";
  const total =
    obra.last_chapter !== null && obra.last_chapter !== undefined
      ? ` de ${fmtChap(obra.last_chapter)}`
      : "";
  return `${temporada}${t.unidadeLonga} ${fmtChap(obra.chapter)}${total}`;
}
