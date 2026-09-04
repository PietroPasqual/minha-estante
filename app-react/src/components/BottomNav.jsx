import { useCampos } from "../store/useCampos";
import { IconLivroFechado, IconPessoas, IconGlobo, IconPerfil } from "./Icons";
import { traduzir } from "../lib/i18n";

// ---------- Navegação inferior (celular) ----------
// Estante, Social, Em alta e Perfil, sem texto visível: os rótulos não
// cabiam lado a lado quando eram quatro. O nome de cada um continua
// existindo — só que só para quem usa leitor de tela (classe `sr-only`,
// não `display:none`).
//
// ---------- e voltaram a ser quatro ----------
// Foram quatro (com o Feed), caíram para três quando ele saiu, e são
// quatro de novo com "Em alta". O que o comentário antigo dizia não
// caber era o RÓTULO VISÍVEL, e ele já está escondido desde então — o
// `.bnav-item` é `flex: 1`, então cada ícone toma um quarto da largura
// sem nenhuma mudança de folha.
//
// "Em alta" não é aba do social porque não é sobre os seus amigos: é
// sobre o app inteiro. Estava lá por um dia, e a fileira do social
// sugeria que o número dela era sobre eles.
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
        className={`bnav-item ${secao === "alta" ? "ativo" : ""}`}
        data-nav="alta"
        onClick={() => setSecao("alta")}
      >
        <span className="bnav-ico">
          <IconGlobo />
        </span>
        {/* `IconGlobo`, e não uma chama: a chama já quer dizer SEQUÊNCIA
            DE LEITURA neste app (Masthead, StreakBar, RailNav), e um
            mesmo desenho com dois significados é pior que um sem graça.
            O globo diz o que a lista é — o app inteiro. */}
        <span className="bnav-txt sr-only">{t("Em alta")}</span>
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
