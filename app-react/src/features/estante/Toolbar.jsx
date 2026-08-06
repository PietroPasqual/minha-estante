import { useEffect, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { TIPOS, totalLido } from "../../lib/helpers";
import { IconGrafico, IconDado, IconBusca, IconMarcar, IconCaixa } from "../../components/Icons";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";

// ---------- Busca, filtros e contagem ----------
// A barra tinha 8 controles lado a lado e virava três linhas embaralhadas
// no celular. Ficaram à mão os do dia a dia (visualização, novidades,
// tipo e ordenação); o resto foi para um menu "⋯ Mais".
export default function Toolbar() {
  const {
    busca,
    setBusca,
    filtroTipo,
    setFiltroTipo,
    ordem,
    setOrdem,
    viewMode,
    ciclarView,
    abrirForm,
    abrirStats,
    abrirRoleta,
    pendentes,
    conferirNovidades,
    conferindo,
    mostrarArquivadas,
    alternarArquivadas,
    selecionarPrimeira,
    selecionadas,
  } = useCampos(
    "busca",
    "setBusca",
    "filtroTipo",
    "setFiltroTipo",
    "ordem",
    "setOrdem",
    "viewMode",
    "ciclarView",
    "abrirForm",
    "abrirStats",
    "abrirRoleta",
    "pendentes",
    "conferirNovidades",
    "conferindo",
    "mostrarArquivadas",
    "alternarArquivadas",
    "selecionarPrimeira",
    "selecionadas"
  );

  const obras = useObrasAtivas();
  // Separado por unidade: somar capítulo de mangá com episódio de anime e
  // MINUTO de filme dava um número sem significado, rotulado "cap.".
  const lido = totalLido(obras);
  const proximo = { lista: "Grade", grade: "Compacto", compacto: "Quadro", kanban: "Lista" };
  const icone = { lista: "▦", grade: "≡", compacto: "▤", kanban: "☰" };

  const [menu, setMenu] = useState(false);
  const caixa = useRef(null);

  // fecha o menu ao tocar fora
  useEffect(() => {
    if (!menu) return;
    const fora = (e) => {
      if (caixa.current && !caixa.current.contains(e.target)) setMenu(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [menu]);

  const noMenu = (acao) => () => {
    setMenu(false);
    acao();
  };

  return (
    <>
      <div className="toolbar">
        <input
          className="search"
          type="search"
          placeholder="Buscar nome, #tag ou pasta…"
          aria-label="Buscar obra pelo nome"
          autoComplete="off"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <button className="add-btn" onClick={() => abrirForm(null)}>
          + Nova obra
        </button>
      </div>

      <div className="subbar">
        <span className="mono">
          {obras.length} obras{lido ? ` · ${lido} lidos` : ""}
          {mostrarArquivadas && " · vendo o arquivo"}
        </span>
        {pendentes > 0 && (
          <span className="fila-badge" title="Alterações aguardando conexão">
            {pendentes === 1 ? "1 pendente" : `${pendentes} pendentes`}
          </span>
        )}
        <span className="spacer" />

        <button className="stats-btn" onClick={ciclarView} title="Alternar visualização">
          {icone[viewMode]}
          <span className="btn-txt"> {proximo[viewMode]}</span>
        </button>

        <button
          className="stats-btn"
          title="Conferir se saíram capítulos ou episódios novos"
          onClick={conferirNovidades}
          disabled={!!conferindo}
        >
          <IconBusca />
          <span className="btn-txt">
            {" "}
            {conferindo ? `${conferindo.feitas}/${conferindo.total}` : "Novidades"}
          </span>
        </button>

        {/* menos usados ficam agrupados para a barra não estourar */}
        <span className="menu-wrap" ref={caixa}>
          <button
            className={`stats-btn ${menu ? "on" : ""}`}
            onClick={() => setMenu(!menu)}
            aria-expanded={menu}
            title="Mais opções"
          >
            ⋯<span className="btn-txt"> Mais</span>
          </button>

          {menu && (
            <div className="menu-lista" role="menu">
              <button role="menuitem" onClick={noMenu(abrirStats)}>
                <IconGrafico /> Estatísticas
              </button>
              <button role="menuitem" onClick={noMenu(abrirRoleta)}>
                <IconDado /> Sortear o que ler
              </button>
              <button role="menuitem" onClick={noMenu(selecionarPrimeira)}>
                <IconMarcar /> {selecionadas.length ? "Cancelar seleção" : "Selecionar várias"}
              </button>
              <button role="menuitem" onClick={noMenu(alternarArquivadas)}>
                <IconCaixa /> {mostrarArquivadas ? "Voltar à estante" : "Ver arquivadas"}
              </button>
            </div>
          )}
        </span>

        <select
          className="sort-select"
          value={filtroTipo}
          onChange={(e) => setFiltroTipo(e.target.value)}
          title="Filtrar por tipo de mídia"
        >
          <option value="">Todos os tipos</option>
          {Object.entries(TIPOS).map(([k, v]) => (
            <option value={k} key={k}>
              {v.emoji} {v.label}
            </option>
          ))}
        </select>

        <span className="ordenar-wrap">
          <label htmlFor="sort">Ordenar:</label>
          <select
            id="sort"
            className="sort-select"
            value={ordem}
            onChange={(e) => setOrdem(e.target.value)}
          >
            <option value="recent">Recentes</option>
            <option value="behind">Atrasados</option>
            <option value="az">A–Z</option>
          </select>
        </span>
      </div>
    </>
  );
}
