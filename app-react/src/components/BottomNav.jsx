import { useCampos } from "../store/useCampos";
import { IconLivroFechado, IconPessoas, IconPerfil } from "./Icons";
import { traduzir } from "../lib/i18n";

// ---------- Navegação inferior (celular) ----------
// Estante, Social e Perfil, sem texto visível: os rótulos não cabiam
// lado a lado quando eram quatro. O nome de cada um continua existindo —
// só que só para quem usa leitor de tela (classe `sr-only`, não
// `display:none`). Ficaram três com a saída do Feed, e o texto segue
// escondido: religá-lo devolve o quarto, e o rótulo visível teria de
// sumir de novo.
//
// O Feed era o primeiro ícone. Foi desligado por segurança — o porquê
// está em uiSlice.js, junto do `secao`.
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
