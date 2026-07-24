import { useEffect, useState } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import { buscarPerfil } from "../services/perfilService";

// ---------- Sessão do usuário ----------
// Verifica se já há alguém logado e fica ouvindo login/logout.
export function useAuth() {
  const { user, setUser, setPerfil, carregarObras, abrirRecovery } = useStore();
  const [carregandoSessao, setCarregandoSessao] = useState(true);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setCarregandoSessao(false);
    });

    const { data: sub } = sb.auth.onAuthStateChange((evento, session) => {
      setUser(session?.user ?? null);
      // chegou pelo link de "esqueci minha senha": pede a nova senha
      if (evento === "PASSWORD_RECOVERY") abrirRecovery();
    });
    return () => sub.subscription.unsubscribe();
  }, [setUser, abrirRecovery]);

  // ao logar: carrega estante e perfil
  useEffect(() => {
    if (!user) return;
    carregarObras();
    buscarPerfil(user.id).then((p) => p && setPerfil(p)).catch(() => {});
  }, [user, carregarObras, setPerfil]);

  return { user, carregandoSessao };
}
