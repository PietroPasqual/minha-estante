import { useStore } from "../store/useStore";
import * as authService from "../services/authService";
import { IconSair, IconGuia, IconEngrenagem, IconChama } from "./Icons";

// ---------- Cabeçalho ----------
// Os ids user-badge-label e user-name são usados pelo CSS (herdado do
// app atual) para estilizar o nome — sem eles o texto fica sem cor.
export default function Masthead() {
  // seletores por campo: o cabeçalho está em toda tela, e assinar a loja
  // inteira o redesenhava a cada toast e a cada capítulo marcado
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const abrirPerfil = useStore((s) => s.abrirPerfil);
  const abrirGuia = useStore((s) => s.abrirGuia);
  const sairComSeguranca = useStore((s) => s.sairComSeguranca);
  const streak = useStore((s) => s.streak);

  const nome = perfil?.display_name || user?.user_metadata?.display_name || "Leitor";

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1 className="display">
          Minha Estante
          <span className="bar" />
        </h1>
        <div className="user-row">
          <span className="user-badge">
            <span className="user-badge-label" id="user-badge-label">
              Leitor
            </span>
            <span id="user-name" className="display">
              {nome}
            </span>
          </span>
          {streak.atual > 0 && (
            <button
              className="streak-chip-mini"
              onClick={abrirPerfil}
              title={`${streak.atual} dia${streak.atual === 1 ? "" : "s"} seguidos lendo — veja no Perfil`}
            >
              <span className={`chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
                <IconChama />
              </span>{" "}
              {streak.atual}
            </button>
          )}
          <span className="spacer" />
          <span className="user-actions">
            <button className="logout-btn" onClick={abrirGuia}>
              <IconGuia /> Guia
            </button>
            <button className="logout-btn desktop-only" onClick={abrirPerfil}>
              <IconEngrenagem /> Perfil
            </button>
            <button
              className="logout-btn desktop-only"
              onClick={async () => {
                if (await sairComSeguranca()) authService.logout();
              }}
            >
              <IconSair /> Sair
            </button>
          </span>
        </div>
      </div>
    </header>
  );
}
