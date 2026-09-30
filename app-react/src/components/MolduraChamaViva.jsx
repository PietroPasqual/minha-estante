import { useRef } from "react";
import { CHAMA, desenharFogo } from "../lib/molduraViva";
import { useLacoDeMoldura } from "../hooks/useLacoDeMoldura";

// ---------- A Chama viva: fogo desenhado num canvas ----------
// A moldura Chama imita a "Fire" da loja de pontos da Steam (Don't Starve
// Together): fogo de desenho animado em volta da foto, que SOBE sem
// parar — nos lados um tubo serpenteando com contas, no alto e embaixo
// línguas e bulbos que se soltam e somem subindo, em lua crescente —, com
// a beirada vermelho-laranja, o corpo laranja e lentes amarelas onde ele
// engrossa. O desenho é o de lib/molduraViva.js (ver lá), com a receita
// CHAMA.
//
// O `MolduraArte` só monta este componente na moldura VIVA (o avatar do
// perfil, o de um amigo, a amostra escolhida nas Configurações) e nunca
// para quem pediu menos movimento; nos avatares pequenos fica o SVG
// parado, com o mesmo desenho.

// no módulo, e não no componente: o laço pede uma função estável
const criarChama = (canvas) => desenharFogo(canvas, CHAMA);

export default function MolduraChamaViva() {
  const ref = useRef(null);
  useLacoDeMoldura(ref, criarChama);
  return (
    <canvas
      ref={ref}
      className="moldura-arte moldura-viva"
      data-moldura="chama"
      aria-hidden="true"
      // o canvas não estica sozinho com `inset` (ele tem tamanho próprio),
      // então a medida de 150% da foto vai escrita
      style={{ width: "150%", height: "150%" }}
    />
  );
}
