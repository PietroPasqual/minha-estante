import { useStore } from "../../../store/useStore";
import { posicaoDoModulo } from "../modulos";

// Os mesmos nomes das famílias do "Arrumar o perfil".
const FAMILIA = { identidade: "Você", acervo: "Acervo" };

// ---------- o selo ao lado do título de um cartão de vitrine ----------
// "Lendo agora", "Obra da vez" e companhia se configuram aqui e se
// escondem no "Arrumar o perfil" — dois lugares no mesmo painel. O selo
// diz o estado do outro lugar sem mandar a pessoa até lá; e quando o
// bloco está escondido, um toque leva ao modal para religá-lo.
export default function SeloDoModulo({ id }) {
  const ordem = useStore((s) => s.perfil && s.perfil.ordem_modulos);
  const abrirOrdemModulos = useStore((s) => s.abrirOrdemModulos);
  const p = posicaoDoModulo(ordem, id);
  if (!p) return null;
  if (!p.visivel) {
    return (
      <button type="button" className="link-btn selo-modulo escondido" onClick={abrirOrdemModulos}>
        Escondido no perfil — mostrar
      </button>
    );
  }
  return (
    <span className="label-hint selo-modulo">
      Visível · {p.posicao}º bloco em {FAMILIA[p.familia]}
    </span>
  );
}
