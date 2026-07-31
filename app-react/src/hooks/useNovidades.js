import { useEffect } from "react";
import { useStore } from "../store/useStore";

// ---------- Conferida automática de capítulos ----------
// Ao abrir o app, confere uma vez por dia se saíram capítulos novos.
export function useNovidades() {
  // só a QUANTIDADE de obras importa aqui: assinando o array inteiro (ou
  // o estado todo), este hook do App redesenhava a árvore a cada
  // capítulo marcado
  const user = useStore((s) => s.user);
  const quantasObras = useStore((s) => s.obras.length);
  const conferirSeNecessario = useStore((s) => s.conferirSeNecessario);

  useEffect(() => {
    if (!user || !quantasObras) return;
    conferirSeNecessario();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, quantasObras]);
}
