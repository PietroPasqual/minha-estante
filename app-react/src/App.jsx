import { lazy, Suspense } from "react";
import { AnimatePresence } from "motion/react";
import { useAuth } from "./hooks/useAuth";
import { useSync } from "./hooks/useSync";
import { useRealtimeObras } from "./hooks/useRealtimeObras";
import { useMensagens } from "./hooks/useMensagens";
import { useNovidades } from "./hooks/useNovidades";
import { useStore } from "./store/useStore";
import HomePage from "./pages/HomePage";
import ToTop from "./components/ToTop";
import Toast from "./components/Toast";

// Telas que aparecem sempre continuam no bundle principal.
import AuthScreen from "./features/auth/AuthScreen";
import ObraForm from "./features/estante/ObraForm";

// Modais raros e a estante pública viram "pedaços" carregados só quando
// abertos — quem faz login não baixa o código do Wrapped, do Guia, etc.
const PerfilModal    = lazy(() => import("./features/perfil/PerfilModal"));
const ChatModal      = lazy(() => import("./features/chat/ChatModal"));
const StatsModal     = lazy(() => import("./features/stats/StatsModal"));
const WrappedModal   = lazy(() => import("./features/stats/WrappedModal"));
const RoletaModal    = lazy(() => import("./features/estante/RoletaModal"));
const RecoveryModal  = lazy(() => import("./features/auth/RecoveryModal"));
const GuiaModal      = lazy(() => import("./features/guia/GuiaModal"));
const RecomendarModal = lazy(() => import("./features/social/RecomendarModal"));
const HistoricoModal  = lazy(() => import("./features/estante/HistoricoModal"));
const RankingModal    = lazy(() => import("./features/social/RankingModal"));
const EstantePublica = lazy(() => import("./features/publica/EstantePublica"));

// ---------- Raiz ----------
// Decide entre tela de entrada e app, e monta o que é global.
export default function App() {
  const { user, carregandoSessao } = useAuth();
  useSync();
  useRealtimeObras();
  useMensagens();
  useNovidades();

  // ?share=... abre a estante pública de alguém, sem precisar de login
  const shareId = new URLSearchParams(location.search).get("share");
  const formAberto = useStore((s) => s.formAberto);
  const perfilAberto = useStore((s) => s.perfilAberto);
  const chatAberto = useStore((s) => s.chatAberto);
  const statsAberto = useStore((s) => s.statsAberto);
  const wrappedAberto = useStore((s) => s.wrappedAberto);
  const roletaAberta = useStore((s) => s.roletaAberta);
  const recoveryAberto = useStore((s) => s.recoveryAberto);
  const guiaAberto = useStore((s) => s.guiaAberto);
  const recomendando = useStore((s) => s.recomendando);
  const historicoObra = useStore((s) => s.historicoObra);
  const rankingAberto = useStore((s) => s.rankingAberto);

  if (shareId) {
    return (
      <Suspense fallback={<div className="loading mono">carregando…</div>}>
        <EstantePublica shareId={shareId} />
      </Suspense>
    );
  }
  if (carregandoSessao) return <div className="loading mono">carregando…</div>;
  if (!user) {
    return (
      <>
        <AuthScreen />
        <Suspense fallback={null}>{recoveryAberto && <RecoveryModal />}</Suspense>
        <Toast />
      </>
    );
  }

  return (
    <>
      <HomePage />
      {/* AnimatePresence por FORA do Suspense: assim a animação de saída
          roda com o componente já carregado. Ao contrário, o Suspense
          poderia desmontar antes de o exit terminar. */}
      <AnimatePresence>
        <Suspense fallback={null}>
          {formAberto && <ObraForm key={formAberto.id || "nova"} />}
          {perfilAberto && <PerfilModal />}
          {chatAberto && <ChatModal key={chatAberto.tipo + chatAberto.id} />}
          {statsAberto && <StatsModal />}
          {wrappedAberto && <WrappedModal />}
          {roletaAberta && <RoletaModal />}
          {recoveryAberto && <RecoveryModal />}
          {guiaAberto && <GuiaModal />}
          {recomendando && <RecomendarModal />}
          {historicoObra && <HistoricoModal key={historicoObra.id} />}
          {rankingAberto && <RankingModal />}
        </Suspense>
      </AnimatePresence>
      <ToTop />
      <Toast />
    </>
  );
}
