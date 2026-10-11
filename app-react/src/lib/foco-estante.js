import { useStore } from "../store/useStore";

// Excluir, concluir ou desfavoritar podem retirar a obra da lista.
// Preserva outro controle que a pessoa já tenha focado enquanto isso.
export function focarAbaAposMudanca(id, origem) {
  setTimeout(() => {
    const { aba, obras, pastaAberta } = useStore.getState();
    const obra = obras.find((o) => o.id === id);
    const saiu =
      !obra ||
      (!pastaAberta &&
        (aba === "favoritos" ? !obra.favorite : aba !== "todos" && obra.status !== aba));
    if (
      saiu &&
      (document.activeElement === document.body || origem?.contains(document.activeElement))
    )
      document.getElementById(`aba-${aba}`)?.focus();
  }, 0);
}
