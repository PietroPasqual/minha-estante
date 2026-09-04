import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ehCelular } from "../lib/media";
import { useFocoPreso } from "../hooks/useFocoPreso";

// ---------- Camada ----------
// A mesma API, duas formas: folha que sobe de baixo no celular, popover
// ancorado no controle que a abriu no PC.
//
// ---------- por que uma peça só, e não duas ----------
// Porque quem chama não deveria precisar saber em que largura está. Os
// filtros da estante, a busca, o menu de uma obra e o seletor de tags
// são a MESMA pergunta — "escolha aqui, sem sair da tela" — e a resposta
// certa muda com o aparelho, não com a pergunta. Duas peças obrigariam
// cada chamada a decidir, e a decisão divergiria entre elas.
//
// A escolha é feita uma vez, na montagem (`useState(ehCelular)`), e não
// a cada desenho: uma camada que trocasse de forma no meio de um giro de
// tela perderia o foco e a posição do dedo. É a mesma decisão que o
// `Modal` já toma pelo mesmo motivo.
//
// ---------- o que ela promete nos dois casos ----------
// Foco preso, Escape, retorno do foco a quem abriu (tudo no
// `useFocoPreso`, compartilhado com o `Modal`) e fundo que não rola. O
// fundo é o que costuma faltar: sem trancar o `body`, arrastar dentro da
// folha "vaza" para a página atrás quando a lista chega ao fim, e a
// pessoa perde o lugar em que estava.
export default function Camada({ onFechar, rotulo, ancora, className = "", children }) {
  const [celular] = useState(ehCelular);
  const caixa = useRef(null);
  useFocoPreso(caixa, onFechar);

  // ---------- trancar o fundo, e destrancar do jeito certo ----------
  // Guarda o valor ANTERIOR em vez de escrever `""` na saída: a página
  // pública e o chat em tela cheia já mexem no `overflow` do body, e
  // limpar cegamente devolveria a rolagem a uma tela que a tinha
  // desligado de propósito.
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  // ---------- onde o popover do PC nasce ----------
  // Ancorado no controle que o abriu, e não no meio da tela: um popover
  // centralizado é um modal com outro nome, e obriga o olho a viajar da
  // barra até o centro e voltar.
  //
  // ---------- e por que a medida é lida no PRIMEIRO DESENHO ----------
  // A âncora é o botão que abriu a camada, e ele já está na tela quando
  // este componente monta — não há nada para esperar. Ler num
  // `useEffect` custaria um desenho a mais com a camada no canto errado
  // (e é a regra do `set-state-in-effect`, que o projeto trata como
  // erro). A camada não sobrevive a uma rolagem: ela fecha ao tocar
  // fora, então uma medida só basta.
  const [posicao] = useState(() => {
    if (celular || !ancora?.current?.getBoundingClientRect) return null;
    const r = ancora.current.getBoundingClientRect();
    return { top: r.bottom + 8, left: r.left };
  });

  return (
    <motion.div
      className={`camada-fundo ${celular ? "folha" : "popover"}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      onClick={(e) => e.target === e.currentTarget && onFechar()}
    >
      <motion.div
        ref={caixa}
        className={`camada ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={rotulo}
        tabIndex={-1}
        style={celular || !posicao ? undefined : posicao}
        // A folha entra de BAIXO e o popover do ponto em que foi aberto:
        // a origem da animação é o que diz de onde a camada veio, e uma
        // folha que aparece do centro não explica nada.
        initial={celular ? { y: "100%" } : { opacity: 0, y: -6 }}
        animate={celular ? { y: 0 } : { opacity: 1, y: 0 }}
        exit={celular ? { y: "100%" } : { opacity: 0, y: -6 }}
        transition={celular ? { type: "spring", stiffness: 420, damping: 36 } : { duration: 0.14 }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
