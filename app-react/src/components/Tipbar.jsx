import { useState } from "react";
import { DICAS } from "../lib/guia";
import { IconLampada } from "./Icons";
import { escrever, ler } from "../lib/armazenamento";

// ---------- Dica rotativa ----------
// Sorteia uma dica por sessão; dá pra desligar de vez.
export default function Tipbar() {
  const [oculta, setOculta] = useState(ler("estante:dicas-off") === "1");
  const [dica] = useState(() => DICAS[Math.floor(Math.random() * DICAS.length)]);

  if (oculta) return null;

  return (
    <div className="tipbar">
      <span>
        <IconLampada /> {dica}
      </span>
      <button
        type="button"
        className="tagchip"
        onClick={() => {
          escrever("estante:dicas-off", "1");
          setOculta(true);
        }}
        title="Não mostrar mais dicas"
      >
        ✕
      </button>
    </div>
  );
}
