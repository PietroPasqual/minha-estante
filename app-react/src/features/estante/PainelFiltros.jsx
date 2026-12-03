import Camada from "../../components/Camada";
import Segmentado from "../../components/Segmentado";
import CabecalhoSecao from "../../components/CabecalhoSecao";
import { TIPOS } from "../../lib/helpers";
import { tagsVisiveis } from "../../lib/arquivo";
import { agruparTags, temTag } from "../../lib/tags";
import { IconeTipo } from "../../components/Icons";
import "./estante.css";

export default function PainelFiltros({ modelo, quantidade, onFechar, ancora }) {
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
  } = modelo;
  // ---------- um chip por tag, e não por grafia ----------
  // Com `new Set` de grafia exata, "Drama", "drama" e "DRAMA" eram três
  // chips — e o filtro de qualquer um deles já trazia as três obras. A
  // importação traz gênero com maiúscula e quem digita escreve em
  // minúscula, então numa estante grande o painel enchia de repetidas.
  // O chip sai na grafia que a maioria das obras usa (lib/tags.js).
  const tags = agruparTags(obras.map(tagsVisiveis))
    .map(({ tag }) => tag)
    .sort((a, b) => a.localeCompare(b));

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
            {tags.map((t) => {
              // ligada pelo card como "Drama", acende aqui no "drama"
              const ligada = temTag(tagsAtivas, t);
              return (
                <button
                  type="button"
                  key={t}
                  className={`tagchip ${ligada ? "on" : ""}`}
                  aria-pressed={ligada}
                  onClick={() => alternarTag(t)}
                >
                  #{t}
                </button>
              );
            })}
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
          {quantidade === 1 ? "Ver 1 obra" : `Ver ${quantidade} obras`}
        </button>
      </div>
    </Camada>
  );
}
