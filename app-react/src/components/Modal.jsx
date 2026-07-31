import { useEffect, useState } from "react";
import { motion, useDragControls } from "motion/react";
import { ehCelular } from "../lib/media";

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

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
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
        className={`modal ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={rotulo}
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
        onDragEnd={(_e, info) => { if (info.offset.y > 110) onClose(); }}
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
