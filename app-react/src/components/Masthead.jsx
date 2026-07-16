import { useStore } from "../store/useStore";

// ---------- Cabeçalho ----------
// O "MINHA ESTANTE" com o badge do leitor e o botão Guia.
export default function Masthead() {
  const { perfil, user } = useStore();
  const nome = perfil?.display_name || user?.user_metadata?.display_name || "Leitor";

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1>
          Minha Estante
          <span className="bar" />
        </h1>
        <div className="masthead-row">
          <span className="user-badge">
            <span className="user-badge-label">Leitor</span>
            <strong>{nome}</strong>
          </span>
          <button className="logout-btn">❔ Guia</button>
        </div>
      </div>
    </header>
  );
}
