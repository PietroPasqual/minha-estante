import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

import { registrar } from "@/seguranca/logger";

// ---------- o que o sistema pede, e o app respeita (Passo 14g, ADR 0054) ----------

// "Reduzir movimento", nos ajustes de acessibilidade do aparelho. Começa
// desligado (o padrão do sistema) e acompanha a mudança com o app aberto.
export function useMovimentoReduzido(): boolean {
  const [reduzido, setReduzido] = useState(false);
  useEffect(() => {
    let vivo = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((valor) => {
        if (vivo) setReduzido(valor);
      })
      .catch((erro: unknown) => registrar.aviso("não deu para ler o 'reduzir movimento'", erro));
    const assinatura = AccessibilityInfo.addEventListener("reduceMotionChanged", (valor) =>
      setReduzido(valor)
    );
    return () => {
      vivo = false;
      assinatura.remove();
    };
  }, []);
  return reduzido;
}

// A folha que sobe de baixo é movimento; com ele reduzido, ela só aparece.
export const entradaDaFolha = (reduzido: boolean) => (reduzido ? "fade" : "slide");

// Um símbolo preso numa caixa de tamanho fixo (o ✓ da caixa de marcar, o
// −1 e o +1) cresce com o texto do sistema até vazar da caixa. Ele para em
// 1,5×: o sentido dele também chega pelo rótulo e pelo estado, e o texto de
// verdade continua crescendo sem teto.
export const ESCALA_MAXIMA_DO_SIMBOLO = 1.5;
