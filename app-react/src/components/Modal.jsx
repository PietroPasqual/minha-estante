import { useEffect, useRef, useState } from "react";
import { motion, useDragControls } from "motion/react";
import { ehCelular } from "../lib/media";

const FOCAVEIS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// ---------- Modal ----------
// Um componente só para todos os modais: fundo escuro com blur, entrada
// e SAÍDA animadas, ESC, clique fora e o gesto de arrastar para baixo
// no celular. Antes cada modal repetia essa lógica por conta própria.
//
// O arraste usa o próprio Motion (em vez de mexer no transform na mão),
// então o gesto e a animação não brigam pelo mesmo estilo.
//
// O arraste sai SÓ da alça do topo (dragListener={false} + dragControls).
// Antes ele valia para o modal inteiro, e o Motion marcava o elemento com
// touch-action: pan-x — o que desligava a rolagem vertical no celular.
// A tentativa de contornar isso ("só arrasta com o conteúdo no topo,
// olhando o onScroll") não tinha saída: sem poder rolar, o onScroll nunca
// disparava, então o arraste nunca era desligado e modais altos (editar
// obra, configurações, guia) ficavam impossíveis de rolar.
export default function Modal({ onClose, className = "", rotulo, children }) {
  const [celular] = useState(ehCelular);
  const controles = useDragControls();
  const caixa = useRef(null);

  // Devolve o foco a quem abriu o modal. Sem isto, fechar jogava o foco
  // no começo da página: quem navega por teclado voltava para o topo da
  // estante em vez de para o botão que tinha acabado de usar.
  //
  // A captura é no PRIMEIRO DESENHO, não num efeito: o autoFocus dos
  // campos é aplicado por dentro do commit do React, antes de qualquer
  // useEffect. Capturando no efeito, o "anterior" já era o próprio campo
  // do modal — e devolver o foco a um campo que acabou de sair do DOM
  // deixa o foco no body, que foi exatamente o que medi.
  const [aberturaVeioDe] = useState(() =>
    typeof document !== "undefined" ? document.activeElement : null
  );

  useEffect(
    () => () => {
      // Depois do quadro, e só se o foco tiver ficado órfão no <body>.
      // Duas razões: em desenvolvimento o StrictMode monta, desmonta e
      // monta de novo — devolver o foco na hora tirava o foco de dentro do
      // modal recém-aberto; e, num fechamento de verdade, o foco cai no
      // body justamente porque o elemento focado saiu com o modal.
      const alvo = aberturaVeioDe;
      setTimeout(() => {
        const solto = !document.activeElement || document.activeElement === document.body;
        if (solto && alvo && alvo.isConnected && alvo.focus) alvo.focus();
      }, 0);
    },
    [aberturaVeioDe]
  );

  useEffect(() => {
    // Prende o Tab dentro do modal. `aria-modal` só avisa o leitor de
    // tela — não segura o teclado: medido, o Tab passeava pela estante
    // atrás do modal em 30 de 40 paradas, com o overlay por cima.
    const onKey = (e) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !caixa.current) return;

      const candidatos = [...caixa.current.querySelectorAll(FOCAVEIS)].filter(
        (el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true"
      );
      // Descarta o que está escondido — mas só quando dá para saber: em
      // ambiente sem layout (os testes) TODO offsetParent é null, e
      // filtrar por ele esvaziava a lista e derrubava a armadilha.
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

      // fora do modal (aconteceu de escapar), ou dando a volta nas pontas
      if (!caixa.current.contains(atual)) {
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
  }, [onClose]);

  return (
    <motion.div
      className="overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={caixa}
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={rotulo}
        // recebe o foco quando não há nada focável dentro (modal só de
        // leitura), para o Tab não cair fora
        tabIndex={-1}
        initial={celular ? { y: "100%" } : { y: 24, opacity: 0, scale: 0.98 }}
        animate={celular ? { y: 0 } : { y: 0, opacity: 1, scale: 1 }}
        exit={celular ? { y: "100%" } : { y: 16, opacity: 0, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 420, damping: 36 }}
        // arrastar para baixo fecha — só no celular e só pela alça
        drag={celular ? "y" : false}
        dragListener={false}
        dragControls={controles}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_e, info) => {
          if (info.offset.y > 110) onClose();
        }}
      >
        {celular && (
          <div
            className="modal-alca"
            onPointerDown={(e) => controles.start(e)}
            aria-hidden="true"
          />
        )}
        {children}
      </motion.div>
    </motion.div>
  );
}
