import { useEffect, useRef, useState } from "react";
import textura from "../assets/molduras/vampiro-fumaca.webp";
import { criarFumacaVampiro } from "../lib/fumacaVampiro";

// O SVG continua por baixo até haver um quadro completo. Se a GPU ou a
// imagem não estiver disponível, o SVG da moldura permanece visível.
export default function FumacaVampiroViva({ children }) {
  const ref = useRef(null);
  const [pronta, setPronta] = useState(false);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const imagem = new Image();
    let motor = null;
    let encerrado = false;
    let falhou = false;
    let visivel = typeof IntersectionObserver !== "function";
    let pedido = 0;
    let ultimo = null;
    let segundos = 0;
    let cor = [0, 0, 0];
    let corPendente = true;
    let pixel = null;
    let mostrandoCanvas = false;
    const preferenciaDeMovimento = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let movimentoReduzido = preferenciaDeMovimento?.matches || false;

    function mostrarCanvas(mostrar) {
      if (mostrandoCanvas === mostrar || encerrado) return;
      mostrandoCanvas = mostrar;
      setPronta(mostrar);
    }

    function parar() {
      cancelAnimationFrame(pedido);
      pedido = 0;
      ultimo = null;
    }

    function falhar() {
      falhou = true;
      parar();
      motor?.destruir();
      motor = null;
      mostrarCanvas(false);
    }

    function lerCor() {
      const css = getComputedStyle(canvas).color;
      // O canvas resolve também oklch/color-mix, usados pela paleta do
      // perfil. A consulta só acontece quando a aparência muda.
      if (!pixel) {
        const amostra = document.createElement("canvas");
        amostra.width = amostra.height = 1;
        pixel = amostra.getContext("2d", { willReadFrequently: true });
      }
      if (pixel) {
        pixel.clearRect(0, 0, 1, 1);
        pixel.fillStyle = css;
        pixel.fillRect(0, 0, 1, 1);
        cor = [...pixel.getImageData(0, 0, 1, 1).data].slice(0, 3).map((c) => c / 255);
      } else {
        const rgb = css.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
        if (rgb) cor = rgb.slice(1, 4).map((c) => Number(c) / 255);
      }
      corPendente = false;
    }

    const podeAnimar = () =>
      !encerrado && !falhou && !movimentoReduzido && motor && visivel && !document.hidden;

    function agendar() {
      if (!pedido && podeAnimar()) pedido = requestAnimationFrame(quadro);
    }

    function quadro(ms) {
      pedido = 0;
      if (!podeAnimar()) return;
      if (ultimo !== null && ms - ultimo < 33) {
        agendar();
        return;
      }
      if (ultimo !== null) segundos += Math.min(ms - ultimo, 100) / 1000;
      ultimo = ms;
      try {
        const caixa = canvas.getBoundingClientRect();
        // Só a fumaça é rasterizada: uma amostra por CSS px conserva
        // suas dobras suaves sem quadruplicar o custo em telas retina.
        // Morcegos e ornamentos continuam vetoriais na resolução nativa.
        const dpr = Math.min(window.devicePixelRatio || 1, 1, 512 / Math.max(caixa.width, 1));
        const largura = Math.max(1, Math.round(caixa.width * dpr));
        const altura = Math.max(1, Math.round(caixa.height * dpr));
        if (canvas.width !== largura || canvas.height !== altura) {
          canvas.width = largura;
          canvas.height = altura;
        }
        if (corPendente) lerCor();
        if (!motor.desenhar(segundos, cor)) {
          falhar();
          return;
        }
        mostrarCanvas(true);
      } catch {
        falhar();
        return;
      }
      agendar();
    }

    const observador =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([entrada]) => {
            visivel = entrada.isIntersecting;
            if (visivel) agendar();
            else parar();
          })
        : null;
    observador?.observe(canvas);

    const aparencia = new MutationObserver(() => {
      corPendente = true;
    });
    for (let elemento = canvas; elemento; elemento = elemento.parentElement) {
      aparencia.observe(elemento, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme"],
      });
    }
    const temaDoSistema = window.matchMedia?.("(prefers-color-scheme: dark)");
    const atualizarCor = () => {
      corPendente = true;
    };
    temaDoSistema?.addEventListener?.("change", atualizarCor);

    const mudarMovimento = (evento) => {
      movimentoReduzido = evento.matches;
      if (movimentoReduzido) {
        parar();
        mostrarCanvas(false);
      } else {
        agendar();
      }
    };
    preferenciaDeMovimento?.addEventListener?.("change", mudarMovimento);

    const mudarVisibilidade = () => {
      if (document.hidden) parar();
      else agendar();
    };
    const perderContexto = (evento) => {
      evento.preventDefault();
      falhar();
    };
    document.addEventListener("visibilitychange", mudarVisibilidade);
    canvas.addEventListener("webglcontextlost", perderContexto);
    imagem.onload = () => {
      if (encerrado || falhou) return;
      try {
        motor = criarFumacaVampiro(canvas, imagem);
        if (!motor) falhar();
        else agendar();
      } catch {
        falhar();
      }
    };
    imagem.onerror = falhar;
    imagem.src = textura;

    return () => {
      encerrado = true;
      parar();
      imagem.onload = imagem.onerror = null;
      observador?.disconnect();
      aparencia.disconnect();
      temaDoSistema?.removeEventListener?.("change", atualizarCor);
      preferenciaDeMovimento?.removeEventListener?.("change", mudarMovimento);
      document.removeEventListener("visibilitychange", mudarVisibilidade);
      canvas.removeEventListener("webglcontextlost", perderContexto);
      motor?.destruir();
      motor = null;
    };
  }, []);

  return (
    <g data-fumaca-vampiro-viva="">
      <g data-fumaca-reserva="" opacity={pronta ? 0 : 1}>
        {children}
      </g>
      <foreignObject x="-25" y="-16" width="150" height="124" opacity={pronta ? 1 : 0}>
        <canvas
          ref={ref}
          aria-hidden="true"
          style={{
            width: "100%",
            height: "100%",
            display: "block",
            color: "var(--acento-moldura, var(--acento))",
          }}
        />
      </foreignObject>
    </g>
  );
}
