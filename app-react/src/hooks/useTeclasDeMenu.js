import { useEffect } from "react";

// ---------- um menu aberto tem que responder ao teclado ----------
// `role="menu"` é uma promessa: quem usa leitor de tela ouve "menu" e
// espera setas para andar, Home e End para os extremos, Escape para
// sair. Sem isso o papel MENTE — e mentir para o leitor de tela é pior
// do que não ter papel nenhum, porque a pessoa tenta a seta, nada
// acontece, e ela não sabe se o menu quebrou ou se ela errou.
//
// ---------- de onde isto veio ----------
// Não é desenho novo: é o `noTeclado` do RailNav, que já fazia tudo
// isto no menu de conta. O `MenuAcoes` (três telas do social) e o menu
// "⋯ Mais" da Toolbar nasceram sem nada — este arquivo é aquele
// comportamento tirado de dentro do RailNav para poder ser usado nos
// três, em vez de copiado duas vezes.
//
// O RAIL AINDA NÃO USA ESTE HOOK, e isso é deliberado: os testes dele
// cobrem o clique nos itens, não as setas. Trocar o miolo de um menu
// que funciona por um caminho sem teste é o tipo de refatoração que
// quebra em silêncio. A migração dele vem quando houver teste de tecla
// cobrindo o comportamento atual.
//
// `Tab` entra no laço junto com as setas de propósito: um menu aberto
// prende o foco, senão o Tab leva para o que está ATRÁS dele — que no
// celular é a página inteira por baixo da lista.

/**
 * @param {{ current: HTMLElement|null }} caixa  o elemento com role="menu"
 * @param {boolean} aberto
 * @param {() => void} fechar
 */
export function useTeclasDeMenu(caixa, aberto, fechar) {
  useEffect(() => {
    if (!aberto) return;

    const itens = () =>
      caixa.current
        ? [...caixa.current.querySelectorAll('[role="menuitem"]:not([disabled])')]
        : [];

    const noTeclado = (evento) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fechar();
        return;
      }

      const lista = itens();
      if (!lista.length) return;
      const atual = lista.indexOf(document.activeElement);

      if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
        evento.preventDefault();
        const paraBaixo = evento.key === "ArrowDown";
        // ---------- o foco ainda no botão é um caso à parte ----------
        // Aí `atual` é -1, e a conta circular daria o SEGUNDO item na
        // seta para cima (-1 - 1 + n) % n. Um menu nativo entra pelo
        // ÚLTIMO — é para isso que se aperta a seta para cima ao abrir.
        //
        // Esta é a única diferença em relação ao `noTeclado` do RailNav,
        // de onde o resto veio: lá a conta circular é usada em todos os
        // casos, e o menu de conta tem o mesmo desvio. Corrigir lá é
        // parte da migração dele, que precisa primeiro de teste de tecla
        // cobrindo o comportamento de hoje.
        if (atual === -1) {
          (paraBaixo ? lista[0] : lista[lista.length - 1]).focus();
        } else {
          lista[(atual + (paraBaixo ? 1 : -1) + lista.length) % lista.length].focus();
        }
      } else if (evento.key === "Home") {
        evento.preventDefault();
        lista[0].focus();
      } else if (evento.key === "End") {
        evento.preventDefault();
        lista[lista.length - 1].focus();
      } else if (evento.key === "Tab") {
        evento.preventDefault();
        const passo = evento.shiftKey ? -1 : 1;
        lista[(atual + passo + lista.length) % lista.length].focus();
      }
    };

    document.addEventListener("keydown", noTeclado);
    return () => document.removeEventListener("keydown", noTeclado);
  }, [caixa, aberto, fechar]);
}
