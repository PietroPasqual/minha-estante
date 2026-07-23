import { useEffect } from "react";
import { useStore } from "../store/useStore";

// ---------- Sincronização automática ----------
// Envia a fila quando o app abre e sempre que a internet volta.
export function useSync() {
  const { sincronizar, mostrarToast } = useStore();

  useEffect(() => {
    sincronizar();                       // pendências de sessões anteriores

    const aoVoltar = () => sincronizar();
    const aoCair = () => mostrarToast("Sem conexão — suas alterações ficam salvas aqui e sobem depois.");

    window.addEventListener("online", aoVoltar);
    window.addEventListener("offline", aoCair);
    return () => {
      window.removeEventListener("online", aoVoltar);
      window.removeEventListener("offline", aoCair);
    };
  }, [sincronizar, mostrarToast]);
}
