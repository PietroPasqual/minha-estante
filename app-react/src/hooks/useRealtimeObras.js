import { useEffect } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import { inserirObra } from "../lib/obras";

// ---------- Sincronização entre dispositivos ----------
// Se você marca um capítulo no celular, o PC atualiza sozinho.
export function useRealtimeObras() {
  // Seletores em vez de `useStore()`: estes hooks moram no App, então
  // assinar o estado inteiro fazia QUALQUER mudança (um toast, marcar um
  // capítulo) redesenhar a árvore toda. `obras` nem era usado aqui — o
  // efeito lê a lista atual com getState() na hora do evento.
  const user = useStore((s) => s.user);
  const setObras = useStore((s) => s.setObras);

  useEffect(() => {
    if (!user) return;

    const canal = sb
      .channel("obras-" + user.id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "obras", filter: `user_id=eq.${user.id}` },
        (payload) => {
          const atuais = useStore.getState().obras;
          if (payload.eventType === "INSERT") {
            // a mesma porta que o `salvarObra` usa: os dois inserem a
            // MESMA obra quando o aviso e a resposta se cruzam, e o
            // guarda por `find` aqui não bastava — ele só via a lista
            // deste instante. Ver lib/obras.js.
            setObras(inserirObra(atuais, payload.new));
          } else if (payload.eventType === "UPDATE") {
            setObras(atuais.map((o) => (o.id === payload.new.id ? payload.new : o)));
          } else if (payload.eventType === "DELETE") {
            setObras(atuais.filter((o) => o.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => sb.removeChannel(canal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
}
