import { useStore } from "../store/useStore";

// ---------- Aviso flutuante (com Desfazer opcional) ----------
export default function Toast() {
  // seletor: o aviso vive na raiz do app e não precisa acordar com o
  // resto do estado
  const toast = useStore((s) => s.toast);
  const pausarToast = useStore((s) => s.pausarToast);
  const retomarToast = useStore((s) => s.retomarToast);
  if (!toast) return null;
  // Só o aviso com ação e prazo mostra a barra de tempo: é onde a pessoa
  // precisa saber quanto resta para clicar. Pausa com mouse ou foco.
  const comPrazo = (toast.desfazer || toast.acao) && toast.ms != null;
  return (
    <div
      key={toast.id}
      className={`toast${comPrazo ? " com-prazo" : ""}`}
      style={comPrazo ? { "--toast-ms": `${toast.ms}ms` } : undefined}
      role="status"
      aria-live="polite"
      onMouseEnter={comPrazo ? pausarToast : undefined}
      onMouseLeave={comPrazo ? retomarToast : undefined}
      onFocus={comPrazo ? pausarToast : undefined}
      onBlur={comPrazo ? retomarToast : undefined}
    >
      <span>{toast.msg}</span>
      {toast.desfazer && (
        <button className="toast-desfazer" onClick={toast.desfazer}>
          Desfazer
        </button>
      )}
      {toast.acao && (
        <button className="toast-desfazer" onClick={toast.acao.onClick}>
          {toast.acao.label}
        </button>
      )}
    </div>
  );
}
