import { useStore } from "../../store/useStore";
import Trilha from "./Trilha";
import EmAlta from "./EmAlta";
import Conversas from "../chat/Conversas";
import AmigosBar from "../../components/AmigosBar";
import { IconTrofeu } from "../../components/Icons";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

// ---------- Área Social ----------
// As abas ficam em TabsSocial (sempre visíveis); aqui só o conteúdo.
export default function Social() {
  const abaSocial = useStore((s) => s.abaSocial);
  const abrirRanking = useStore((s) => s.abrirRanking);

  // ---------- Em alta ----------
  // Sem `AmigosBar` e sem ranking, ao contrário da Trilha: os dois são
  // sobre os SEUS amigos, e esta lista é sobre o app inteiro. Pôr a
  // barra de amigos em cima dela sugeriria que o número é sobre eles.
  if (abaSocial === "alta") return <EmAlta />;

  // Trilha é a outra tela com barra; qualquer valor desconhecido cai em
  // Amigos, que é a tela de duas colunas (gente à esquerda, conversa ou
  // convites no meio) e ocupa a largura toda — a barra de amigos e o
  // botão de ranking só atrapalhariam ali.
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
