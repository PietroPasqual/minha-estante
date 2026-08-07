import { useStore } from "../../store/useStore";
import Trilha from "./Trilha";
import Conversas from "../chat/Conversas";
import FeedCard from "./FeedCard";
import AmigosBar from "../../components/AmigosBar";
import { IconTrofeu } from "../../components/Icons";

// ---------- Área Social ----------
// As abas ficam em TabsSocial (sempre visíveis); aqui só o conteúdo.
export default function Social() {
  const abaSocial = useStore((s) => s.abaSocial);
  const abrirRanking = useStore((s) => s.abrirRanking);

  // O feed é o que os amigos andaram fazendo, então mora aqui e não no
  // Perfil, onde estava no FIM da página — depois de rolar a lista
  // inteira de amigos. Vem antes do fallback de propósito: qualquer
  // valor desconhecido continua caindo em Amigos, como sempre.
  if (abaSocial === "feed") return <FeedCard />;

  // Trilha é a única outra tela; qualquer outro valor cai em Amigos, que
  // é a tela de duas colunas (gente à esquerda, conversa ou convites no
  // meio) e ocupa a largura toda — a barra de amigos e o botão de
  // ranking só atrapalhariam ali.
  if (abaSocial !== "trilha") return <Conversas />;

  return (
    <>
      <AmigosBar />
      <button className="add-btn" onClick={abrirRanking}>
        <IconTrofeu /> Ver ranking
      </button>
      <Trilha />
    </>
  );
}
