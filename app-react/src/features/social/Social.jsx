import { useStore } from "../../store/useStore";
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

  // A aba Amigos é a tela de duas colunas (gente à esquerda, conversa ou
  // convites no meio). Ocupa a largura toda: a barra de amigos e o botão
  // de ranking só atrapalhariam ali.
  if (abaSocial === "amigos") return <Conversas />;

  return (
    <>
      <AmigosBar />
      <button className="add-btn" onClick={abrirRanking}><IconTrofeu /> Ver ranking</button>
      {abaSocial === "trilha" ? <Trilha /> : <Grupos />}
    </>
  );
}
