import { useSyncExternalStore } from "react";
import { ouvirTempoReal, tempoRealLigado } from "../lib/tempoReal";

// `true` enquanto os canais de tempo real devem ficar abertos: a aba está
// visível, ou foi escondida há menos de 2 min. Ver lib/tempoReal.js.
export function useTempoRealLigado() {
  return useSyncExternalStore(ouvirTempoReal, tempoRealLigado, () => true);
}
