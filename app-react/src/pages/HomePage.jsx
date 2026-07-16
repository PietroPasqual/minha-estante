import { useStore } from "../store/useStore";
import Masthead from "../components/Masthead";
import Tabs from "../components/Tabs";
import Estante from "../features/estante/Estante";
import Toolbar from "../features/estante/Toolbar";
import Social from "../features/social/Social";

// ---------- Página: Home ----------
// Uma "página" representa uma tela inteira. Ela COMPÕE os blocos
// menores das features. Aqui: cabeçalho + abas + (estante OU social).
//
// A diferença pra uma "feature": a página organiza o layout geral;
// as features são os blocos reutilizáveis dentro dela.
export default function HomePage() {
  const { navSecao } = useStore();

  return (
    <>
      <Masthead />
      <Tabs />
      {navSecao === "lib" ? (
        <>
          <Toolbar />
          <Estante />
        </>
      ) : (
        <Social />
      )}
    </>
  );
}
