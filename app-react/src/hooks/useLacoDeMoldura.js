import { useEffect } from "react";
import { QUADRO_MS } from "../lib/molduraViva";

// O laço de quadros das molduras vivas (Chama e Sombra). O desenho de
// cada uma — e o que é comum aos dois — mora em lib/molduraViva.js; aqui
// fica só o que é React: montar, repetir e desmontar.

/**
 * O laço de quadros de uma moldura viva. `criar(canvas)` prepara o
 * desenho e devolve `quadro({ t, W, H, k })`, chamado ~30 vezes por
 * segundo com o tempo em segundos, o tamanho em pixels e `k` (pixels por
 * unidade do desenho). Devolver `null` desiste (sem contexto 2D, como no
 * jsdom dos testes).
 *
 * O laço pausa sozinho quando o canvas sai da tela (IntersectionObserver)
 * ou a aba fica escondida (o próprio requestAnimationFrame para), e o
 * tamanho em pixels acompanha o do avatar e a densidade da tela.
 */
export function useLacoDeMoldura(ref, criar) {
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const quadro = criar(canvas);
    if (!quadro) return undefined;

    let ultimo = 0;
    let visivel = true;
    let pedido = 0;
    const observador =
      typeof IntersectionObserver === "function"
        ? new IntersectionObserver(([e]) => {
            visivel = e.isIntersecting;
          })
        : null;
    if (observador) observador.observe(canvas);

    function passo(ms) {
      pedido = requestAnimationFrame(passo);
      if (!visivel || ms - ultimo < QUADRO_MS) return;
      ultimo = ms;
      const caixa = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const W = Math.max(1, Math.round(caixa.width * dpr));
      const H = Math.max(1, Math.round(caixa.height * dpr));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      quadro({ t: ms / 1000, ms, W, H, k: W / 150 });
    }
    pedido = requestAnimationFrame(passo);
    return () => {
      cancelAnimationFrame(pedido);
      if (observador) observador.disconnect();
    };
    // `criar` é estável por moldura (definido no módulo do componente)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
