import { useEffect } from "react";
import { useStore } from "../store/useStore";
import { useTelaLarga } from "./useTelaLarga";

// ---------- o atalho que abre a paleta ----------
// Este hook é o ÚNICO portão do recurso: sem ele a paleta não tem como
// abrir. Por isso a decisão de "só no PC" mora aqui, e não espalhada
// entre o componente, a loja e o CSS — quem quiser saber onde a paleta
// existe lê um arquivo.
//
// ---------- por que 1000px ----------
// O mesmo piso do bloco de CSS da paleta, de propósito: os dois têm que
// virar no mesmo ponto, senão existe uma faixa de largura em que o
// atalho abre uma tela sem estilo. E 1000 não é sobre o tamanho da
// janela — é o palpite mais barato para "tem teclado físico". Não existe
// consulta de mídia para isso; `any-pointer: fine` é sobre o mouse.
export const PISO_PALETA = 1000;

// Digitar "/" numa caixa de texto é escrever "/", não abrir menu. Isto
// vale para o campo de busca, o de escrever mensagem e o formulário de
// obra inteiro — sem esta checagem, a paleta roubaria a barra de quem
// estivesse anotando o nome de um capítulo.
const digitando = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
};

export function useAtalhoPaleta() {
  const telaLarga = useTelaLarga(PISO_PALETA);

  useEffect(() => {
    if (!telaLarga) return undefined;

    const onKey = (e) => {
      // ⌘K/Ctrl+K vale até dentro de um campo: é acorde, ninguém o digita
      // sem querer. A barra sozinha, não — ver `digitando`.
      const acorde = (e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K");
      const barra =
        e.key === "/" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !digitando(document.activeElement);
      if (!acorde && !barra) return;

      // ---------- não abre por cima de outro modal ----------
      // Dois modais empilhados brigam: os dois prendem o Tab e os dois
      // escutam o ESC na janela, então uma tecla fecharia os dois de uma
      // vez. A pergunta é olhada no DOM, e não numa lista de bandeiras
      // (`formAberto`, `statsAberto`, `guiaAberto`… são treze), porque a
      // lista envelhece: o décimo quarto modal nasceria fora dela e o
      // defeito só apareceria em quem usa teclado.
      if (document.querySelector(".overlay")) return;

      // O Ctrl+K do navegador vai para a barra de endereço; sem isto, o
      // atalho abriria a paleta e mandaria o foco para fora da página.
      e.preventDefault();
      useStore.getState().abrirPaleta();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [telaLarga]);
}
