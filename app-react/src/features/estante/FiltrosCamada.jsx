import Camada from "../../components/Camada";
import Segmentado from "../../components/Segmentado";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import { useCampos } from "../../store/useCampos";
import { useObrasFiltradas } from "../../hooks/useObrasFiltradas";
import { TIPOS } from "../../lib/helpers";
import { IconeTipo } from "../../components/Icons";
import "./estante.css";

// ---------- Todos os filtros, num lugar só ----------
// Eles moravam em três lugares diferentes: o tipo de mídia e a ordenação
// em dois `<select>` no fim da `.subbar`, as tags e a nota mínima num
// painel que se abria dentro da `Tagbar`, e o modo E/OU escondido dentro
// desse painel. Três controles da mesma pergunta — "o que eu quero ver?"
// — em três gramáticas visuais e três lugares da tela.
//
// No celular era pior: a `.subbar` empilhava seis controles antes da
// primeira obra, e os dois `<select>` dividiam a linha com a contagem, o
// aviso de fila e dois botões.
//
// ---------- por que uma `Camada`, e nos DOIS tamanhos ----------
// A `Camada` é folha no celular e popover ancorado no PC. Manter os
// controles inline no PC e em camada no celular daria duas barras de
// trabalho diferentes para o mesmo app — e o documento pede o contrário:
// que busca, abas, tags, ordenar e visualização leiam como um
// instrumento só.
//
// ---------- escolher já FILTRA; o botão só fecha ----------
// Não há "aplicar" que confirme nada: cada escolha escreve na loja na
// hora, e a estante embaixo já responde. Um "aplicar" de verdade
// exigiria um segundo estado de filtro (o escolhido e o valendo), que é
// estado duplicado — e a primeira divergência entre os dois é um filtro
// que a pessoa acha que ligou e não ligou.
//
// O que o botão faz é dizer QUANTO sobrou antes de fechar, que é a
// pergunta que a pessoa tem na mão ao mexer num filtro.
export default function FiltrosCamada({ onFechar, ancora }) {
  const {
    obras,
    filtroTipo,
    setFiltroTipo,
    ordem,
    setOrdem,
    tagsAtivas,
    alternarTag,
    modoTag,
    setModoTag,
    notaMin,
    setNotaMin,
    limparFiltros,
  } = useCampos(
    "obras",
    "filtroTipo",
    "setFiltroTipo",
    "ordem",
    "setOrdem",
    "tagsAtivas",
    "alternarTag",
    "modoTag",
    "setModoTag",
    "notaMin",
    "setNotaMin",
    "limparFiltros"
  );

  const lista = useObrasFiltradas();
  const tags = [...new Set(obras.flatMap((o) => o.tags || []))].sort((a, b) => a.localeCompare(b));

  // ---------- "Nota" existe aqui, e não existia em lugar nenhum ----------
  // O `lib/filtros.js` sabe ordenar por nota desde sempre, e o `<select>`
  // que saiu daqui oferecia só três das quatro ordens. A quarta só era
  // alcançável pela coluna da tabela do modo compacto, que é do PC.
  const ORDENS = [
    { id: "recent", rotulo: "Recentes" },
    { id: "behind", rotulo: "Atrasados" },
    { id: "az", rotulo: "A–Z" },
    { id: "nota", rotulo: "Nota" },
  ];

  return (
    <Camada
      onFechar={onFechar}
      rotulo="Filtros da estante"
      ancora={ancora}
      className="camada-filtros"
    >
      <CabecalhoSecao titulo="Ordenar" nivel={2} />
      <Segmentado
        opcoes={ORDENS}
        valor={ordem}
        onChange={setOrdem}
        rotulo="Ordenar a estante"
        className="seg-largo"
      />

      <CabecalhoSecao titulo="Tipo" nivel={2} />
      <div className="chips filtro-tipos">
        {/* "Todos" é um chip como os outros, e não a ausência de escolha:
            sem ele, desfazer o filtro de tipo exigia lembrar que era o
            primeiro item de um `<select>`. */}
        <button
          type="button"
          className={`tagchip ${filtroTipo === "" ? "on" : ""}`}
          aria-pressed={filtroTipo === ""}
          onClick={() => setFiltroTipo("")}
        >
          Todos
        </button>
        {Object.entries(TIPOS).map(([k, v]) => (
          <button
            type="button"
            key={k}
            className={`tagchip ${filtroTipo === k ? "on" : ""}`}
            aria-pressed={filtroTipo === k}
            onClick={() => setFiltroTipo(filtroTipo === k ? "" : k)}
          >
            <IconeTipo tipo={k} /> {v.label}
          </button>
        ))}
      </div>

      {tags.length > 0 && (
        <>
          <CabecalhoSecao titulo="Tags" nivel={2} />
          <div className="chips filtro-tags">
            {tags.map((t) => (
              <button
                type="button"
                key={t}
                className={`tagchip ${tagsAtivas.includes(t) ? "on" : ""}`}
                aria-pressed={tagsAtivas.includes(t)}
                onClick={() => alternarTag(t)}
              >
                #{t}
              </button>
            ))}
          </div>
          {/* Só faz pergunta quando ela existe: com uma tag marcada,
              "todas" e "qualquer uma" dão o mesmo resultado, e um
              controle que não muda nada é ruído. */}
          {tagsAtivas.length > 1 && (
            <Segmentado
              className="seg-largo filtro-modo"
              opcoes={[
                { id: "e", rotulo: "Todas as tags" },
                { id: "ou", rotulo: "Qualquer tag" },
              ]}
              valor={modoTag}
              onChange={setModoTag}
              rotulo="Como combinar as tags"
            />
          )}
        </>
      )}

      <CabecalhoSecao titulo="Nota mínima" nivel={2} />
      <select
        className="sort-select filtro-nota"
        value={notaMin}
        onChange={(e) => setNotaMin(e.target.value)}
        aria-label="Nota mínima"
      >
        <option value="0">Qualquer nota</option>
        {[6, 7, 8, 9, 10].map((n) => (
          <option value={n} key={n}>
            ★ {n}+
          </option>
        ))}
      </select>

      <div className="filtro-rodape">
        <button type="button" className="btn-ghost" onClick={limparFiltros}>
          Limpar
        </button>
        <button type="button" className="btn-primary" onClick={onFechar}>
          {lista.length === 1 ? "Ver 1 obra" : `Ver ${lista.length} obras`}
        </button>
      </div>
    </Camada>
  );
}
