import { useStore } from "../../store/useStore";
import {
  histogramaDeNotas,
  mediaEDesvio,
  fraseDeNotas,
  contraAmigos,
  faltamParaDesvio,
  MINIMO_NOTAS,
} from "../../lib/estatisticas";
import GraficoBarras from "./GraficoBarras";
import { irParaEstante } from "./irParaEstante";
import "./stats.css";

// ---------- Como você dá nota ----------
// O gráfico que mais diz sobre uma pessoa: quem só dá 8, 9 e 10 aparece
// na hora. Toda a regra mora em lib/estatisticas.js — aqui só se desenha.
export default function NotasCard({ obras }) {
  // As estantes dos amigos, quando já foram buscadas. `null` é "ainda
  // não sei", e é diferente de "não tenho amigos": a comparação some nos
  // dois casos, mas por motivos diferentes, e inventar um número de
  // comparação enquanto a busca não voltou seria pior do que não mostrar.
  const obrasAmigos = useStore((s) => s.obrasAmigos);

  const { barras, total } = histogramaDeNotas(obras);
  const resumo = mediaEDesvio(obras);
  const frase = fraseDeNotas(resumo);

  const dosAmigos = Array.isArray(obrasAmigos) ? mediaEDesvio(obrasAmigos) : null;
  const comparacao = dosAmigos ? contraAmigos(resumo.media, dosAmigos.media) : null;

  if (!total) {
    return (
      <>
        <p className="chart-title">Como você dá nota</p>
        <p className="stats-vazio">
          Você ainda não avaliou nenhuma obra. A nota fica nas estrelinhas do card.
        </p>
      </>
    );
  }

  return (
    <>
      <p className="chart-title">Como você dá nota</p>
      <GraficoBarras
        barras={barras.map((b) => ({
          chave: b.nota,
          rotulo: b.nota,
          valor: b.n,
          // meia estrela cada, então 10 é o cinco estrelas cheio
          destaque: b.nota === 10,
        }))}
        aoEscolher={(b) => irParaEstante(useStore, { notaMin: b.chave })}
        rotuloDaEscolha={(b) => `Ver na estante as obras com nota ${b.chave} ou mais`}
      />

      <div className="stats-frases">
        {frase ? (
          <p className="stats-frase">{frase}</p>
        ) : (
          // Nem toda ausência é igual: aqui a pessoa avaliou pouco, e o
          // que serve é dizer quanto falta — não "dados insuficientes".
          <p className="stats-frase fraca">
            Média {resumo.media} em {resumo.n} {resumo.n === 1 ? "nota" : "notas"}. Avalie mais{" "}
            {faltamParaDesvio(resumo.n)} para eu conseguir dizer se você pontua com régua estável
            (preciso de {MINIMO_NOTAS}).
          </p>
        )}
        {comparacao && <p className="stats-frase fraca">{comparacao.texto}</p>}
      </div>
    </>
  );
}
