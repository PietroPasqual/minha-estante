import { useStore } from "../store/useStore";
import * as authService from "../services/authService";

// ---------- Cabeçalho ----------
// Os ids user-badge-label e user-name são usados pelo CSS (herdado do
// app atual) para estilizar o nome — sem eles o texto fica sem cor.
export default function Masthead() {
  const { user, perfil, abrirPerfil, abrirGuia, sairComSeguranca } = useStore();
  const nome = perfil?.display_name || user?.user_metadata?.display_name || "Leitor";

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1 className="display">Minha Estante<span className="bar" /></h1>
        <div className="user-row">
          <span className="user-badge">
            <span className="user-badge-label" id="user-badge-label">Leitor</span>
            <span id="user-name" className="display">{nome}</span>
          </span>
          <span className="spacer" />
          <span className="user-actions">
            <button className="logout-btn" onClick={abrirGuia}>❔ Guia</button>
            <button className="logout-btn desktop-only" onClick={abrirPerfil}>⚙ Perfil</button>
            <button className="logout-btn desktop-only" onClick={async () => { if (await sairComSeguranca()) authService.logout(); }}>Sair</button>
          </span>
        </div>
      </div>
    </header>
  );
}
