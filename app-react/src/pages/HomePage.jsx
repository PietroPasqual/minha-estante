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
import { StreakBar } from "../components/StreakBar";
import Social from "../features/social/Social";
import EstanteAmigo from "../features/social/EstanteAmigo";

// ---------- Página principal ----------
// As duas linhas de abas (estante e social) ficam sempre visíveis,
// como no app atual — é assim que se chega ao social no PC.
export default function HomePage() {
  const { secao, amigoAberto } = useStore();

  return (
    <div id="app-view">
      <Masthead />
      <main className="container">
        <Toolbar />
        <Tabs />
        <TabsSocial />

        {amigoAberto ? (
          <EstanteAmigo />
        ) : secao === "social" ? (
          <Social />
        ) : (
          <>
            <StreakBar />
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
