import { useState } from "react";
import { buscarSugestoes } from "../../services/capitulosService";
import "./escolher-capa.css";

// Quantas capas o seletor mostra. Quatro cabem numa fileira de celular
// do tamanho de uma capa de card, e escolher entre quatro é rápido.
const QUANTAS = 4;

// ---------- escolher a capa entre as encontradas ----------
// O 🔎 trazia UMA capa, a primeira que a busca achava: às vezes a edição
// errada, a temporada errada, ou só a menos bonita. Aqui a mesma busca
// de sugestões do campo Nome (que já devolve várias obras com capa)
// vira uma fileira de miniaturas para a pessoa escolher a dela.
export default function EscolherCapa({ nome, tipo, atual, aoEscolher }) {
  const [estado, setEstado] = useState({ fase: "fechado", capas: [] });

  const procurar = async () => {
    if (!nome.trim()) {
      setEstado({ fase: "sem-nome", capas: [] });
      return;
    }
    setEstado({ fase: "buscando", capas: [] });
    try {
      const lista = await buscarSugestoes(nome.trim(), tipo, 8);
      const capas = [...new Set((lista || []).map((s) => s.capa).filter(Boolean))].slice(
        0,
        QUANTAS
      );
      setEstado({ fase: capas.length ? "aberto" : "nada", capas });
    } catch {
      setEstado({ fase: "nada", capas: [] });
    }
  };

  return (
    <div className="escolher-capa">
      <button
        type="button"
        className="btn-fetch"
        onClick={procurar}
        disabled={estado.fase === "buscando"}
      >
        {estado.fase === "buscando" ? "Procurando capas…" : "Escolher entre capas encontradas"}
      </button>
      {estado.fase === "sem-nome" && <p className="fetch-hint">Digite o nome primeiro.</p>}
      {estado.fase === "nada" && (
        <p className="fetch-hint">
          Não achei capas para esse nome. Envie uma imagem ou cole a URL.
        </p>
      )}
      {estado.fase === "aberto" && (
        <div className="escolher-capa-grade" role="group" aria-label="Capas encontradas">
          {estado.capas.map((url, i) => (
            <button
              type="button"
              key={url}
              className={`escolher-capa-op ${url === atual ? "on" : ""}`}
              onClick={() => aoEscolher(url)}
              aria-pressed={url === atual}
              aria-label={`Usar a capa ${i + 1}`}
            >
              <img src={url} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
