import { useMemo } from "react";
import { useStore } from "../store/useStore";
import { montarTrilhas } from "../lib/trilha";
import { useObrasAtivas } from "./useObrasAtivas";

// ---------- Trilhas: obras em comum com os amigos ----------
// Um lugar só para a conta, porque agora quem precisa dela são dois: a
// aba Trilha e o número da aba lá em cima — que era um zero fixo no
// código e mostrava "0" com quatro trilhas na tela.
export function useTrilhas() {
  const obras = useObrasAtivas();
  const obrasAmigos = useStore((s) => s.obrasAmigos);
  const nomes = useStore((s) => s.nomes);

  const trilhas = useMemo(
    () => (obrasAmigos ? montarTrilhas(obras, obrasAmigos, nomes) : []),
    [obras, obrasAmigos, nomes]
  );

  // null = as estantes dos amigos ainda não chegaram
  return { trilhas, carregando: obrasAmigos === null };
}
