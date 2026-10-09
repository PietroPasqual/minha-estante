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
  // ---------- o id, e não o objeto ----------
  // O Supabase entrega um `user` NOVO a cada evento de auth, inclusive na
  // renovação de token, de hora em hora. Assinar o objeto faria a
  // sincronização disparar a cada renovação; assinar o id não, porque o
  // `useAuth` só chama `setUser` quando o id muda (está escrito lá).
  const userId = useStore((s) => s.user?.id);
  const proximoEnvio = useStore((s) => s.proximoEnvio);
  const revisaoFila = useStore((s) => s.revisaoFila);
  useEffect(() => {
    if (!userId || proximoEnvio == null) return;
    const timer = setTimeout(
      () => sincronizar({ silencioso: true }),
      Math.max(10, proximoEnvio - Date.now())
    );
    return () => clearTimeout(timer);
  }, [userId, proximoEnvio, revisaoFila, sincronizar]);

  // ---------- sincronizar quando a SESSÃO chega ----------
  // Isto era uma linha dentro do efeito de baixo: `sincronizar()` na
  // montagem, com dependências que são todas ações de referência fixa —
  // ou seja, uma vez só, no início.
  //
  // E no início não há sessão. Quem a restaura é o `useAuth`, num efeito
  // que roda DEPOIS; `sincronizar` desiste na primeira linha quando não
  // há `user`. Resultado: pendência de sessão anterior não subia ao
  // abrir o app — ficava esperando um evento `online`, que num aparelho
  // que já está conectado pode não vir nunca.
  //
  // Efeito próprio, e não uma dependência a mais no de baixo: aquele
  // registra quatro listeners, e re-registrá-los a cada login seria
  // trabalho à toa.
  useEffect(() => {
    if (!userId) return;
    sincronizar();
  }, [userId, sincronizar]);

  useEffect(() => {
    const aoVoltar = () => sincronizar();
    const aoCair = () =>
      mostrarToast("Sem conexão — suas alterações ficam salvas aqui e sobem depois.");

    // "hidden" cobre trocar de aba, minimizar e fechar no celular —
    // é mais confiável que beforeunload em mobile
    const aoEsconder = () => {
      if (document.visibilityState !== "hidden") return;
      gravarCapsPendentes({ apenasFila: true });
    };

    const aoSair = () => gravarCapsPendentes({ apenasFila: true });
    window.addEventListener("online", aoVoltar);
    window.addEventListener("offline", aoCair);
    document.addEventListener("visibilitychange", aoEsconder);
    window.addEventListener("pagehide", aoSair);

    return () => {
      window.removeEventListener("online", aoVoltar);
      window.removeEventListener("offline", aoCair);
      document.removeEventListener("visibilitychange", aoEsconder);
      window.removeEventListener("pagehide", aoSair);
    };
  }, [sincronizar, mostrarToast, gravarCapsPendentes]);
}
