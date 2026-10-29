import { useMemo, useState } from "react";
import { DICAS } from "../lib/guia";
import { useStore } from "../store/useStore";
import { dicasQueValem, contextoDa } from "../lib/dicasNoContexto";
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
  // Só o que muda a escolha das dicas: a visualização, a ordem e se há
  // obra na Fila. Assinar a estante inteira redesenharia a faixa a cada
  // capítulo marcado.
  const viewMode = useStore((s) => s.viewMode);
  const ordem = useStore((s) => s.ordem);
  const temFila = useStore((s) => s.obras.some((o) => o.status === "comecar"));
  const dicas = useMemo(
    () => dicasQueValem(DICAS, { viewMode, ordem, obras: temFila ? [{ status: "comecar" }] : [] }),
    [viewMode, ordem, temFila]
  );
  const [indice, setIndice] = useState(() => Math.floor(Math.random() * DICAS.length));
  const dica = dicas[indice % dicas.length];
  const acao = contextoDa(dica)?.acao;

  if (oculta) return null;

  return (
    <div className="tipbar">
      <span>
        <IconLampada /> {dica}
      </span>
      {acao && (
        <button type="button" className="tagchip" onClick={() => acao.fazer(useStore.getState())}>
          {acao.rotulo}
        </button>
      )}
      <button
        type="button"
        className="tagchip"
        onClick={() => setIndice((i) => (i + 1) % dicas.length)}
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
