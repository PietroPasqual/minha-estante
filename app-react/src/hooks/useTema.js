import { useSyncExternalStore } from "react";
import { EVENTO_TEMA, preferenciaTema, temaAtual } from "../lib/helpers";

// ---------- o tema, para quem precisa MOSTRAR qual é ----------
// O tema mora no `<html>` e no armazenamento, fora da loja, e muda sem
// avisar componente nenhum — o CSS não precisa de aviso. Quem escreve o
// nome dele na tela (o resumo do índice de Configurações, ao lado do
// painel de Aparência no computador) precisa: assina o evento que
// `aplicarTema` dispara e a troca de modo do aparelho.
const assinar = (avisar) => {
  window.addEventListener(EVENTO_TEMA, avisar);
  const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
  mq?.addEventListener?.("change", avisar);
  return () => {
    window.removeEventListener(EVENTO_TEMA, avisar);
    mq?.removeEventListener?.("change", avisar);
  };
};

// Uma string, e não um objeto: `useSyncExternalStore` compara por
// identidade, e um objeto novo a cada leitura redesenharia para sempre.
const ler = () => `${preferenciaTema()}:${temaAtual()}`;

/** @returns {{ preferencia: "light" | "dark" | "sistema", efetivo: "light" | "dark" }} */
export function useTema() {
  const [preferencia, efetivo] = useSyncExternalStore(assinar, ler, ler).split(":");
  return { preferencia, efetivo };
}
