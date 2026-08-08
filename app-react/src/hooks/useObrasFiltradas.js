import { useMemo } from "react";
import { useStore } from "../store/useStore";
import { filtrarObras } from "../lib/filtros";

// ---------- A lista que está na tela ----------
// A porta única para "o que o filtro deixou passar". Existe porque ela
// não existia: o cálculo morava DENTRO do `Estante`, e quem precisava do
// mesmo resultado do lado de fora derivava por conta própria — errado.
//
// Dois lugares faziam isso, e os dois chamavam `useObrasAtivas`, que só
// tira as arquivadas:
//
//  - o QUADRO (Kanban) ignorava filtro nenhum. Buscar "berserk" com o
//    quadro aberto não mudava nada na tela: os 140 cartões continuavam
//    lá. Nem a busca, nem o tipo, nem as tags, nem a aba chegavam.
//  - a CONTAGEM da barra dizia "142 obras" enquanto a lista logo abaixo
//    mostrava três. Com uma aba escolhida ela já mentia antes de
//    qualquer busca.
//
// É hook e não função do store pelo mesmo motivo do `useObrasAtivas`: o
// resultado precisa manter a referência entre renderizações, senão os
// `useMemo` que dependem dele recalculam sempre e a memoização dos cards
// para de valer.
export function useObrasFiltradas() {
  // Um seletor por campo, e não `useStore()` cru: assinar o estado
  // inteiro faria a estante recalcular a cada toast e a cada passo da
  // conferida de novidades.
  const obras = useStore((s) => s.obras);
  const aba = useStore((s) => s.aba);
  const busca = useStore((s) => s.busca);
  const filtroTipo = useStore((s) => s.filtroTipo);
  const tagsAtivas = useStore((s) => s.tagsAtivas);
  const modoTag = useStore((s) => s.modoTag);
  const notaMin = useStore((s) => s.notaMin);
  const ordem = useStore((s) => s.ordem);
  const mostrarArquivadas = useStore((s) => s.mostrarArquivadas);

  return useMemo(
    () =>
      filtrarObras(obras, {
        aba,
        busca,
        tipo: filtroTipo,
        tags: tagsAtivas,
        modoTag,
        notaMin,
        ordem,
        mostrarArquivadas,
      }),
    [obras, aba, busca, filtroTipo, tagsAtivas, modoTag, notaMin, ordem, mostrarArquivadas]
  );
}
