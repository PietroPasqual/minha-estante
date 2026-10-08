import { useStore } from "../store/useStore";

// A gravação e a animação podem retirar a obra da aba de status.
// Preserva outro controle que a pessoa já tenha focado enquanto isso.
export function focarAbaAposProgresso(id, origem) {
  setTimeout(() => {
    const { aba, obras } = useStore.getState();
    if (
      aba !== "todos" &&
      aba !== "favoritos" &&
      obras.find((o) => o.id === id)?.status !== aba &&
      (document.activeElement === document.body || origem?.contains(document.activeElement))
    )
      document.getElementById(`aba-${aba}`)?.focus();
  }, 0);
}
