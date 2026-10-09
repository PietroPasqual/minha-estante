import { useRef, useState } from "react";
import { motion, useDragControls } from "motion/react";
import { ehCelular } from "../lib/media";
import { useFocoPreso } from "../hooks/useFocoPreso";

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
export default function Modal({
  onClose,
  className = "",
  rotulo,
  children,
  fecharAoClicarFora = true,
}) {
  const [celular] = useState(ehCelular);
  const controles = useDragControls();
  const caixa = useRef(null);

  // ---------- a armadilha de foco mora num hook ----------
  // Ela era escrita aqui, inteira. Saiu para o `useFocoPreso` quando a
  // `Camada` (bottom sheet no celular, popover ancorado no PC) passou a
  // fazer a mesma promessa: prender o Tab, sair no Escape e devolver o
  // foco a quem abriu. As medições que justificam cada detalhe foram
  // junto — estão no cabeçalho do hook, e continuam valendo.
  useFocoPreso(caixa, onClose);

  return (
    <motion.div
      className="overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      // Fecha no ponto em que o gesto COMEÇA. Se alguém começa a
      // selecionar/arrastar dentro do formulário e solta no fundo, o
      // `click` do navegador pode ter o overlay como alvo comum e fechar
      // o modal por engano — levando junto tudo que ainda não foi salvo.
      onPointerDown={(e) => {
        if (
          !fecharAoClicarFora ||
          e.target !== e.currentTarget ||
          e.button !== 0 ||
          e.isPrimary === false
        )
          return;
        // O mousedown que vem depois do pointerdown pode tirar o foco
        // já devolvido ao abridor. Cancele esse comportamento do fundo,
        // sem interferir nos campos e controles de dentro do diálogo.
        e.preventDefault();
        onClose();
      }}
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
