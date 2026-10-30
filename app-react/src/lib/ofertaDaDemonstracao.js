import { obrasDaDemonstracao, esquecerObrasDaDemonstracao } from "./demonstracaoGuardada";

// ---------- a oferta: perguntar, e não trazer sozinho ----------
// O aparelho pode ser compartilhado, e quem entra na PRÓPRIA conta não
// deve ganhar obras de uma demonstração que outra pessoa fez. A oferta
// vale UMA vez: a lista é esquecida assim que o aviso aparece, e quem
// não tocar em "Trazer" não é perguntado de novo a cada abertura.
export function oferecerObrasDaDemonstracao(store) {
  const guardadas = obrasDaDemonstracao();
  if (!guardadas.length) return;
  esquecerObrasDaDemonstracao();
  const n = guardadas.length;
  const { mostrarToast, fecharToast } = store.getState();
  mostrarToast(
    n === 1
      ? "Você montou 1 obra na demonstração. Trazer para a sua estante?"
      : `Você montou ${n} obras na demonstração. Trazer para a sua estante?`,
    null,
    15000,
    {
      label: "Trazer",
      onClick: () => {
        fecharToast();
        import("./trazerDemonstracao").then((m) => m.trazerObrasDaDemonstracao(guardadas, store));
      },
    }
  );
}
