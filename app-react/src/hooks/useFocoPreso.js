import { useEffect, useState } from "react";

const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// ---------- prender o foco, devolver o foco ----------
// Isto era o miolo do `Modal.jsx`, e saiu de lá quando a `Camada` passou
// a precisar do mesmo comportamento. Não é generalização por gosto: as
// duas peças fazem a MESMA promessa (`aria-modal` / `role="dialog"`), e
// duas cópias dessa promessa divergem na primeira correção — foi o que
// aconteceu com o teclado dos menus antes do `useTeclasDeMenu`.
//
// Os comentários abaixo vieram junto com o código, porque cada um deles
// registra uma medição que continua valendo:
//
// - `aria-modal` só AVISA o leitor de tela; não segura o Tab. Medido, o
//   Tab passeava pela estante atrás do modal em 30 de 40 paradas, com o
//   overlay por cima;
// - a captura de quem abriu é no PRIMEIRO DESENHO e não num efeito: o
//   `autoFocus` dos campos é aplicado dentro do commit do React, antes
//   de qualquer `useEffect`. Capturando no efeito, o "anterior" já era o
//   próprio campo de dentro — e devolver o foco a um elemento que acabou
//   de sair do DOM deixa o foco no `body`;
// - a devolução é adiada um quadro e só acontece se o foco tiver ficado
//   órfão no `body`. Em desenvolvimento o StrictMode monta, desmonta e
//   monta de novo, e devolver na hora roubava o foco de dentro da peça
//   recém-aberta;
// - o filtro por `offsetParent` descarta o que está escondido, mas SÓ
//   quando dá para saber: em ambiente sem layout (os testes) todo
//   `offsetParent` é `null`, e filtrar por ele esvaziava a lista e
//   derrubava a armadilha inteira.
//
// @param {{ current: HTMLElement|null }} caixa
// @param {() => void} aoFechar  chamado no Escape
export function useFocoPreso(caixa, aoFechar) {
  const [aberturaVeioDe] = useState(() =>
    typeof document !== "undefined" ? document.activeElement : null
  );

  // ---------- e o foco ENTRA quando a peça abre ----------
  // Sem isto, abrir a ficha pelo teclado deixava o foco no botão que a
  // abriu — ATRÁS de um `aria-modal="true"`. Medido no app construído,
  // nas três larguras: o `activeElement` continuava sendo
  // `.em-alta-abrir` com o diálogo aberto, e só o primeiro Tab entrava.
  // Para quem usa leitor de tela, abrir e não sair do lugar é o mesmo
  // que não ter acontecido nada.
  //
  // O alvo é a CAIXA, e não o primeiro botão de dentro, de propósito: a
  // ficha abre com Enter, e pousar num "＋ Quero começar" faria o
  // segundo Enter adicionar a obra sem querer. A caixa tem
  // `tabIndex={-1}` justamente para poder receber o foco, e o leitor de
  // tela anuncia o rótulo do diálogo ao chegar nela.
  //
  // Quem já tem foco dentro fica onde está: o `autoFocus` do campo (a
  // busca da estante, o nome no formulário) é aplicado no commit do
  // React, ANTES deste efeito — então `contains` já é verdadeiro aqui, e
  // roubar esse foco seria desfazer uma escolha da própria peça.
  useEffect(() => {
    const box = caixa.current;
    if (!box || !box.focus || box.contains(document.activeElement)) return;
    box.focus();
  }, [caixa]);

  useEffect(
    () => () => {
      const alvo = aberturaVeioDe;
      setTimeout(() => {
        const solto = !document.activeElement || document.activeElement === document.body;
        if (solto && alvo && alvo.isConnected && alvo.focus) alvo.focus();
      }, 0);
    },
    [aberturaVeioDe]
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        // Com a lista de um `<select>` aberta, o Escape é dela: o
        // navegador a fecha sozinho. Fechar a janela no mesmo toque
        // levava junto o formulário inteiro (medido no Chromium 141).
        if (listaAberta(e.target)) return;
        aoFechar();
        return;
      }
      if (e.key !== "Tab" || !caixa.current) return;

      const candidatos = [...caixa.current.querySelectorAll(FOCAVEIS)].filter(
        (el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true"
      );
      const visiveis = candidatos.filter((el) => el.offsetParent !== null);
      const focaveis = visiveis.length ? visiveis : candidatos;

      if (!focaveis.length) {
        e.preventDefault();
        caixa.current.focus();
        return;
      }

      const primeiro = focaveis[0];
      const ultimo = focaveis[focaveis.length - 1];
      const atual = document.activeElement;

      // O título ou a própria caixa podem receber foco programático
      // com tabindex=-1. Eles não pertencem à sequência do Tab: ao voltar
      // deles, leve ao último controle em vez de sair do diálogo.
      if (!caixa.current.contains(atual) || !focaveis.includes(atual)) {
        e.preventDefault();
        (e.shiftKey ? ultimo : primeiro).focus();
      } else if (e.shiftKey && atual === primeiro) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && atual === ultimo) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [caixa, aoFechar]);
}

// `:open` só existe onde há `appearance: base-select`; em navegador sem
// ele, `matches` lança — e a lista nativa nem recebe o Escape da página.
function listaAberta(alvo) {
  const select = typeof alvo?.closest === "function" ? alvo.closest("select") : null;
  if (!select) return false;
  try {
    return select.matches(":open");
  } catch {
    return false;
  }
}
