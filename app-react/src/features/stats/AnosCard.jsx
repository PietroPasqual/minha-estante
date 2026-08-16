import { porAno, fraseDoAno, semDataDeFim, MINIMO_ANOS } from "../../lib/anos";
import GraficoBarras from "./GraficoBarras";
import "./stats.css";

// ---------- Ano a ano ----------
// Quantas leituras você terminou em cada ano. Toda a regra mora em
// lib/anos.js, inclusive a decisão de contar pelo FIM e a de deixar o
// ano vazio aparecer com zero.
export default function AnosCard({ obras }) {
  const linhas = porAno(obras);
  const orfas = semDataDeFim(obras);
  const frase = fraseDoAno(linhas, orfas);

  if (!linhas.length) {
    return (
      <>
        <p className="chart-title">Ano a ano</p>
        <p className="stats-vazio">
          Nenhuma leitura sua tem data de término ainda. O carimbo entra quando você finaliza a obra
          pelo app.
        </p>
      </>
    );
  }

  // O ano corrente ganha destaque: é o único que ainda pode mudar, e
  // quem olha o gráfico está sempre se comparando com ele.
  const agora = new Date().getFullYear();

  return (
    <>
      <p className="chart-title">Ano a ano</p>
      <GraficoBarras
        barras={linhas.map((l) => ({
          chave: l.ano,
          // dois dígitos: "2024" em seis colunas de 360px não cabe
          rotulo: `'${String(l.ano).slice(-2)}`,
          valor: l.terminadas,
          destaque: l.ano === agora,
        }))}
      />

      <div className="stats-frases">
        {frase ? (
          <p className="stats-frase">{frase}</p>
        ) : (
          // Com um ano só não há comparação a fazer — e dizer "seu melhor
          // ano é 2025" quando 2025 é o único ano seria uma frase vazia.
          <p className="stats-frase fraca">
            Ainda é seu primeiro ano com leituras terminadas. Volte aqui no ano que vem: com{" "}
            {MINIMO_ANOS} dá para comparar.
            {orfas > 0 && ` (${orfas} sem data de término ficaram de fora.)`}
          </p>
        )}
      </div>
    </>
  );
}
