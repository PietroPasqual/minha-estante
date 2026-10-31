import {
  generosMaisLidos,
  generosMelhorAvaliados,
  semGenero,
  MINIMO_POR_GENERO,
} from "../../lib/estatisticas";
import { useStore } from "../../store/useStore";
import { irParaEstante, tagsDoGenero } from "./irParaEstante";
import "./stats.css";

// ---------- Gêneros ----------
// Duas listas, e a graça está em comparar: o gênero que você mais
// consome raramente é o que você mais gosta. Por isso ficam lado a lado
// e não numa lista só ordenada por qualquer coisa.
export default function GenerosCard({ obras }) {
  const maisLidos = generosMaisLidos(obras);
  const melhores = generosMelhorAvaliados(obras);
  const orfas = semGenero(obras);
  // A largura da barra de fundo: o gênero mais lido preenche a linha.
  const maior = Math.max(1, ...maisLidos.map((g) => g.n));
  const abrir = (genero) => irParaEstante(useStore, { tags: tagsDoGenero(obras, genero) });
  const Nome = ({ genero }) => (
    <button
      type="button"
      className="genero-nome genero-link"
      onClick={() => abrir(genero)}
      title={`Ver na estante as obras de ${genero}`}
    >
      {genero}
    </button>
  );

  if (!maisLidos.length) {
    return (
      <>
        <p className="chart-title">Seus gêneros</p>
        <p className="stats-vazio">
          Nenhuma obra sua tem gênero ainda. Eles entram como tag — pelas sugestões do formulário ou
          escritos à mão.
        </p>
      </>
    );
  }

  return (
    <>
      <p className="chart-title">Seus gêneros</p>
      <div className="genero-colunas">
        <div>
          <p className="genero-titulo">Mais lidos</p>
          <ol className="genero-lista">
            {maisLidos.map((g) => (
              <li key={g.genero} style={{ "--pct": `${(g.n / maior) * 100}%` }}>
                <Nome genero={g.genero} />
                <span className="genero-num mono">{g.n}</span>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <p className="genero-titulo">Melhor avaliados</p>
          {melhores.length ? (
            <ol className="genero-lista">
              {melhores.map((g) => (
                <li key={g.genero} style={{ "--pct": `${Math.min(100, (g.media / 10) * 100)}%` }}>
                  <Nome genero={g.genero} />
                  <span className="genero-num mono">{g.media}</span>
                </li>
              ))}
            </ol>
          ) : (
            // Um gênero com uma obra nota 10 lideraria o ranking para
            // sempre. Sem o mínimo, a lista diria mais sobre o acaso do
            // que sobre gosto — então ela cala e explica.
            <p className="stats-vazio">
              Preciso de {MINIMO_POR_GENERO} obras avaliadas num mesmo gênero para essa lista
              significar alguma coisa.
            </p>
          )}
        </div>
      </div>

      {/* Nomear o buraco em vez de deixá-lo invisível: sem isto o
          gráfico parece cobrir a estante inteira. */}
      {orfas > 0 && (
        <p className="stats-frase fraca">
          {orfas} {orfas === 1 ? "obra sua não tem" : "obras suas não têm"} gênero e{" "}
          {orfas === 1 ? "ficou" : "ficaram"} de fora dessas contas.
        </p>
      )}
    </>
  );
}
