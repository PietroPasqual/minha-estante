import { useEffect } from "react";
import { useStore } from "../store/useStore";

// ---------- avisar no Perfil quando há depoimento para aprovar ----------
// O aviso morava só na aba "Pendentes (n)" dentro do próprio bloco de
// depoimentos — e ninguém abre o próprio perfil todo dia procurando
// moderação. Um amigo escrevia algo carinhoso e ficava semanas no vácuo.
//
// A conta sai uma vez por sessão e de novo quando um depoimento é
// moderado (`depoimentosVersao`). O serviço vem sob demanda: a abertura
// do app não paga por ele.
export function useDepoimentosPendentes() {
  const userId = useStore((s) => s.user && s.user.id);
  const versao = useStore((s) => s.depoimentosVersao);

  useEffect(() => {
    if (!userId) return;
    let vivo = true;
    import("../services/depoimentoService")
      .then((s) => s.pendentesDe(userId))
      .then((n) => vivo && useStore.setState({ depoimentosPendentes: n }))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [userId, versao]);
}
