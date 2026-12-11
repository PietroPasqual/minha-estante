import { Fragment, lazy, Suspense, useEffect, useState } from "react";
import { AnimatePresence } from "motion/react";
import { useAuth } from "./hooks/useAuth";
import { useSync } from "./hooks/useSync";
import { useRealtimeObras } from "./hooks/useRealtimeObras";
import { useMensagens } from "./hooks/useMensagens";
import { useNovidades } from "./hooks/useNovidades";
import { useObrasDaDemonstracao } from "./hooks/useObrasDaDemonstracao";
import { useDepoimentosPendentes } from "./hooks/useDepoimentosPendentes";
import { useRota } from "./hooks/useRota";
import { usePerfilPorEndereco } from "./hooks/usePerfilPorEndereco";
import { ehPublica } from "./lib/rota";
import { nickDoCaminho } from "./lib/perfilPorEndereco";
import { useIdiomaDoDocumento } from "./hooks/useIdiomaDoDocumento";
import { useAtualizacao } from "./hooks/useAtualizacao";
import { useStore } from "./store/useStore";
import { useCorDaTela } from "./hooks/useCorDaTela";
import { classeDeAcento, estiloDeAcento } from "./lib/paletaPerfil";
import HomePage from "./pages/HomePage";
import ToTop from "./components/ToTop";
import Toast from "./components/Toast";
import ErrorBoundary from "./components/ErrorBoundary";

// A tela de entrada continua no bundle principal.
import PortaDeEntrada from "./features/auth/PortaDeEntrada";
import { adiar } from "./lib/adiado";
import { chaveRascunhoObra } from "./lib/rascunhoObra";
import { ler } from "./lib/armazenamento";
import { guiaEspera, onboardingEncerrado, onboardingIniciado } from "./lib/onboarding";
import { lerAtalho } from "./lib/atalhoCapitulo";

// Modais raros e a estante pública viram "pedaços" carregados só quando
// abertos — quem faz login não baixa o código do Guia, da roleta, etc.
// O formulário só é necessário ao adicionar ou editar uma obra. O mesmo
// retry dos outros modais cobre pedaços antigos após um deploy.
const ObraForm = lazy(() => adiar(() => import("./features/estante/ObraForm")));
const PastasModal = lazy(() => adiar(() => import("./features/estante/PastasModal")));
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
const ConclusaoModal = lazy(() => adiar(() => import("./features/estante/ConclusaoModal")));
const LegendaModal = lazy(() => adiar(() => import("./features/estante/LegendaModal")));
const ComentariosModal = lazy(() => adiar(() => import("./features/social/ComentariosModal")));
const DenunciarModal = lazy(() => adiar(() => import("./features/social/DenunciarModal")));
const BloquearModal = lazy(() => adiar(() => import("./features/social/BloquearModal")));
const RetrospectivaModal = lazy(() => adiar(() => import("./features/perfil/RetrospectivaModal")));
const EscreverDepoimentoModal = lazy(() =>
  adiar(() => import("./features/perfil/EscreverDepoimentoModal"))
);
const EstantePublica = lazy(() => adiar(() => import("./features/publica/EstantePublica")));
const ListaPublica = lazy(() => adiar(() => import("./features/publica/ListaPublica")));
const PerfilPublico = lazy(() => adiar(() => import("./features/publica/PerfilPublico")));
const SessaoLeituraGlobal = lazy(() =>
  adiar(() => import("./features/sessao/SessaoLeituraGlobal"))
);
// ---------- a escolha de obra é outra montagem ----------
// O `SessaoLeituraGlobal` só existe QUANDO HÁ SESSÃO (a condição logo
// abaixo), e a escolha é justamente a tela de quem não tem nenhuma —
// pendurá-la lá dentro seria pendurá-la num componente que ainda não
// está na tela.
const EscolherObraFoco = lazy(() => adiar(() => import("./features/sessao/EscolherObraFoco")));
// O "marcar capítulo" que chega pelo endereço (a extensão do navegador e
// o "Onde parei no mangá?"): só quem abre um desses links baixa o código.
const AtalhoCapitulo = lazy(() => adiar(() => import("./features/estante/AtalhoCapitulo")));
const OnboardingInicial = lazy(() =>
  adiar(() => import("./features/onboarding/OnboardingInicial"))
);

// ---------- Raiz ----------
// Decide entre tela de entrada e app, e monta o que é global.
export default function App() {
  const { user, carregandoSessao } = useAuth();
  useSync();
  useRealtimeObras();
  useMensagens();
  useNovidades();
  // Quem montou obras na demonstração e acabou de criar a conta.
  useObrasDaDemonstracao();
  // A bolinha do Perfil quando há depoimento esperando aprovação.
  useDepoimentosPendentes();
  // A URL passa a descrever a seção, a aba social e a camada aberta, e o
  // Voltar do aparelho passa a fechar o modal em vez de fechar o app. Só
  // vale com sessão: ver o `ativo` em hooks/useRota.js.
  useRota(Boolean(user));
  // estanty.com.br/<nick> abre o perfil dessa pessoa. Depois do `useRota`
  // de propósito: os efeitos rodam na ordem, e a rota precisa ter lido o
  // endereço antes de o perfil abrir por cima (ver o hook).
  usePerfilPorEndereco(Boolean(user) && !ehPublica(location.search), user?.id);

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
  const pastasAberto = useStore((s) => s.pastasAberto);
  const versaoDaSessao = useStore((s) => s.versaoDaSessao);
  const statsAberto = useStore((s) => s.statsAberto);
  const ordemModulosAberta = useStore((s) => s.ordemModulosAberta);
  const miniPerfil = useStore((s) => s.miniPerfil);
  const roletaAberta = useStore((s) => s.roletaAberta);
  const recoveryAberto = useStore((s) => s.recoveryAberto);
  const guiaAberto = useStore((s) => s.guiaAberto);
  const recomendando = useStore((s) => s.recomendando);
  const historicoObra = useStore((s) => s.historicoObra);
  const conclusaoObra = useStore((s) => s.conclusaoObra);
  const legendaAberto = useStore((s) => s.legendaAberto);
  const comentandoEm = useStore((s) => s.comentandoEm);
  const denunciaAberta = useStore((s) => s.denunciaAberta);
  const depoimentoAberto = useStore((s) => s.depoimentoAberto);
  const retrospectivaAberta = useStore((s) => s.retrospectivaAberta);
  const sessaoLeitura = useStore((s) => s.sessaoLeitura);
  const escolhaFocoAberta = useStore((s) => s.escolhaFocoAberta);
  const carregandoObras = useStore((s) => s.carregando);
  const estanteVazia = useStore((s) => s.obras.length === 0);
  const forcarOnboarding = busca.get("onboarding") === "1";
  // Lido UMA vez, na chegada: o atalho sai do endereço quando a pergunta
  // fecha, e não pode voltar a abrir num redesenho. Sem sessão ele espera
  // no endereço; a porta de entrada não o apaga, e depois do login ele
  // aparece.
  const [atalho, setAtalho] = useState(() => lerAtalho(location.search));
  const mostrarOnboarding = forcarOnboarding || estanteVazia || onboardingIniciado(user?.id);
  // O componente some sozinho quando encerrado; aqui a pergunta é se ele
  // vai, de fato, ocupar a tela — é o que decide se o Guia espera.
  const onboardingNaTela =
    Boolean(user) &&
    !carregandoObras &&
    mostrarOnboarding &&
    (forcarOnboarding || !onboardingEncerrado(user?.id));
  const guiaEsperando = guiaEspera({
    primeiraVisita: !ler("estante:guia-v1"),
    carregando: carregandoObras,
    onboardingNaTela,
  });
  // Ceder a vez é FECHAR, e não só deixar de desenhar: com o Guia ainda
  // aberto na loja, ele pularia na tela no primeiro redesenho depois de
  // o onboarding sair — um modal surgindo do nada, no meio do uso. Fechar
  // sem gravar `estante:guia-v1` o devolve na próxima visita.
  useEffect(() => {
    if (onboardingNaTela && !ler("estante:guia-v1")) useStore.getState().fecharGuia();
  }, [onboardingNaTela]);
  // A cor de quem é dono da tela aberta: a HomePage pinta o `#app-view`
  // com ela, e os modais abaixo, que nascem FORA dele, recebem a mesma.
  // Chamado aqui, antes dos `return` de cima, porque hook não pode
  // depender de caminho.
  const corDaTela = useCorDaTela();
  // ---------- estanty.com.br/<nick> sem conta ----------
  // Quem chega sem sessão vê o perfil aberto a todos (PerfilPublico.jsx)
  // até pedir para entrar: `portaDoPerfil` guarda o modo pedido ("login"
  // ou "cadastro"). "indisponivel" é o banco sem a função ainda — volta
  // à porta de entrada com o aviso do @, que era a tela antes disto.
  const [portaDoPerfil, setPortaDoPerfil] = useState(null);
  const nickNoEndereco = nickDoCaminho(location.pathname);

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
    if (nickNoEndereco && !portaDoPerfil) {
      return (
        <>
          <Suspense fallback={<div className="loading mono">carregando…</div>}>
            <PerfilPublico
              nick={nickNoEndereco}
              aoEntrar={setPortaDoPerfil}
              aoIndisponivel={() => setPortaDoPerfil("indisponivel")}
            />
          </Suspense>
          <Toast />
        </>
      );
    }
    const vindoDoPerfil = nickNoEndereco && portaDoPerfil && portaDoPerfil !== "indisponivel";
    return (
      <>
        <PortaDeEntrada
          portaInicial={vindoDoPerfil ? portaDoPerfil : null}
          aoVoltar={vindoDoPerfil ? () => setPortaDoPerfil(null) : null}
        />
        <Suspense fallback={null}>{recoveryAberto && <RecoveryModal />}</Suspense>
        <Toast />
      </>
    );
  }

  return (
    // Além dos campos da loja, as telas guardam leituras e rascunhos em
    // estado local. A troca de conta desmonta também essas cópias (e as
    // animações de saída); renovar o token da mesma conta não desmonta.
    <Fragment key={`${user.id}:${versaoDaSessao}`}>
      <ErrorBoundary>
        <HomePage />
      </ErrorBoundary>
      {/* ---------- a cor chega aos modais ----------
          Tudo daqui para baixo nasce ao LADO da HomePage, e não dentro do
          `#app-view` que carrega a cor escolhida: as estatísticas, o
          histórico, a roleta, o guia, a sessão de leitura saíam todos no
          vermelho do app, qualquer que fosse a cor da pessoa. Este
          embrulho não desenha caixa nenhuma (`display: contents`) — só
          declara a cor, e ela desce por herança como desce na página. */}
      <div
        className={classeDeAcento(corDaTela)}
        style={{ display: "contents", ...estiloDeAcento(corDaTela) }}
      >
        {!carregandoObras && mostrarOnboarding && (
          <ErrorBoundary>
            <Suspense fallback={null}>
              <OnboardingInicial key={user.id} forcar={forcarOnboarding} />
            </Suspense>
          </ErrorBoundary>
        )}
        {atalho && !carregandoObras && (
          <ErrorBoundary aoFechar={() => setAtalho(null)}>
            <Suspense fallback={null}>
              <AtalhoCapitulo atalho={atalho} onFechar={() => setAtalho(null)} />
            </Suspense>
          </ErrorBoundary>
        )}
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
            {pastasAberto && (
              <ErrorBoundary aoFechar={() => useStore.getState().fecharPastas()}>
                <PastasModal />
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
            {guiaAberto && !guiaEsperando && (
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
            {conclusaoObra && (
              <ErrorBoundary aoFechar={() => useStore.getState().fecharConclusao()}>
                <ConclusaoModal key={conclusaoObra.id} />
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
            {/* ---------- o compositor e o citar não são mais montados ----------
              O feed voltou carregando só leitura (ver `TIPOS_DO_FEED` no
              lib/feed.js), e `postou`/`repostou` deixaram de aparecer
              nele. Montar as duas telas seria oferecer um caminho que
              termina no vazio: a pessoa escreve, publica, e o texto não
              aparece para ninguém.

              `NovoPostModal.jsx` e `RepostarModal.jsx` continuam no
              repositório, e `criarPost`/`repostar` continuam na loja —
              o que saiu foi a montagem e o nome na URL (lib/rota.js).
              Religar é devolver estas linhas. */}
            {denunciaAberta && (
              <ErrorBoundary aoFechar={() => useStore.getState().fecharDenuncia()}>
                <DenunciarModal />
                <BloquearModal />
              </ErrorBoundary>
            )}
            {retrospectivaAberta && (
              <ErrorBoundary aoFechar={() => useStore.getState().fecharRetrospectiva()}>
                <RetrospectivaModal key={retrospectivaAberta} ano={retrospectivaAberta} />
              </ErrorBoundary>
            )}
            {depoimentoAberto && (
              <ErrorBoundary aoFechar={() => useStore.getState().fecharDepoimento()}>
                <EscreverDepoimentoModal />
              </ErrorBoundary>
            )}
          </Suspense>
        </AnimatePresence>
      </div>
      <ToTop />
      <Toast />
    </Fragment>
  );
}
