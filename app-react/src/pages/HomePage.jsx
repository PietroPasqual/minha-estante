import { useStore } from "../store/useStore";
import Masthead from "../components/Masthead";
import Tabs from "../components/Tabs";
import TabsSocial from "../components/TabsSocial";
import BottomNav from "../components/BottomNav";
import Toolbar from "../features/estante/Toolbar";
import Estante from "../features/estante/Estante";
import MetaBar from "../features/estante/MetaBar";
import BarraSelecao from "../features/estante/BarraSelecao";
import Tagbar from "../components/Tagbar";
import Tipbar from "../components/Tipbar";
import Social from "../features/social/Social";
import EstanteAmigo from "../features/social/EstanteAmigo";
import PerfilAmigo from "../features/social/PerfilAmigo";
import Perfil from "../features/perfil/Perfil";

// ---------- Página principal ----------
// As duas linhas de abas (estante e social) ficam sempre visíveis,
// como no app atual — é assim que se chega ao social no PC.
export default function HomePage() {
  // seletores por campo: assinar a loja inteira fazia a página (e tudo
  // abaixo dela) redesenhar a cada tecla digitada na busca
  const secao = useStore((s) => s.secao);
  const abaSocial = useStore((s) => s.abaSocial);
  const amigoAberto = useStore((s) => s.amigoAberto);
  const amigoPerfilAberto = useStore((s) => s.amigoPerfilAberto);
  const chatAberto = useStore((s) => s.chatAberto);
  const selecionando = useStore((s) => s.selecionadas.length > 0);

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

  // a seção vira classe no elemento raiz: no celular as abas sociais ficam
  // escondidas para não poluir a estante, mas DENTRO do social elas são a
  // única navegação — sem isso, a Trilha ficava inalcançável lá.
  return (
    <div
      id="app-view"
      className={`secao-${secao} ${telaCheia ? "tela-cheia" : ""} ${selecionando ? "selecionando" : ""}`}
    >
      <Masthead />
      <main className="container">
        {/* a barra de ferramentas é da estante: não faz sentido no social/perfil */}
        {secao === "lib" && !amigoAberto && !amigoPerfilAberto && <Toolbar />}
        {secao !== "perfil" && <Tabs />}
        {secao !== "perfil" && <TabsSocial />}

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
      </main>
      <BottomNav />
    </div>
  );
}
