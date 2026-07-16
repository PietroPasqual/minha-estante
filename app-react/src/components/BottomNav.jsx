import { useStore } from "../store/useStore";

// ---------- Barra de navegação inferior (celular) ----------
// Estante / Social / Perfil. Só aparece no mobile (controlado via CSS).
export default function BottomNav({ onNovaObra, onPerfil }) {
  const { navSecao, setNavSecao, setTab } = useStore();

  const irPara = (secao) => {
    setNavSecao(secao);
    // ao trocar de seção, seleciona a primeira aba daquele grupo
    setTab(secao === "social" ? "amigos" : "todos");
  };

  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      <button
        className={`bnav-item ${navSecao === "lib" ? "ativo" : ""}`}
        onClick={() => irPara("lib")}
      >
        <span className="bnav-ico">📚</span>
        <span>Estante</span>
      </button>

      <button className="bnav-fab" onClick={onNovaObra} aria-label="Nova obra">
        +
      </button>

      <button
        className={`bnav-item ${navSecao === "social" ? "ativo" : ""}`}
        onClick={() => irPara("social")}
      >
        <span className="bnav-ico">👥</span>
        <span>Social</span>
      </button>

      <button className="bnav-item" onClick={onPerfil}>
        <span className="bnav-ico">⚙️</span>
        <span>Perfil</span>
      </button>
    </nav>
  );
}
