import { useState } from "react";
import { DICAS } from "../lib/guia";
import { IconLampada } from "./Icons";
import { escrever, ler } from "../lib/armazenamento";

// ---------- Dica rotativa ----------
// Sorteia uma dica por sessão; dá pra desligar de vez.
//
// O "›" passa para a seguinte. Antes o único gesto era o ✕, e ele
// desligava TODAS as dicas para sempre: quem só não queria aquela dica
// (porque já sabia, ou porque não servia) perdia as outras quarenta.
export default function Tipbar() {
  const [oculta, setOculta] = useState(ler("estante:dicas-off") === "1");
  const [indice, setIndice] = useState(() => Math.floor(Math.random() * DICAS.length));
  const dica = DICAS[indice];

  if (oculta) return null;

  return (
    <div className="tipbar">
      <span>
        <IconLampada /> {dica}
      </span>
      <button
        type="button"
        className="tagchip"
        onClick={() => setIndice((i) => (i + 1) % DICAS.length)}
        title="Próxima dica"
        aria-label="Próxima dica"
      >
        ›
      </button>
      <button
        type="button"
        className="tagchip"
        onClick={() => {
          escrever("estante:dicas-off", "1");
          setOculta(true);
        }}
        title="Não mostrar mais dicas"
        aria-label="Não mostrar mais dicas"
      >
        ✕
      </button>
    </div>
  );
}
