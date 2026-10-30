import { useEffect, useRef } from "react";
import { useStore } from "../store/useStore";
import { ler } from "../lib/armazenamento";

// ---------- no primeiro login depois da demonstração, oferecer ----------
// Este gancho mora no App, que é do pacote de entrada: aqui fica só a
// pergunta barata ("há algo guardado?"). A oferta e a importação vêm
// sob demanda (lib/ofertaDaDemonstracao.js), e quem nunca passou pela
// demonstração não baixa nada disso.
//
// A chave é a de lib/demonstracaoGuardada.js, repetida para este arquivo
// não puxar aquele para a entrada; o teste confere que as duas batem.
export const CHAVE = "estante:demo-obras";

export function useObrasDaDemonstracao() {
  const user = useStore((s) => s.user);
  const carregando = useStore((s) => s.carregando);
  const perguntou = useRef(false);

  useEffect(() => {
    if (!user || carregando || perguntou.current || !ler(CHAVE)) return;
    perguntou.current = true;
    import("../lib/ofertaDaDemonstracao").then((m) => m.oferecerObrasDaDemonstracao(useStore));
  }, [user, carregando]);
}
