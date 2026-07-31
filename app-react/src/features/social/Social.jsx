import { useStore } from "../../store/useStore";
import Amigos from "./Amigos";
import Grupos from "./Grupos";
import Trilha from "./Trilha";
import Conversas from "../chat/Conversas";
import AmigosBar from "../../components/AmigosBar";
import { IconTrofeu } from "../../components/Icons";

// ---------- Área Social ----------
// As abas ficam em TabsSocial (sempre visíveis); aqui só o conteúdo.
export default function Social() {
  const abaSocial = useStore((s) => s.abaSocial);
  const abrirRanking = useStore((s) => s.abrirRanking);

  // a aba de conversas é uma tela cheia de duas colunas: a barra de
  // amigos e o botão de ranking só atrapalhariam ali
  if (abaSocial === "chat") return <Conversas />;

  return (
    <>
      {/* na aba Amigos a lista abaixo já mostra todo mundo, com mais
          detalhe — a barra aqui só ajudaria em Grupos/Trilha */}
      {abaSocial !== "amigos" && <AmigosBar />}
      <button className="add-btn" onClick={abrirRanking}><IconTrofeu /> Ver ranking</button>
      {abaSocial === "grupos" ? <Grupos /> : abaSocial === "trilha" ? <Trilha /> : <Amigos />}
    </>
  );
}
