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
  const { secao, amigoAberto, amigoPerfilAberto, selecionadas } = useStore();

  return (
    <div id="app-view" className={selecionadas.length ? "selecionando" : ""}>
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
