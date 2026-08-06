import { useCampos } from "../store/useCampos";
import { IconLivroFechado, IconPessoas, IconPerfil } from "./Icons";

// ---------- Navegação inferior (celular) ----------
export default function BottomNav() {
  const { abrirForm, abrirPerfil, secao, setSecao, amizades, user, naoLidas } = useCampos(
    "abrirForm",
    "abrirPerfil",
    "secao",
    "setSecao",
    "amizades",
    "user",
    "naoLidas"
  );
  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;

  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      <button
        className={`bnav-item ${secao === "lib" ? "ativo" : ""}`}
        data-nav="lib"
        onClick={() => setSecao("lib")}
      >
        <span className="bnav-ico">
          <IconLivroFechado />
        </span>
        <span className="bnav-txt">Estante</span>
      </button>

      <button
        className={`bnav-item ${secao === "social" ? "ativo" : ""}`}
        data-nav="social"
        onClick={() => setSecao("social")}
      >
        <span className="bnav-ico">
          <IconPessoas />
        </span>
        <span className="bnav-txt">Social</span>
        {pendentes > 0 && <span className="con-badge">{pendentes}</span>}
        {naoLidas.length > 0 && <span className="bnav-dot" aria-label="Mensagens não lidas" />}
      </button>

      <button
        className={`bnav-item ${secao === "perfil" ? "ativo" : ""}`}
        data-nav="perfil"
        onClick={abrirPerfil}
      >
        <span className="bnav-ico">
          <IconPerfil />
        </span>
        <span className="bnav-txt">Perfil</span>
      </button>

      {secao === "lib" && (
        <button className="fab" onClick={() => abrirForm(null)} aria-label="Nova obra">
          +
        </button>
      )}
    </nav>
  );
}
