import { useStore } from "../../store/useStore";
import { IconLapis } from "../../components/Icons";

// ---------- ✎ Trocar: do Perfil direto ao controle ----------
// Trocar a obra em destaque era: subir até as abas, abrir Configurações,
// abrir Aparência, rolar até o fim. Este botão faz os quatro passos e
// pousa no controle daquele bloco (`abrirConfigEm` + `irAoCampo`).
//
// Só o DONO o vê: quem chama só o passa no próprio Perfil, nunca no
// PerfilAmigo nem na estante pública.
export default function BotaoEditar({ campo, rotulo }) {
  const abrirConfigEm = useStore((s) => s.abrirConfigEm);
  return (
    <button
      type="button"
      className="link-btn editar-modulo"
      onClick={() => abrirConfigEm("aparencia", campo)}
      aria-label={rotulo}
    >
      <IconLapis aria-hidden="true" /> Trocar
    </button>
  );
}
