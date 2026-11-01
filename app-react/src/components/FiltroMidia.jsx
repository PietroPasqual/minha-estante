import { useMemo } from "react";
import { useStore } from "../store/useStore";
import { GRUPOS_DE_MIDIA } from "../lib/filtros";
import Segmentado from "./Segmentado";

const OPCOES = [
  { id: "", rotulo: "Tudo" },
  { id: "leitura", rotulo: "Ler" },
  { id: "video", rotulo: "Assistir" },
];

// ---------- Tudo / Ler / Assistir, na superfície ----------
// O filtro de mídia mora no painel de Filtros, a dois toques. Para quem
// mistura mangá com série e filme, separar "o que eu leio" de "o que eu
// assisto" é tão frequente quanto trocar de status. Só aparece quando a
// estante tem as DUAS coisas: numa estante só de mangá ele não separa
// nada.
//
// Um tipo específico escolhido no painel (ex.: só Anime) não é nenhuma
// das três opções; aí o seletor some, para não mostrar "Tudo" marcado
// sobre uma estante filtrada.
export default function FiltroMidia() {
  const obras = useStore((s) => s.obras);
  const filtroTipo = useStore((s) => s.filtroTipo);
  const setFiltroTipo = useStore((s) => s.setFiltroTipo);
  const misturada = useMemo(() => {
    const tipos = new Set(obras.map((o) => o.tipo || "manga"));
    const tem = (g) => GRUPOS_DE_MIDIA[g].some((t) => tipos.has(t));
    return tem("leitura") && tem("video");
  }, [obras]);

  if (!misturada || !OPCOES.some((o) => o.id === filtroTipo)) return null;
  return (
    <Segmentado
      opcoes={OPCOES}
      valor={filtroTipo}
      onChange={setFiltroTipo}
      rotulo="Mostrar o que se lê, o que se assiste ou tudo"
      className="filtro-midia"
    />
  );
}
