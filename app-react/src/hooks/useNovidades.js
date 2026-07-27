import { useEffect } from "react";
import { useStore } from "../store/useStore";

// ---------- Conferida automática de capítulos ----------
// Ao abrir o app, confere uma vez por dia se saíram capítulos novos.
export function useNovidades() {
  const { user, obras, conferirSeNecessario } = useStore();

  useEffect(() => {
    if (!user || !obras.length) return;
    conferirSeNecessario();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, obras.length]);
}
