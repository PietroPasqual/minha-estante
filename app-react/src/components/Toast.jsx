import { useStore } from "../store/useStore";

// ---------- Aviso flutuante (com Desfazer opcional) ----------
export default function Toast() {
  // seletor: o aviso vive na raiz do app e não precisa acordar com o
  // resto do estado
  const toast = useStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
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
