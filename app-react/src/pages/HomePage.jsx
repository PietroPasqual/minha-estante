import { lazy, Suspense } from "react";
import { useStore } from "../store/useStore";
import { useAtalhoPaleta } from "../hooks/useAtalhoPaleta";
import Masthead from "../components/Masthead";
import RailNav from "../components/RailNav";
import Tabs from "../components/Tabs";
import TabsSocial from "../components/TabsSocial";
import BottomNav from "../components/BottomNav";
import Toolbar from "../features/estante/Toolbar";
import Estante from "../features/estante/Estante";
import MetaBar from "../features/estante/MetaBar";
import BarraSelecao from "../features/estante/BarraSelecao";
import Tagbar from "../components/Tagbar";
import Tipbar from "../components/Tipbar";

// ---------- as outras seções são baixadas quando abertas ----------
// Social, Perfil e as telas de amigo só pesam quando alguém as abre (o
// Suspense segura por um instante, uma vez por visita).
//
// Medido no build: o JS inicial caiu de 249,5 kB para 186,1 kB (80,3 →
// 62,0 gzip) e o CSS de 94,0 para 81,0 kB (18,2 → 16,3 gzip). O CSS cai
// junto porque o `perfil.css` viaja no pedaço do Perfil.
//
// `EstanteAmigo` e `PerfilAmigo` entram na conta mesmo sendo pequenos:
// eles são desenhados POR CIMA da seção e só se alcança tocando num
// amigo, que é ainda mais raro que abrir o social.
//
// A estante NÃO entra: é a seção mais pesada e agora também a de
// entrada, então adiá-la só trocaria uma espera por outra.
//
// O `FeedCard` era o quinto adiado daqui. Saiu por segurança — o porquê
// está em uiSlice.js, junto do `secao`. O arquivo continua no
// repositório: religar é devolver esta linha e o ramo lá embaixo.
const Social = lazy(() => import("../features/social/Social"));
const EstanteAmigo = lazy(() => import("../features/social/EstanteAmigo"));
const PerfilAmigo = lazy(() => import("../features/social/PerfilAmigo"));
const Perfil = lazy(() => import("../features/perfil/Perfil"));

// ---------- Página principal ----------
// As abas da estante (`Tabs`) ficam visíveis nela e no social; as abas
// sociais (`TabsSocial`) só dentro do próprio social — chegar lá pelo PC
// agora é o botão "Social" do Masthead. No Perfil, as duas somem.
export default function HomePage() {
  // O ⌘K mora aqui, e não no App: lá em cima estão também a tela de
  // entrada e as páginas públicas (`?share=`, `?lista=`), que não têm
  // estante para procurar nem comando para executar. Quem está nesta
  // página, por definição, entrou.
  useAtalhoPaleta();

  // seletores por campo: assinar a loja inteira fazia a página (e tudo
  // abaixo dela) redesenhar a cada tecla digitada na busca
  const secao = useStore((s) => s.secao);
  const abaSocial = useStore((s) => s.abaSocial);
  const amigoAberto = useStore((s) => s.amigoAberto);
  const amigoPerfilAberto = useStore((s) => s.amigoPerfilAberto);
  const chatAberto = useStore((s) => s.chatAberto);
  const selecionando = useStore((s) => s.selecionadas.length > 0);
  // A largura do rail é uma variável de CSS, e ela precisa valer para o
  // recuo do conteúdo, para a sangria do cabeçalho e para o próprio
  // rail. Por isso a classe fica no `#app-view`, que é o ancestral dos
  // três — não no rail.
  const railRecolhido = useStore((s) => s.railRecolhido);

  // uma conversa aberta é a única tela que ocupa a altura toda da janela:
  // o painel rola por dentro e o campo de escrever fica sempre à vista,
  // como no Discord/WhatsApp Web. Sem conversa a mesma aba mostra os
  // convites, que são conteúdo comum e rolam com a página.
  const telaCheia =
    secao === "social" &&
    abaSocial === "amigos" &&
    chatAberto &&
    !amigoAberto &&
    !amigoPerfilAberto;

  // a seção vira classe no elemento raiz. `TabsSocial` só entra DENTRO do
  // social — ali ela é a navegação entre Amigos/Trilha, sem isso a Trilha
  // ficava inalcançável no celular. Já existiu também na estante, como
  // atalho para o social no PC (não havia BottomNav lá); o Masthead ganhou
  // seu próprio botão "Social" depois, e o atalho aqui virou duplicado.
  return (
    // ---------- `com-rail` ----------
    // O recuo que abre espaço para a coluna da esquerda mora nesta
    // classe, e não no `#app-view` solto, porque a estante pública e a
    // lista pública TAMBÉM são `#app-view` — e elas não têm rail. Sem a
    // classe, as duas ganhariam uma canaleta vazia de 200px no PC, que é
    // o mesmo defeito da tira preta que o `.masthead` solto causou na
    // tela de login.
    <div
      id="app-view"
      className={`secao-${secao} com-rail ${railRecolhido ? "rail-recolhido" : ""} ${telaCheia ? "tela-cheia" : ""} ${selecionando ? "selecionando" : ""}`}
    >
      <RailNav />
      <Masthead />
      <main className="container">
        {/* a barra de ferramentas é da estante: não faz sentido no social/perfil */}
        {secao === "lib" && !amigoAberto && !amigoPerfilAberto && <Toolbar />}
        {secao !== "perfil" && <Tabs />}
        {secao === "social" && <TabsSocial />}

        {/* O ramo da estante não tem componente adiado, então o Suspense
            nunca segura nada nele — e a estante é a seção de entrada.
            O `fallback` só aparece ao abrir Social ou Perfil, uma vez
            cada. */}
        <Suspense fallback={<div className="loading mono">carregando…</div>}>
          {amigoAberto ? (
            <EstanteAmigo />
          ) : amigoPerfilAberto ? (
            <PerfilAmigo />
          ) : secao === "perfil" ? (
            <Perfil />
          ) : secao === "social" ? (
            <Social />
          ) : (
            <>
              <Tipbar />
              <MetaBar />
              <Tagbar />
              <Estante />
              <BarraSelecao />
            </>
          )}
        </Suspense>
      </main>
      <BottomNav />
    </div>
  );
}
