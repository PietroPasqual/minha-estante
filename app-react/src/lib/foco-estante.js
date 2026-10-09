import { useStore } from "../store/useStore";

// A gravação e a animação podem retirar a obra da aba de status ou favoritos.
// Preserva outro controle que a pessoa já tenha focado enquanto isso.
export function focarAbaAposMudanca(id, origem) {
  setTimeout(() => {
    const { aba, obras, pastaAberta } = useStore.getState();
    const obra = obras.find((o) => o.id === id);
    const saiu =
      !pastaAberta &&
      (aba === "favoritos" ? !obra?.favorite : aba !== "todos" && obra?.status !== aba);
    if (
      saiu &&
      (document.activeElement === document.body || origem?.contains(document.activeElement))
    )
      document.getElementById(`aba-${aba}`)?.focus();
  }, 0);
}
