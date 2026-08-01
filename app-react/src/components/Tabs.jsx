import { useMemo } from "react";
import { useCampos } from "../store/useCampos";
import { ABAS } from "../lib/helpers";
import { estaArquivada } from "../lib/arquivo";

// ---------- Abas da estante ----------
export default function Tabs() {
  const { aba, setAba, obras, secao, setSecao, mostrarArquivadas } =
    useCampos("aba", "setAba", "obras", "secao", "setSecao", "mostrarArquivadas");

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

  // A fileira promete um painel para o leitor de tela: aria-controls
  // aponta para a lista de obras, que agora se identifica como tabpanel
  // (em Estante.jsx). Sem isso, o anúncio era "aba 1 de 5" e nada mais —
  // a pessoa não tinha como saber o que a aba controla.
  return (
    <div className="tabs" role="tablist" aria-label="Filtrar a estante">
      {ABAS.map((t) => (
        <button
          key={t.id}
          className={`tab ${secao === "lib" && aba === t.id ? "active" : ""}`}
          role="tab"
          aria-selected={secao === "lib" && aba === t.id}
          aria-controls="lista-obras"
          id={`aba-${t.id}`}
          data-tab={t.id}
          onClick={() => { if (secao !== "lib") setSecao("lib"); setAba(t.id); }}
        >
          {t.label}<span className="count">{contar(t.id)}</span>
        </button>
      ))}
    </div>
  );
}
