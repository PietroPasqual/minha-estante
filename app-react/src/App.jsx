import { useState } from "react";
import { useAuth } from "./hooks/useAuth";
import HomePage from "./pages/HomePage";
import BottomNav from "./components/BottomNav";

// ---------- Componente raiz ----------
// Cuida da autenticacao e do layout de nivel mais alto (FAB, bottom nav).
// A tela em si fica na HomePage (pages/).
export default function App() {
  const { user } = useAuth();
  const [modalAberto, setModalAberto] = useState(null);

  // enquanto nao logou, mostra tela simples
  // (a tela de login completa sera migrada depois)
  if (!user) {
    return (
      <div className="auth-wrap">
        <h1>Minha Estante</h1>
        <p>Faca login para ver sua estante.</p>
      </div>
    );
  }

  return (
    <div className="container">
      <HomePage />

      {/* botao flutuante (PC) */}
      <button className="fab" onClick={() => setModalAberto("nova")} aria-label="Nova obra">
        +
      </button>

      {/* navegacao inferior (celular) */}
      <BottomNav
        onNovaObra={() => setModalAberto("nova")}
        onPerfil={() => setModalAberto("perfil")}
      />
    </div>
  );
}
