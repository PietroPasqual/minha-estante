import { useMemo } from "react";
import { useStore } from "../store/useStore";
import { filtrarObras, criteriosDaEstante } from "../lib/filtros";
import { chaveDoContexto, ordemEstavel } from "../lib/ordem-estavel";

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

  return useMemo(() => {
    const criterios = criteriosDaEstante({
      aba,
      busca,
      filtroTipo,
      tagsAtivas,
      modoTag,
      notaMin,
      ordem,
      mostrarArquivadas,
    });
    // ---------- e a ordem passa por um congelador ----------
    // `filtrarObras` responde "qual é a ordem certa AGORA". Marcar um
    // capítulo muda essa resposta na hora, e a obra saltava para o topo
    // com o dedo ainda em cima dela. O `ordemEstavel` guarda a ordem em
    // que a lista foi montada e a mantém enquanto o conjunto e o
    // contexto forem os mesmos — o cabeçalho dele explica quando ela é
    // descartada. Fica AQUI, e não dentro do `filtrarObras`, porque
    // aquele é uma função pura que outras telas (a estante pública, a
    // do amigo) chamam sem nada disso.
    return ordemEstavel(filtrarObras(obras, criterios), chaveDoContexto(criterios));
  }, [obras, aba, busca, filtroTipo, tagsAtivas, modoTag, notaMin, ordem, mostrarArquivadas]);
}
