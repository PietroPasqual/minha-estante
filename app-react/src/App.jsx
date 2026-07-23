import { useAuth } from "./hooks/useAuth";
import { useSync } from "./hooks/useSync";
import { useStore } from "./store/useStore";
import AuthScreen from "./features/auth/AuthScreen";
import HomePage from "./pages/HomePage";
import ObraForm from "./features/estante/ObraForm";
import PerfilModal from "./features/perfil/PerfilModal";
import ChatModal from "./features/chat/ChatModal";
import StatsModal from "./features/stats/StatsModal";
import WrappedModal from "./features/stats/WrappedModal";
import RoletaModal from "./features/estante/RoletaModal";
import Toast from "./components/Toast";

// ---------- Raiz ----------
// Decide entre tela de entrada e app, e monta o que é global
// (modal de obra e avisos).
export default function App() {
  const { user, carregandoSessao } = useAuth();
  useSync();
  const formAberto = useStore((s) => s.formAberto);
  const perfilAberto = useStore((s) => s.perfilAberto);
  const chatAberto = useStore((s) => s.chatAberto);
  const statsAberto = useStore((s) => s.statsAberto);
  const wrappedAberto = useStore((s) => s.wrappedAberto);
  const roletaAberta = useStore((s) => s.roletaAberta);

  if (carregandoSessao) return <div className="loading mono">carregando…</div>;
  if (!user) return <><AuthScreen /><Toast /></>;

  return (
    <>
      <HomePage />
      {formAberto && <ObraForm key={formAberto.id || "nova"} />}
      {perfilAberto && <PerfilModal />}
      {chatAberto && <ChatModal key={chatAberto.tipo + chatAberto.id} />}
      {statsAberto && <StatsModal />}
      {wrappedAberto && <WrappedModal />}
      {roletaAberta && <RoletaModal />}
      <Toast />
    </>
  );
}
