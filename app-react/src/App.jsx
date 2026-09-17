import { lazy, Suspense } from "react";
import { AnimatePresence } from "motion/react";
import { useAuth } from "./hooks/useAuth";
import { useSync } from "./hooks/useSync";
import { useRealtimeObras } from "./hooks/useRealtimeObras";
import { useMensagens } from "./hooks/useMensagens";
import { useNovidades } from "./hooks/useNovidades";
import { useRota } from "./hooks/useRota";
import { useIdiomaDoDocumento } from "./hooks/useIdiomaDoDocumento";
import { useAtualizacao } from "./hooks/useAtualizacao";
import { useStore } from "./store/useStore";
import HomePage from "./pages/HomePage";
import ToTop from "./components/ToTop";
import Toast from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";

// Telas que aparecem sempre continuam no bundle principal.
import PortaDeEntrada from "./features/auth/PortaDeEntrada";
import ObraForm from "./features/estante/ObraForm";
import { adiar } from "./lib/adiado";
import { chaveRascunhoObra } from "./lib/rascunhoObra";

// Modais raros e a estante pública viram "pedaços" carregados só quando
// abertos — quem faz login não baixa o código do Guia, da roleta, etc.
const StatsModal = lazy(() => adiar(() => import("./features/stats/StatsModal")));
// Etapa 8: adiado porque só quem vai ARRUMAR o perfil o baixa, e isso
// é um gesto raro — ele não pode pesar na entrada de quem só abre o app.
const OrdemModulosModal = lazy(() => adiar(() => import("./features/perfil/OrdemModulosModal")));
// Etapa 9: adiado como os outros. Ele abre de um toque no avatar, que é
// gesto comum — mas o código dele só desce na primeira vez, e o feed
// inteiro rola antes disso sem pagar por ele.
const MiniPerfil = lazy(() => adiar(() => import("./features/social/MiniPerfil")));
const RoletaModal = lazy(() => adiar(() => import("./features/estante/RoletaModal")));
const RecoveryModal = lazy(() => adiar(() => import("./features/auth/RecoveryModal")));
const GuiaModal = lazy(() => adiar(() => import("./features/guia/GuiaModal")));
const RecomendarModal = lazy(() => adiar(() => import("./features/social/RecomendarModal")));
const HistoricoModal = lazy(() => adiar(() => import("./features/estante/HistoricoModal")));
const LegendaModal = lazy(() => adiar(() => import("./features/estante/LegendaModal")));
const ComentariosModal = lazy(() => adiar(() => import("./features/social/ComentariosModal")));
const NovoPostModal = lazy(() => adiar(() => import("./features/social/NovoPostModal")));
const RepostarModal = lazy(() => adiar(() => import("./features/social/RepostarModal")));
const RankingModal = lazy(() => adiar(() => import("./features/social/RankingModal")));
const DenunciarModal = lazy(() => adiar(() => import("./features/social/DenunciarModal")));
const BloquearModal = lazy(() => adiar(() => import("./features/social/BloquearModal")));
const EstantePublica = lazy(() => adiar(() => import("./features/publica/EstantePublica")));
const ListaPublica = lazy(() => adiar(() => import("./features/publica/ListaPublica")));
const SessaoLeituraGlobal = lazy(() =>
  adiar(() => import("./features/sessao/SessaoLeituraGlobal"))
);
// ---------- a escolha de obra é outra montagem ----------
// O `SessaoLeituraGlobal` só existe QUANDO HÁ SESSÃO (a condição logo
// abaixo), e a escolha é justamente a tela de quem não tem nenhuma —
// pendurá-la lá dentro seria pendurá-la num componente que ainda não
// está na tela.
const EscolherObraFoco = lazy(() => adiar(() => import("./features/sessao/EscolherObraFoco")));

// ---------- Raiz ----------
// Decide entre tela de entrada e app, e monta o que é global.
export default function App() {
  const { user, carregandoSessao } = useAuth();
  useSync();
  useRealtimeObras();
  useMensagens();
  useNovidades();
  // A URL passa a descrever a seção, a aba social e a camada aberta, e o
  // Voltar do aparelho passa a fechar o modal em vez de fechar o app. Só
  // vale com sessão: ver o `ativo` em hooks/useRota.js.
  useRota(Boolean(user));

  // Sem sessão de propósito: a versão nova importa igual para quem está
  // na tela de entrada, e o aviso não depende de estar logado.
  useAtualizacao();
  // Sem sessão também: a porta de entrada é tela, e o leitor de tela
  // precisa saber em que língua ela está.
  useIdiomaDoDocumento();

  // ?share=... abre a estante pública de alguém, sem precisar de login
  // ?lista=... abre UMA coleção publicada, idem. São tokens diferentes e
  // portas diferentes: desligar a estante não desliga as listas.
  const busca = new URLSearchParams(location.search);
  const shareId = busca.get("share");
  const listaId = busca.get("lista");
  const formAberto = useStore((s) => s.formAberto);
  const statsAberto = useStore((s) => s.statsAberto);
  const ordemModulosAberta = useStore((s) => s.ordemModulosAberta);
  const miniPerfil = useStore((s) => s.miniPerfil);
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
  const denunciaAberta = useStore((s) => s.denunciaAberta);
  const sessaoLeitura = useStore((s) => s.sessaoLeitura);
  const escolhaFocoAberta = useStore((s) => s.escolhaFocoAberta);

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
      {sessaoLeitura && (
        <ErrorBoundary aoFechar={() => useStore.getState().encerrarSessaoLeitura()}>
          <Suspense fallback={null}>
            <SessaoLeituraGlobal />
          </Suspense>
        </ErrorBoundary>
      )}
      {escolhaFocoAberta && (
        <ErrorBoundary aoFechar={() => useStore.getState().fecharEscolhaFoco()}>
          <Suspense fallback={null}>
            <EscolherObraFoco />
          </Suspense>
        </ErrorBoundary>
      )}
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
              <ObraForm key={chaveRascunhoObra(user?.id, formAberto)} />
            </ErrorBoundary>
          )}
          {statsAberto && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharStats()}>
              <StatsModal />
            </ErrorBoundary>
          )}
          {ordemModulosAberta && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharOrdemModulos()}>
              <OrdemModulosModal />
            </ErrorBoundary>
          )}
          {miniPerfil && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharMiniPerfil()}>
              <MiniPerfil
                // ---------- `key` por pessoa, e não é enfeite ----------
                // A `Camada` mede a âncora UMA vez, na montagem. Sem a
                // chave, abrir o cartão de outra pessoa reaproveitaria o
                // componente: a medida não seria refeita e o popover do
                // PC nasceria colado no avatar ANTERIOR.
                key={miniPerfil.id}
                pessoa={miniPerfil}
                ancora={miniPerfil.ancora}
                onFechar={() => useStore.getState().fecharMiniPerfil()}
              />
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
          {denunciaAberta && (
            <ErrorBoundary aoFechar={() => useStore.getState().fecharDenuncia()}>
              <DenunciarModal />
              <BloquearModal />
            </ErrorBoundary>
          )}
        </Suspense>
      </AnimatePresence>
      <ToTop />
      <Toast />
    </>
  );
}
