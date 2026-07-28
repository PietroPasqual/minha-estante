import { useEffect } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";

// ---------- Sincronização entre dispositivos ----------
// Se você marca um capítulo no celular, o PC atualiza sozinho.
export function useRealtimeObras() {
  const { user, obras, setObras } = useStore();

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
            if (!atuais.find((o) => o.id === payload.new.id)) setObras([payload.new, ...atuais]);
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
