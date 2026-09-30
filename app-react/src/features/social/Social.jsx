import { useStore } from "../../store/useStore";
import Trilha from "./Trilha";
import Ranking from "./Ranking";
import Conversas from "../chat/Conversas";
import AmigosBar from "../../components/AmigosBar";
// O CSS do social viaja no pedaço do social: cada porta adiada da
// feature importa a folha, e o Vite a entrega uma vez só.
import "./social.css";

// ---------- Área Social ----------
// As abas ficam em TabsSocial (sempre visíveis); aqui só o conteúdo.
export default function Social() {
  const abaSocial = useStore((s) => s.abaSocial);

  // ---------- o Ranking virou aba, ao lado da Trilha ----------
  // Ele era um modal aberto pelo botão "Ver ranking" em cima da Trilha.
  // Agora é a terceira aba (pedido do dono, 30/09), e o botão saiu: a
  // fileira de abas já é a porta. Ver o cabeçalho do Ranking.jsx.
  //
  // Trilha e Ranking são as telas com a barra de amigos em cima; qualquer
  // valor desconhecido cai em Amigos, que é a tela de duas colunas (gente
  // à esquerda, conversa ou convites no meio) e ocupa a largura toda — a
  // barra de amigos só atrapalharia ali.
  if (abaSocial === "trilha" || abaSocial === "ranking") {
    return (
      <>
        <AmigosBar />
        {abaSocial === "trilha" ? <Trilha /> : <Ranking />}
      </>
    );
  }
  return <Conversas />;
}
