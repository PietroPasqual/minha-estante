import { useStore } from "../../store/useStore";
import Amigos from "./Amigos";
import Grupos from "./Grupos";
import Trilha from "./Trilha";

// ---------- Área Social ----------
// As abas ficam em TabsSocial (sempre visíveis); aqui só o conteúdo.
export default function Social() {
  const abaSocial = useStore((s) => s.abaSocial);

  if (abaSocial === "grupos") return <Grupos />;
  if (abaSocial === "trilha") return <Trilha />;
  return <Amigos />;
}
