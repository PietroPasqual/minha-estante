import { useSyncExternalStore } from "react";
import { useStore } from "../store/useStore";
import { semCapa } from "../lib/capas";
import { escrever, ler } from "../lib/armazenamento";
import { CHAVE_AVISO_CAPAS, estadoDoAvisoDeCapas } from "../lib/avisoDeCapas";

// ---------- "calar" é do aparelho, e o hook assina isso ----------
// O ✕ grava em `estante:aviso-capas-off` (neste aparelho, como sempre).
// Quem lê a marca precisa ser avisado quando ela muda, senão a dica da
// `Tipbar` não voltaria no instante em que o aviso é calado: daí o
// `useSyncExternalStore`. A leitura passa por `armazenamento`, que
// espelha em memória — com o navegador negando o `localStorage`, o ✕
// continua calando o aviso na sessão.
const ouvintes = new Set();
const assinar = (aviso) => {
  ouvintes.add(aviso);
  return () => ouvintes.delete(aviso);
};
const calado = () => ler(CHAVE_AVISO_CAPAS) === "1";

export function calarAvisoDeCapas() {
  escrever(CHAVE_AVISO_CAPAS, "1");
  ouvintes.forEach((aviso) => aviso());
}

// O mesmo hook alimenta o `AvisoCapas` (que desenha) e a `HomePage` (que
// decide se a dica espera).
export function useAvisoDeCapas() {
  const obras = useStore((s) => s.obras);
  const capasQuebradas = useStore((s) => s.capasQuebradas);
  const preenchendo = useStore((s) => s.preenchendoCapas);
  const oculto = useSyncExternalStore(assinar, calado);
  // Sem `useMemo`: é um filtro sobre a estante, que só roda quando a
  // própria estante ou as capas quebradas mudam — e cada byte da entrada
  // conta (ver orcamento.json).
  const faltando = semCapa(obras, capasQuebradas).length;

  return {
    estado: estadoDoAvisoDeCapas({ calado: oculto, preenchendo, faltando }),
    faltando,
    preenchendo,
  };
}
