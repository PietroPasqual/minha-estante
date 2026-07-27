import { useMemo } from "react";
import { useStore } from "../store/useStore";
import { estaArquivada } from "../lib/arquivo";

// ---------- Obras que contam para o app ----------
// Tudo menos as arquivadas. É um hook (e não uma função do store) porque
// o resultado precisa manter a mesma referência entre renderizações —
// senão os useMemo que dependem dela recalculariam sempre, e a
// memoização dos cards deixaria de funcionar.
export function useObrasAtivas() {
  const obras = useStore((s) => s.obras);
  return useMemo(() => obras.filter((o) => !estaArquivada(o)), [obras]);
}
