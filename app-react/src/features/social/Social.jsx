import { useStore } from "../../store/useStore";
import Amigos from "./Amigos";
import Grupos from "./Grupos";
import Trilha from "./Trilha";
import AmigosBar from "../../components/AmigosBar";

// ---------- Área Social ----------
// As abas ficam em TabsSocial (sempre visíveis); aqui só o conteúdo.
export default function Social() {
  const abaSocial = useStore((s) => s.abaSocial);
  const abrirRanking = useStore((s) => s.abrirRanking);

  return (
    <>
      <AmigosBar />
      <button className="add-btn" onClick={abrirRanking}>🏆 Ver ranking</button>
      {abaSocial === "grupos" ? <Grupos /> : abaSocial === "trilha" ? <Trilha /> : <Amigos />}
    </>
  );
}
