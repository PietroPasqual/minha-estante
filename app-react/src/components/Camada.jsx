import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
//
// ---------- e por que ela sai do lugar em que foi escrita ----------
// `position: fixed` NÃO é sempre relativo à janela: qualquer ancestral
// com `transform`, `filter`, `perspective`, `contain: paint` ou
// `will-change: transform` vira o bloco de contenção dele. A camada da
// busca é escrita dentro do `<header class="masthead">` — é a lupa de lá
// que a abre —, e o cabeçalho do celular tem `will-change: transform`
// para a animação de recolher. Resultado medido a 412x900:
//
//   .camada-fundo    esperado 412x900 em (0,0)
//                    medido   412x63  em (0,-32)   <- a caixa do header
//   .camada          topo em -130px, cortada pelo `overflow: hidden`
//
// Na tela isso aparecia como a folha da busca espremida numa tira no
// alto, com a página inteira visível e sem escurecer por baixo. O
// `createPortal` para o `<body>` é o que faz `inset: 0` querer dizer "a
// janela" de novo, e faz isso para QUALQUER lugar de onde a camada seja
// chamada — tirar o `will-change` do cabeçalho não resolveria: quando
// ele está recolhido, o `transform: translateY(-100%)` cria o mesmo
// bloco de contenção sozinho.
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
  //
  // ---------- por que a borda ancorada muda de lado ----------
  // `left: r.left` sozinho joga o popover para fora da janela sempre que
  // o botão está à direita. Medido a 1440x900 com o botão "Filtros": o
  // popover nascia em x=1272 com 360px de largura, ou seja, terminava em
  // 1632 — 192px além da borda. Na tela, "ATRASADOS", "Mangá/Manhwa" e o
  // botão de aplicar ficavam cortados ao meio, e não havia como rolar
  // até eles (o popover é `fixed`).
  //
  // A saída não é adivinhar a largura antes de desenhar: é ancorar pela
  // borda que está do lado de DENTRO. Botão na metade direita da janela
  // → o popover alinha a direita dele; na metade esquerda → alinha a
  // esquerda. É o que qualquer menu de sistema faz, e não precisa saber
  // quanto o conteúdo vai medir.
  //
  // O `maxHeight` fecha o mesmo buraco na vertical: o CSS traz
  // `max-height: 70vh`, que a 900px de janela dá 630 — e um popover que
  // nasce em y=357 com 630 de altura termina em 987, fora da tela pelo
  // mesmo motivo. A medida daqui é a que sobra de verdade abaixo do
  // botão, com um piso para o caso de o botão estar quase no rodapé.
  const [posicao] = useState(() => {
    if (celular || !ancora?.current?.getBoundingClientRect) return null;
    const r = ancora.current.getBoundingClientRect();
    const janela = { w: window.innerWidth, h: window.innerHeight };
    const lado =
      r.left + r.width / 2 > janela.w / 2
        ? { right: Math.max(8, janela.w - r.right) }
        : { left: Math.max(8, r.left) };

    // ---------- o piso de altura tinha um buraco ----------
    // A primeira versão era `Math.max(220, o que sobra abaixo)`. O piso
    // existia para um popover aberto quase no rodapé não nascer com
    // altura zero — e produzia o defeito oposto numa janela baixa.
    // Medido a 844x390 (telefone deitado), no botão de filtros: sobravam
    // 196px abaixo dele, o piso mandava 220, e a camada terminava em
    // y=402 numa janela de 390. Doze pixels fora da tela, e sem como
    // rolar até eles.
    //
    // O piso não some — muda de significado: ele não estica mais a caixa
    // além do espaço, ele ESCOLHE o lado. Se não cabe embaixo, abre para
    // cima (é o que qualquer menu de sistema faz); se não cabe dos dois
    // lados, deixa de ser ancorado e usa a janela inteira menos a
    // margem, que é a única saída honesta numa tela desse tamanho.
    const MIN = 140;
    const abaixo = janela.h - (r.bottom + 8) - 12;
    const acima = r.top - 8 - 12;
    const vertical =
      abaixo >= MIN
        ? { top: r.bottom + 8, maxHeight: abaixo }
        : acima >= MIN
          ? { bottom: janela.h - r.top + 8, maxHeight: acima }
          : { top: 12, maxHeight: Math.max(80, janela.h - 24) };

    return { ...lado, ...vertical };
  });

  const camada = (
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

  // O `body` e não um nó próprio: a camada é a última coisa desenhada e
  // não disputa empilhamento com ninguém — um contêiner dedicado seria
  // mais uma peça para criar, limpar e explicar, sem nada em troca.
  return typeof document === "undefined" ? camada : createPortal(camada, document.body);
}
