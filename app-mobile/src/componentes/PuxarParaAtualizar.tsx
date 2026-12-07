import { useCallback, useRef, useState } from "react";
import { RefreshControl } from "react-native";

import { useTema } from "@/design/tema";
import { registrar } from "@/seguranca/logger";

// ---------- puxar a lista para baixo ----------
// O reflexo do celular para "veja se tem novidade": sincroniza (a fila sobe,
// o servidor desce) e relê o que a tela mostra. Um puxão enquanto o anterior
// ainda corre não dispara outro.
// TESTE: desligado para isolar a causa das telas quebradas (Estante, Home, Descobrir).
export const PUXAR_LIGADO = false;

export function usePuxarParaAtualizar(acao: () => Promise<void>) {
  const [atualizando, setAtualizando] = useState(false);
  const emCurso = useRef(false);
  const aoPuxar = useCallback(async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setAtualizando(true);
    try {
      await acao();
    } catch (erro) {
      // Sem rede ou o servidor fora: a tela segue com o que é do aparelho.
      registrar.aviso("o puxar para atualizar não terminou", erro);
    } finally {
      emCurso.current = false;
      setAtualizando(false);
    }
  }, [acao]);
  return { atualizando, aoPuxar };
}

export function ControleDeAtualizar({
  atualizando,
  aoPuxar,
}: {
  atualizando: boolean;
  aoPuxar: () => void;
}) {
  const { cor } = useTema();
  return (
    <RefreshControl
      refreshing={atualizando}
      onRefresh={aoPuxar}
      tintColor={cor.ink}
      colors={[cor.red]}
      progressBackgroundColor={cor.surface}
    />
  );
}
