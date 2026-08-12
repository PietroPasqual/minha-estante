import { useCallback, useSyncExternalStore } from "react";

// ---------- "esta tela é larga o bastante?" ----------
// Existe para o JSX poder decidir, e não só o CSS. A diferença importa
// quando o pedaço que só faz sentido no PC é um COMPONENTE: escondê-lo
// com `display: none` deixa ele montado no celular, assinando os mesmos
// campos da loja e redesenhando junto, para nunca aparecer.
//
// ---------- por que `useSyncExternalStore`, e não estado + efeito ----------
// A versão com `useState` + `useEffect` tem uma fresta: entre o primeiro
// desenho e o efeito assinar, uma mudança de largura passa sem ninguém
// escutando — e como o ouvinte só recebe mudanças FUTURAS, ela se perde
// para sempre. Reler dentro do efeito fecha a fresta, mas é `setState`
// em efeito, que é o que o `react-hooks/set-state-in-effect` acusa.
//
// Este hook é feito para exatamente este caso: uma fonte de verdade fora
// do React, com um jeito de assinar e um jeito de ler. Sem estado, sem
// efeito, sem fresta.
//
// O try/catch não é paranoia: `matchMedia` não existe em todo ambiente
// (jsdom, por exemplo), e um throw aqui derrubaria a tela inteira em
// troca de um enfeite. Sem ele, cai no estreito — o layout que sempre
// funciona.
export function useTelaLarga(piso = 1000) {
  const consulta = `(min-width: ${piso}px)`;

  const assinar = useCallback(
    (aoMudar) => {
      let mq;
      try {
        mq = window.matchMedia(consulta);
      } catch (e) {
        return () => {};
      }
      mq.addEventListener("change", aoMudar);
      return () => mq.removeEventListener("change", aoMudar);
    },
    [consulta]
  );

  const ler = useCallback(() => {
    try {
      return window.matchMedia(consulta).matches;
    } catch (e) {
      return false;
    }
  }, [consulta]);

  // O terceiro argumento é a leitura de quando não há DOM nenhum.
  return useSyncExternalStore(assinar, ler, () => false);
}
