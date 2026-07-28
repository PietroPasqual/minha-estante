import { useEffect, useState } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import { buscarPerfil } from "../services/perfilService";

// ---------- Sessão do usuário ----------
// Verifica se já há alguém logado e fica ouvindo login/logout.
export function useAuth() {
  const { user, setUser, setPerfil, carregarObras, carregarSocial, abrirRecovery } = useStore();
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

  // Ao entrar, carrega estante, perfil E social de uma vez.
  // O social precisa vir junto: sem ele o app acha que você não tem
  // amigos até abrir a aba Social — o que quebrava o botão Recomendar,
  // o ranking e os contadores das abas.
  useEffect(() => {
    if (!user) return;
    carregarObras();
    carregarSocial();
    buscarPerfil(user.id).then((p) => p && setPerfil(p)).catch(() => {});
  }, [user, carregarObras, carregarSocial, setPerfil]);

  return { user, carregandoSessao };
}
