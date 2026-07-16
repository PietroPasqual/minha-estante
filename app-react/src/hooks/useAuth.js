import { useEffect } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";

// Hook que cuida da sessão do usuário.
// Quando o app abre, ele verifica se já tem alguém logado
// e fica "ouvindo" mudanças (login/logout).
export function useAuth() {
  const { user, setUser, carregarObras } = useStore();

  useEffect(() => {
    // 1. checa sessão atual ao carregar
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
    });

    // 2. escuta mudanças de login/logout
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => sub.subscription.unsubscribe();
  }, [setUser]);

  // sempre que o usuário mudar (login), carrega as obras dele
  useEffect(() => {
    if (user) carregarObras();
  }, [user, carregarObras]);

  return { user };
}
