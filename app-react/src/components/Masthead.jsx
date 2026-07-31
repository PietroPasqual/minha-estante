import { useStore } from "../store/useStore";
import * as authService from "../services/authService";
import { IconSair } from "./Icons";

// ---------- Cabeçalho ----------
// Os ids user-badge-label e user-name são usados pelo CSS (herdado do
// app atual) para estilizar o nome — sem eles o texto fica sem cor.
export default function Masthead() {
  const { user, perfil, abrirPerfil, abrirGuia, sairComSeguranca, streak } = useStore();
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
          {streak.atual > 0 && (
            <button
              className="streak-chip-mini"
              onClick={abrirPerfil}
              title={`${streak.atual} dia${streak.atual === 1 ? "" : "s"} seguidos lendo — veja no Perfil`}
            >
              <span className={streak.hojeLido ? "aceso" : ""}>🔥</span> {streak.atual}
            </button>
          )}
          <span className="spacer" />
          <span className="user-actions">
            <button className="logout-btn" onClick={abrirGuia}>❔ Guia</button>
            <button className="logout-btn desktop-only" onClick={abrirPerfil}>⚙ Perfil</button>
            <button className="logout-btn desktop-only" onClick={async () => { if (await sairComSeguranca()) authService.logout(); }}>
              <IconSair /> Sair
            </button>
          </span>
        </div>
      </div>
    </header>
  );
}
