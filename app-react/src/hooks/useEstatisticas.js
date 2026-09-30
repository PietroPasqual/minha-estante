import { useEffect, useState } from "react";
import * as social from "../services/socialService";

// ---------- As estatísticas públicas de uma pessoa, uma vez só ----------
// A `estatisticas_publicas` responde três coisas de uma vez: a maior
// maratona e, desde a Etapa 7, os quatro totais do nível. Três lugares
// do perfil precisam dela — o número no Hero, a barra do nível e a
// vitrine da maratona —, e antes deste hook cada um faria a própria
// chamada: três idas ao banco para abrir UMA tela.
//
// ---------- por que o cache é de PROMESSA, e não de resultado ----------
// Porque os três montam no mesmo desenho. Um cache de resultado só
// ajudaria a partir da segunda vez, e as três primeiras chamadas sairiam
// juntas assim mesmo. Guardando a promessa, quem chega depois pega a que
// já está no ar.
//
// ---------- e por que ele não expira ----------
// Porque o número não muda enquanto a tela está aberta: marcar um
// capítulo agora não entra na `estatisticas_publicas` deste desenho, e
// nem deveria — ela é a foto que os OUTROS veem, e a de quem visita só
// muda quando ele recarrega. `esquecerEstatisticas` existe para o teste
// e para o dia em que alguém precisar forçar.
/** @type {Map<string, Promise<any>>} */
const emVoo = new Map();

/** @param {string} uid */
function buscar(uid) {
  const jaTem = emVoo.get(uid);
  if (jaTem) return jaTem;
  // Falhar em silêncio, e no lugar mais fundo: não conseguir o número
  // não pode derrubar o perfil, que é o que a pessoa veio ver. Quem
  // chama recebe `null` e some da tela.
  const p = social.estatisticasDe(uid).catch(() => null);
  emVoo.set(uid, p);
  return p;
}

/** Só para os testes, e para quem precisar forçar uma releitura. */
export const esquecerEstatisticas = () => emVoo.clear();

/**
 * @typedef {{ de: string, numeros: any }} Resposta
 */

/**
 * ---------- a resposta carrega DE QUEM ela é ----------
 * Mesmo desenho do `MaratonaCard`, e pelo mesmo motivo: trocar de perfil
 * sem zerar o estado deixaria o número de Ana piscar no perfil de Bruno
 * até a resposta nova chegar. Zerar num `setState` dentro do efeito
 * resolveria e custaria um desenho a mais em toda troca — o carimbo não
 * custa nenhum, e o lint reclama do outro jeito.
 *
 * @param {string|null|undefined} uid
 * @param {boolean} [ligado]  `false` pula a busca (módulo escondido)
 * @returns {{ numeros: any, respondeu: boolean }}
 */
export function useEstatisticas(uid, ligado = true) {
  const [resposta, setResposta] = useState(/** @type {Resposta|null} */ (null));

  useEffect(() => {
    if (!uid || !ligado) return;
    let vivo = true;
    buscar(uid).then((r) => vivo && setResposta({ de: uid, numeros: r }));
    return () => {
      vivo = false;
    };
  }, [uid, ligado]);

  const respondeu = !!resposta && resposta.de === uid;
  return { numeros: respondeu ? resposta.numeros : null, respondeu };
}
