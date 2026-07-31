import { useShallow } from "zustand/react/shallow";
import { useStore } from "./useStore";

// ---------- Assinar só alguns campos da loja ----------
// `useStore()` sem seletor assina o estado INTEIRO: qualquer mudança —
// um toast, um capítulo marcado em outro card, o progresso da conferida
// de novidades — redesenha o componente. Escrever um seletor por campo
// resolve, mas fica um paredão de linhas em quem usa muitos campos.
//
//   const { aba, setAba, obras } = useCampos("aba", "setAba", "obras");
//
// Devolve um objeto novo a cada chamada, então a comparação é rasa: só
// redesenha quando um dos valores pedidos muda de verdade.
export function useCampos(...chaves) {
  return useStore(
    useShallow((s) => {
      const fatia = {};
      for (const k of chaves) fatia[k] = s[k];
      return fatia;
    })
  );
}
