import { combinaComBusca, type ObraFiltravel } from "@/nucleo/filtros";

// ---------- "o que você vai ler?" (EscolherObraFoco.jsx da web) ----------
// "Lendo" primeiro, e as outras obras vivas (Fila, Pausadas, Dropadas) depois,
// para quem tem tudo na Fila não ver uma lista vazia. As finalizadas ficam
// fora. A ordem dentro de cada grupo é a que `listar` já entrega (Recentes).
//
// Sem busca, o teto é o da web (12): uma escolha de um toque, não uma
// rolagem de 140 cards. Com busca, o teto cai: quem digitou um nome quer
// achá-lo, esteja a obra onde estiver — inclusive entre as finalizadas, que é
// o caso de quem vai reler.
export const TETO_DA_MESA = 12;

export function obrasParaFoco<T extends ObraFiltravel>(obras: readonly T[], busca = ""): T[] {
  if (busca.trim()) {
    const achadas = obras.filter((o) => combinaComBusca(o, busca));
    const vivas = achadas.filter((o) => o.status !== "finalizado");
    const lendo = vivas.filter((o) => o.status === "lendo");
    const resto = vivas.filter((o) => o.status !== "lendo");
    return [...lendo, ...resto, ...achadas.filter((o) => o.status === "finalizado")];
  }
  const vivas = obras.filter((o) => o.status !== "finalizado");
  const lendo = vivas.filter((o) => o.status === "lendo");
  const resto = vivas.filter((o) => o.status !== "lendo");
  return [...lendo, ...resto].slice(0, TETO_DA_MESA);
}
