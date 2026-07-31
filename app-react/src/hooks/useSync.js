import { useEffect } from "react";
import { useStore } from "../store/useStore";

// ---------- Sincronização automática ----------
// Envia a fila quando o app abre e sempre que a internet volta.
// Também descarrega gravações que estavam agrupadas quando a página é
// escondida ou fechada — senão clicar no + e sair na mesma hora
// perderia o capítulo.
export function useSync() {
  // seletores: as três são ações (referência fixa), então este hook —
  // que vive no App — deixa de redesenhar a árvore a cada mudança
  const sincronizar = useStore((s) => s.sincronizar);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const gravarCapsPendentes = useStore((s) => s.gravarCapsPendentes);

  useEffect(() => {
    sincronizar();                       // pendências de sessões anteriores

    const aoVoltar = () => sincronizar();
    const aoCair = () => mostrarToast("Sem conexão — suas alterações ficam salvas aqui e sobem depois.");

    // "hidden" cobre trocar de aba, minimizar e fechar no celular —
    // é mais confiável que beforeunload em mobile
    const aoEsconder = () => {
      if (document.visibilityState !== "hidden") return;
      gravarCapsPendentes();
    };

    window.addEventListener("online", aoVoltar);
    window.addEventListener("offline", aoCair);
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", aoEsconder);

    return () => {
      window.removeEventListener("online", aoVoltar);
      window.removeEventListener("offline", aoCair);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", aoEsconder);
    };
  }, [sincronizar, mostrarToast, gravarCapsPendentes]);
}
