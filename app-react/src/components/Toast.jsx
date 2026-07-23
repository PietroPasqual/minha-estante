import { useStore } from "../store/useStore";

// ---------- Aviso flutuante (com Desfazer opcional) ----------
export default function Toast() {
  const { toast } = useStore();
  if (!toast) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{toast.msg}</span>
      {toast.desfazer && (
        <button className="toast-desfazer" onClick={toast.desfazer}>Desfazer</button>
      )}
    </div>
  );
}
