// ---------- Um gráfico de barras para os três lugares ----------
// Capítulos por semana, notas por faixa e leituras por ano são a mesma
// figura: uma fileira de barras com rótulo embaixo. O desenho estava
// escrito à mão dentro do StatsModal, e copiá-lo mais duas vezes seria
// garantir que os três divergissem no dia em que um deles mudasse.
//
// As classes são as que já existiam (`.chart`, `.bar-col`, `.bar`,
// `.chart-labels`) — nenhuma família nova de CSS.
//
// ---------- a altura mínima de 6% ----------
// Barra de valor 1 num gráfico que vai até 300 daria menos de meio
// pixel: some, e "1" vira indistinguível de "0". Os 6% garantem que o
// que existe apareça. Valor ZERO continua com altura zero de propósito —
// aí a ausência é o dado.
export default function GraficoBarras({
  barras,
  formatar = (v) => v,
  rotuloDoTopo = true,
  aoEscolher,
  rotuloDaEscolha,
}) {
  // O máximo sai daqui e não de quem chama: é escala de desenho, não
  // regra de negócio, e pedir a escala junto dos dados era uma chance a
  // mais de os dois chegarem desencontrados.
  const maximo = barras.reduce((m, b) => Math.max(m, Number(b.valor) || 0), 0) || 1;

  return (
    <>
      <div className="chart">
        {barras.map((b, i) => {
          const v = Number(b.valor) || 0;
          return (
            <div
              className="bar-col"
              key={b.chave ?? i}
              // Com `aoEscolher`, a barra com valor vira botão (ver
              // features/stats/irParaEstante.js). Barra vazia não leva a
              // lugar nenhum e continua sendo só desenho.
              {...(aoEscolher && v > 0
                ? {
                    // Estilo em linha, e não classe: este gráfico é de todo o
                    // app e não carrega folha própria (css-dos-modais.test.js).
                    style: { cursor: "pointer" },
                    role: "button",
                    tabIndex: 0,
                    "aria-label": rotuloDaEscolha ? rotuloDaEscolha(b) : String(b.rotulo),
                    onClick: () => aoEscolher(b),
                    onKeyDown: (e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      aoEscolher(b);
                    },
                  }
                : {})}
            >
              {rotuloDoTopo && <span className="bar-val mono">{v > 0 ? formatar(v) : ""}</span>}
              <div
                className={`bar ${b.destaque ? "now" : ""}`}
                style={{ height: v > 0 ? `${Math.max(6, (v / maximo) * 100)}%` : 0 }}
              />
            </div>
          );
        })}
      </div>
      <div className="chart-labels">
        {barras.map((b, i) => (
          <span className="bar-label mono" key={b.chave ?? i}>
            {b.rotulo}
          </span>
        ))}
      </div>
    </>
  );
}
