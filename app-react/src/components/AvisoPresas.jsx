import { useState } from "react";
import { useStore } from "../store/useStore";

// ---------- a alteração feita sem conexão que o servidor recusou ----------
// Ela ia para a quarentena da fila em silêncio, e a mudança sumia na
// recarga seguinte sem ninguém saber por quê (item 42 do PENDENTE). Aqui
// ela vira um aviso com as duas saídas possíveis. Descartar pede um
// segundo toque: é alteração de gente, e a fila só a apaga com
// consentimento (ver o cabeçalho da quarentena em lib/fila.js).
export default function AvisoPresas() {
  const presas = useStore((s) => s.presasNaFila);
  const tentarPresasDeNovo = useStore((s) => s.tentarPresasDeNovo);
  const descartarPresas = useStore((s) => s.descartarPresas);
  const [confirmando, setConfirmando] = useState(false);

  if (!presas) return null;
  return (
    <div className="tipbar aviso-presas" role="alert">
      <span>
        {presas === 1
          ? "1 alteração feita sem conexão não pôde ser enviada."
          : `${presas} alterações feitas sem conexão não puderam ser enviadas.`}
      </span>
      <button type="button" className="tagchip" onClick={tentarPresasDeNovo}>
        Tentar de novo
      </button>
      <button
        type="button"
        className="tagchip"
        onClick={() => (confirmando ? descartarPresas() : setConfirmando(true))}
        onBlur={() => setConfirmando(false)}
      >
        {confirmando ? "Confirmar descarte" : "Descartar"}
      </button>
    </div>
  );
}
