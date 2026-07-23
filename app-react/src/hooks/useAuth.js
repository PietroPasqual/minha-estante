import { useEffect, useState } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import { buscarPerfil } from "../services/perfilService";

// ---------- Sessão do usuário ----------
// Verifica se já há alguém logado e fica ouvindo login/logout.
export function useAuth() {
  const { user, setUser, setPerfil, carregarObras } = useStore();
  const [carregandoSessao, setCarregandoSessao] = useState(true);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setCarregandoSessao(false);
    });

    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [setUser]);

  // ao logar: carrega estante e perfil
  useEffect(() => {
    if (!user) return;
    carregarObras();
    buscarPerfil(user.id).then((p) => p && setPerfil(p)).catch(() => {});
  }, [user, carregarObras, setPerfil]);

  return { user, carregandoSessao };
}
