import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store/useStore";
import { Tile } from "../features/estante/Estante";
import { estaArquivada } from "../lib/arquivo";
import DemoAnuncio from "./DemoAnuncio";

// Reutiliza o Tile real. A única mudança no arquivo de origem é exportar sua função.
function CapaReal({ obra, l, a }) {
  const el = useRef(null),
    [altura, setAltura] = useState(440);
  useLayoutEffect(() => {
    const node = el.current;
    // Mede sem transform para não aplicar a escala duas vezes.
    const medirLocal = () => {
      if (node) setAltura(node.offsetHeight || 440);
    };
    medirLocal();
    const ro = new ResizeObserver(medirLocal);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  const k = Math.min(l / 240, a / altura);
  return (
    <div style={{ width: l, height: a, position: "relative" }}>
      <div
        style={{
          position: "absolute",
          left: (l - 240 * k) / 2,
          top: (a - altura * k) / 2,
          width: 240,
          transform: `scale(${k})`,
          transformOrigin: "0 0",
        }}
      >
        <div ref={el}>
          <Tile obra={obra.original} />
        </div>
      </div>
    </div>
  );
}
export default function DemoAnuncioEstanty() {
  const obras = useStore((s) => s.obras),
    meta = useStore((s) => s.meta),
    carregando = useStore((s) => s.carregando);
  const visiveis = useMemo(() => obras.filter((o) => !estaArquivada(o)), [obras]);
  if (carregando) return <div className="loading mono">preparando demonstração…</div>;
  return (
    <DemoAnuncio
      obras={visiveis}
      Capa={CapaReal}
      metaTotal={meta.alvo}
      metaInicial={meta.lidos}
      simularAvanco
    />
  );
}
