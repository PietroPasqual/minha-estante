import { useEffect, useRef } from "react";
import { ABAS } from "../../lib/helpers";

export default function AbasDemonstracao({ obras, valor, aoMudar }) {
  const fileira = useRef(null);
  useEffect(() => {
    fileira.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({
      inline: "nearest",
      block: "nearest",
    });
  }, [valor]);

  const noTeclado = (evento) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    const ponta = { Home: 0, End: ABAS.length - 1 }[evento.key];
    if (passo === undefined && ponta === undefined) return;
    evento.preventDefault();
    const atual = ABAS.findIndex((aba) => aba.id === valor);
    const alvo = ponta ?? (atual + passo + ABAS.length) % ABAS.length;
    aoMudar(ABAS[alvo].id);
    fileira.current?.querySelectorAll("button")[alvo]?.focus();
  };
  return (
    <div
      className="tabs demo-tabs"
      role="tablist"
      aria-label="Filtrar a demonstração"
      ref={fileira}
    >
      {ABAS.map(({ id, label }) => {
        const contagem = obras.filter(
          (obra) => id === "todos" || (id === "favoritos" ? obra.favorite : obra.status === id)
        ).length;
        return (
          <button
            type="button"
            key={id}
            className={`tab ${valor === id ? "active" : ""}`}
            data-tab={id}
            id={`demo-aba-${id}`}
            role="tab"
            aria-selected={valor === id}
            aria-controls="demo-lista"
            tabIndex={valor === id ? 0 : -1}
            onClick={() => aoMudar(id)}
            onKeyDown={noTeclado}
          >
            {label} <span className="count">{contagem}</span>
          </button>
        );
      })}
    </div>
  );
}
