import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import { fmtChap, tipoDe } from "../../lib/helpers";

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];

// ---------- Roleta ----------
// Sorteia uma obra da fila "Começar". Faz um suspense curto trocando
// nomes antes de revelar — a não ser que o aparelho peça menos animação.
export default function RoletaModal() {
  const { obras, fecharRoleta, setAba } = useStore();

  const fila = useMemo(() => obras.filter((o) => o.status === "comecar"), [obras]);
  const [escolhida, setEscolhida] = useState(null);
  const [girando, setGirando] = useState(true);
  const [previa, setPrevia] = useState(null);

  useEffect(() => {
    if (!fila.length) { setGirando(false); return; }

    const reduzMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revelar = () => { setEscolhida(sortear(fila)); setGirando(false); };

    if (reduzMovimento || fila.length === 1) { revelar(); return; }

    const t = setInterval(() => setPrevia(sortear(fila)), 90);
    const fim = setTimeout(() => { clearInterval(t); revelar(); }, 900);
    return () => { clearInterval(t); clearTimeout(fim); };
  }, [fila]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && fecharRoleta();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fecharRoleta]);

  const mostrada = escolhida || previa;

  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && fecharRoleta()}>
      <div className="modal roll-modal" role="dialog" aria-modal="true" aria-label="Sorteio de leitura">
        <h2 className="display">🎲 O destino escolheu:</h2>

        {!fila.length ? (
          <p className="con-vazio">
            Sua fila "Começar" está vazia. Marque algumas obras como <strong>Começar</strong> para
            sortear entre elas.
          </p>
        ) : (
          <div>
            {mostrada?.cover_url
              ? <img className="roll-cover" src={mostrada.cover_url} alt="" />
              : <div className="roll-cover cover-ph display">{(mostrada?.name || "?")[0].toUpperCase()}</div>}
            <div className={`roll-name display ${girando ? "girando" : ""}`}>{mostrada?.name}</div>
            {escolhida && (
              <div className="roll-meta mono">
                {tipoDe(escolhida).label} · cap. {fmtChap(escolhida.chapter)}
                {escolhida.last_chapter ? ` de ${fmtChap(escolhida.last_chapter)}` : ""}
              </div>
            )}
          </div>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={fecharRoleta}>Fechar</button>
          {fila.length > 1 && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => { setGirando(true); setTimeout(() => { setEscolhida(sortear(fila)); setGirando(false); }, 300); }}
            >
              Sortear de novo
            </button>
          )}
          {escolhida && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => { setAba("comecar"); fecharRoleta(); }}
            >
              Ver na estante
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
