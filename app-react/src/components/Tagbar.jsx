import { useState } from "react";
import { useCampos } from "../store/useCampos";
import { contarFiltros } from "../lib/filtros";
import { IconEtiqueta } from "./Icons";
import { escrever, ler } from "../lib/armazenamento";

// ---------- Barra de tags e filtros combinados ----------
// Dá pra marcar várias tags ao mesmo tempo e escolher se a obra precisa
// ter TODAS (E) ou pelo menos UMA (OU).
export default function Tagbar() {
  const {
    obras,
    tagsAtivas,
    alternarTag,
    modoTag,
    setModoTag,
    notaMin,
    setNotaMin,
    limparFiltros,
    filtroTipo,
    busca,
  } = useCampos(
    "obras",
    "tagsAtivas",
    "alternarTag",
    "modoTag",
    "setModoTag",
    "notaMin",
    "setNotaMin",
    "limparFiltros",
    "filtroTipo",
    "busca"
  );

  const [aberta, setAberta] = useState(ler("estante:tags-abertas") === "1");
  const todas = [...new Set(obras.flatMap((o) => o.tags || []))].sort((a, b) => a.localeCompare(b));
  const ativos = contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca });

  if (!todas.length && !ativos) return null;

  const alternarPainel = () => {
    const nova = !aberta;
    setAberta(nova);
    escrever("estante:tags-abertas", nova ? "1" : "0");
  };

  return (
    <div className="tagbar" id="tagbar">
      {todas.length > 0 && (
        <button type="button" className="tagchip tagchip-toggle" onClick={alternarPainel}>
          {aberta ? (
            "▴ Ocultar filtros"
          ) : (
            <>
              <IconEtiqueta /> Filtros ({todas.length} tags)
            </>
          )}
        </button>
      )}

      {/* tags escolhidas continuam visíveis mesmo com o painel fechado */}
      {!aberta &&
        tagsAtivas.map((t) => (
          <button
            key={t}
            className="tagchip on"
            onClick={() => alternarTag(t)}
            title="Remover do filtro"
          >
            #{t} ✕
          </button>
        ))}

      {aberta && (
        <>
          {todas.map((t) => (
            <button
              key={t}
              className={`tagchip ${tagsAtivas.includes(t) ? "on" : ""}`}
              onClick={() => alternarTag(t)}
            >
              #{t}
            </button>
          ))}

          {tagsAtivas.length > 1 && (
            <button
              type="button"
              className="tagchip tagchip-modo"
              onClick={() => setModoTag(modoTag === "e" ? "ou" : "e")}
              title="Alternar entre exigir todas as tags ou qualquer uma"
            >
              {modoTag === "e" ? "⋂ todas as tags" : "⋃ qualquer tag"}
            </button>
          )}

          <select
            className="sort-select"
            value={notaMin}
            onChange={(e) => setNotaMin(e.target.value)}
            title="Filtrar por nota mínima"
            aria-label="Nota mínima"
          >
            <option value="0">Qualquer nota</option>
            {[6, 7, 8, 9, 10].map((n) => (
              <option value={n} key={n}>
                ★ {n}+
              </option>
            ))}
          </select>
        </>
      )}

      {ativos > 0 && (
        <button type="button" className="tagchip tagchip-limpar" onClick={limparFiltros}>
          ✕ limpar {ativos} filtro{ativos > 1 ? "s" : ""}
        </button>
      )}
    </div>
  );
}
