import { useEffect, useMemo, useRef } from "react";
import { useCampos } from "../store/useCampos";
import { ABAS } from "../lib/helpers";
import { estaArquivada } from "../lib/arquivo";
import { prefereMenosMovimento } from "../lib/media";

// ---------- Abas da estante ----------
export default function Tabs() {
  const { aba, setAba, obras, secao, setSecao, mostrarArquivadas } = useCampos(
    "aba",
    "setAba",
    "obras",
    "secao",
    "setSecao",
    "mostrarArquivadas"
  );

  // Contava a lista crua, com as arquivadas dentro: "TODOS 7" em cima de
  // uma lista de 6, e "LENDO 3" mostrando 2. Aqui conta o mesmo conjunto
  // que a lista desenha — inclusive quando se está vendo o arquivo.
  const contaveis = useMemo(
    () => obras.filter((o) => (mostrarArquivadas ? estaArquivada(o) : !estaArquivada(o))),
    [obras, mostrarArquivadas]
  );

  const contar = (id) => {
    if (id === "todos") return contaveis.length;
    if (id === "favoritos") return contaveis.filter((o) => o.favorite).length;
    return contaveis.filter((o) => o.status === id).length;
  };

  // ---------- a aba escolhida precisa estar VISÍVEL ----------
  // A fileira rola de lado e, num celular de 360px, só três das seis
  // abas cabem. Como a aba fica guardada no localStorage, abrir o app
  // em "Em pausa" ou "Favoritos" mostrava a fileira no começo, sem
  // nenhuma aba marcada na tela — a lista vinha filtrada e nada dizia
  // por quê.
  //
  // `block: "nearest"` importa: a fileira é sticky no topo, e sem isso o
  // scrollIntoView arrastaria a PÁGINA junto.
  const fileira = useRef(null);
  useEffect(() => {
    const ativa = fileira.current && fileira.current.querySelector(".tab.active");
    if (!ativa || typeof ativa.scrollIntoView !== "function") return;
    ativa.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: prefereMenosMovimento() ? "auto" : "smooth",
    });
  }, [aba, secao]);

  // A fileira promete um painel para o leitor de tela: aria-controls
  // aponta para a lista de obras, que agora se identifica como tabpanel
  // (em Estante.jsx). Sem isso, o anúncio era "aba 1 de 5" e nada mais —
  // a pessoa não tinha como saber o que a aba controla.
  return (
    <div className="tabs" role="tablist" aria-label="Filtrar a estante" ref={fileira}>
      {ABAS.map((t) => (
        <button
          key={t.id}
          className={`tab ${secao === "lib" && aba === t.id ? "active" : ""}`}
          role="tab"
          aria-selected={secao === "lib" && aba === t.id}
          aria-controls="lista-obras"
          id={`aba-${t.id}`}
          data-tab={t.id}
          onClick={() => {
            if (secao !== "lib") setSecao("lib");
            setAba(t.id);
          }}
        >
          {t.label}
          <span className="count">{contar(t.id)}</span>
        </button>
      ))}
    </div>
  );
}
