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
import ErrorBoundary from "./components/ErrorBoundary";

// Telas que aparecem sempre continuam no bundle principal.
import PortaDeEntrada from "./features/auth/PortaDeEntrada";
import ObraForm from "./features/estante/ObraForm";

// Modais raros e a estante pública viram "pedaços" carregados só quando
// abertos — quem faz login não baixa o código do Wrapped, do Guia, etc.
const StatsModal = lazy(() => import("./features/stats/StatsModal"));
const WrappedModal = lazy(() => import("./features/stats/WrappedModal"));
const RoletaModal = lazy(() => import("./features/estante/RoletaModal"));
const RecoveryModal = lazy(() => import("./features/auth/RecoveryModal"));
const GuiaModal = lazy(() => import("./features/guia/GuiaModal"));
const RecomendarModal = lazy(() => import("./features/social/RecomendarModal"));
const HistoricoModal = lazy(() => import("./features/estante/HistoricoModal"));
const LegendaModal = lazy(() => import("./features/estante/LegendaModal"));
const ComentariosModal = lazy(() => import("./features/social/ComentariosModal"));
const NovoPostModal = lazy(() => import("./features/social/NovoPostModal"));
const RepostarModal = lazy(() => import("./features/social/RepostarModal"));
const RankingModal = lazy(() => import("./features/social/RankingModal"));
const PaletaComandos = lazy(() => import("./components/PaletaComandos"));
const EstantePublica = lazy(() => import("./features/publica/EstantePublica"));
const ListaPublica = lazy(() => import("./features/publica/ListaPublica"));

// ---------- Raiz ----------
// Decide entre tela de entrada e app, e monta o que é global.
export default function App() {
  const { user, carregandoSessao } = useAuth();
  useSync();
  useRealtimeObras();
  useMensagens();
  useNovidades();

  // ?share=... abre a estante pública de alguém, sem precisar de login
  // ?lista=... abre UMA coleção publicada, idem. São tokens diferentes e
  // portas diferentes: desligar a estante não desliga as listas.
  const busca = new URLSearchParams(location.search);
  const shareId = busca.get("share");
  const listaId = busca.get("lista");
  const formAberto = useStore((s) => s.formAberto);
  const statsAberto = useStore((s) => s.statsAberto);
  const wrappedAberto = useStore((s) => s.wrappedAberto);
  const roletaAberta = useStore((s) => s.roletaAberta);
  const recoveryAberto = useStore((s) => s.recoveryAberto);
  const guiaAberto = useStore((s) => s.guiaAberto);
  const recomendando = useStore((s) => s.recomendando);
  const historicoObra = useStore((s) => s.historicoObra);
  const rankingAberto = useStore((s) => s.rankingAberto);
  const legendaAberto = useStore((s) => s.legendaAberto);
  const comentandoEm = useStore((s) => s.comentandoEm);
  const novoPostAberto = useStore((s) => s.novoPostAberto);
  const repostarAberto = useStore((s) => s.repostarAberto);
  const paletaAberta = useStore((s) => s.paletaAberta);

  // Antes da sessão, como o `?share=`: quem abre um link público não
  // espera ver tela de login, e a maioria de quem abre nem tem conta.
  if (shareId) {
    return (
      <Suspense fallback={<div className="loading mono">carregando…</div>}>
        <EstantePublica shareId={shareId} />
      </Suspense>
    );
  }
  if (listaId) {
    return (
      <Suspense fallback={<div className="loading mono">carregando…</div>}>
        <ListaPublica shareId={listaId} />
      </Suspense>
    );
  }
  if (carregandoSessao) return <div className="loading mono">carregando…</div>;
  if (!user) {
    return (
      <>
        <PortaDeEntrada />
        <Suspense fallback={null}>{recoveryAberto && <RecoveryModal />}</Suspense>
        <Toast />
      </>
    );
  }

  return (
    <>
      <ErrorBoundary>
        <HomePage />
      </ErrorBoundary>
      {/* AnimatePresence por FORA do Suspense: assim a animação de saída
          roda com o componente já carregado. Ao contrário, o Suspense
          poderia desmontar antes de o exit terminar. */}
      <AnimatePresence>
        <Suspense fallback={null}>
          {/* cada modal protegido: um erro fecha só ele */}
          {/* o mais usado de todos era o único sem rede de proteção: um
              erro aqui não fechava só o formulário, apagava a tela */}
          {formAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharForm()}>
              <ObraForm key={formAberto.id || "nova"} />
            </ErrorBoundary>
          )}
          {statsAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharStats()}>
              <StatsModal />
            </ErrorBoundary>
          )}
          {wrappedAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharWrapped()}>
              <WrappedModal />
            </ErrorBoundary>
          )}
          {roletaAberta && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharRoleta()}>
              <RoletaModal />
            </ErrorBoundary>
          )}
          {recoveryAberto && <RecoveryModal />}
          {guiaAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharGuia()}>
              <GuiaModal />
            </ErrorBoundary>
          )}
          {recomendando && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharRecomendar()}>
              <RecomendarModal />
            </ErrorBoundary>
          )}
          {historicoObra && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharHistorico()}>
              <HistoricoModal key={historicoObra.id} />
            </ErrorBoundary>
          )}
          {rankingAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharRanking()}>
              <RankingModal />
            </ErrorBoundary>
          )}
          {legendaAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharLegenda()}>
              <LegendaModal />
            </ErrorBoundary>
          )}
          {comentandoEm && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharComentarios()}>
              <ComentariosModal />
            </ErrorBoundary>
          )}
          {novoPostAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharNovoPost()}>
              <NovoPostModal />
            </ErrorBoundary>
          )}
          {repostarAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharRepostar()}>
              <RepostarModal />
            </ErrorBoundary>
          )}
          {/* adiada como os outros: quem nunca aperta ⌘K não baixa o
              código dela — e no celular ela nunca chega a abrir, porque
              o atalho não existe lá (ver `useAtalhoPaleta`). */}
          {paletaAberta && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharPaleta()}>
              <PaletaComandos />
            </ErrorBoundary>
          )}
        </Suspense>
      </AnimatePresence>
      <ToTop />
      <Toast />
    </>
  );
}
