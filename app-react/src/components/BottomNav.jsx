import { useCampos } from "../store/useCampos";
import { IconRelogio, IconLivroFechado, IconPessoas, IconPerfil } from "./Icons";
import { traduzir } from "../lib/i18n";

// ---------- Navegação inferior (celular) ----------
// Quatro ícones, sem texto visível: Feed, Estante, Social e Perfil não
// cabiam em rótulos legíveis lado a lado depois que o Feed virou o
// quarto item. O nome de cada um continua existindo — só que só para
// quem usa leitor de tela (classe `sr-only`, não `display:none`).
export default function BottomNav() {
  const { abrirForm, abrirPerfil, secao, setSecao, amizades, user, naoLidas, idioma } = useCampos(
    "abrirForm",
    "abrirPerfil",
    "secao",
    "setSecao",
    "amizades",
    "user",
    "naoLidas",
    "idioma"
  );
  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;
  const t = (texto) => traduzir(idioma, texto);

  return (
    <nav className="bottom-nav" aria-label={t("Navegação principal")}>
      <button
        className={`bnav-item ${secao === "feed" ? "ativo" : ""}`}
        data-nav="feed"
        onClick={() => setSecao("feed")}
      >
        <span className="bnav-ico">
          <IconRelogio />
        </span>
        <span className="bnav-txt sr-only">Feed</span>
      </button>

      <button
        className={`bnav-item ${secao === "lib" ? "ativo" : ""}`}
        data-nav="lib"
        onClick={() => setSecao("lib")}
      >
        <span className="bnav-ico">
          <IconLivroFechado />
        </span>
        <span className="bnav-txt sr-only">{t("Estante")}</span>
      </button>

      <button
        className={`bnav-item ${secao === "social" ? "ativo" : ""}`}
        data-nav="social"
        onClick={() => setSecao("social")}
      >
        <span className="bnav-ico">
          <IconPessoas />
        </span>
        <span className="bnav-txt sr-only">Social</span>
        {pendentes > 0 && <span className="con-badge">{pendentes}</span>}
        {naoLidas.length > 0 && <span className="bnav-dot" aria-label={t("Mensagens não lidas")} />}
      </button>

      <button
        className={`bnav-item ${secao === "perfil" ? "ativo" : ""}`}
        data-nav="perfil"
        onClick={abrirPerfil}
      >
        <span className="bnav-ico">
          <IconPerfil />
        </span>
        <span className="bnav-txt sr-only">{t("Perfil")}</span>
      </button>

      {secao === "lib" && (
        <button className="fab" onClick={() => abrirForm(null)} aria-label={t("Nova obra")}>
          +
        </button>
      )}
    </nav>
  );
}
