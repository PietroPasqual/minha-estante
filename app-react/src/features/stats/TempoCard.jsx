import {
  duracaoDaEstante,
  fraseDeTempo,
  faltamParaMediana,
  maratonas,
  MINIMO_DURACOES,
} from "../../lib/tempo";
import { tipoDe } from "../../lib/helpers";
import "./stats.css";

// Dias em palavra de gente. O `0` é o caso que importa: é a maratona, e
// "0 dias" não é como ninguém conta isso.
const emDias = (n) => (n === 0 ? "no mesmo dia" : n === 1 ? "em 1 dia" : `em ${n} dias`);

// ---------- Quanto tempo você leva ----------
// Tudo sai de lib/tempo.js: duração de cada leitura, mediana e as
// maratonas. Aqui só se escolhe o que mostrar.
export default function TempoCard({ obras }) {
  const resumo = duracaoDaEstante(obras);
  const frase = fraseDeTempo(resumo);
  const intensas = maratonas(obras, {}, 3);

  if (!resumo.n) {
    return (
      <>
        <p className="chart-title">Seu ritmo</p>
        <p className="stats-vazio">
          Ainda não terminei de cronometrar nenhuma leitura sua. A conta precisa de uma obra
          finalizada com data de término.
        </p>
      </>
    );
  }

  return (
    <>
      <p className="chart-title">Seu ritmo</p>

      <div className="stats-frases">
        {frase ? (
          <p className="stats-frase">{frase}</p>
        ) : (
          <p className="stats-frase fraca">
            {resumo.n === 1 ? "Uma leitura cronometrada" : `${resumo.n} leituras cronometradas`} até
            agora. Termine mais {faltamParaMediana(resumo.n)} para a mediana significar alguma coisa
            (preciso de {MINIMO_DURACOES}).
          </p>
        )}
      </div>

      {/* A mais rápida e a mais lenta juntas: uma sozinha é curiosidade,
          as duas viram a régua da pessoa. */}
      {resumo.maisRapida && resumo.maisLenta && resumo.maisRapida !== resumo.maisLenta && (
        <div className="stat-grid">
          <div className="stat-box">
            <div className="stat-num display">{resumo.maisRapida.dias}</div>
            <div className="stat-lab">
              dias na mais rápida
              <br />
              <span className="mono">{resumo.maisRapida.obra.name}</span>
            </div>
          </div>
          <div className="stat-box">
            <div className="stat-num display">{resumo.maisLenta.dias}</div>
            <div className="stat-lab">
              dias na mais lenta
              <br />
              <span className="mono">{resumo.maisLenta.obra.name}</span>
            </div>
          </div>
        </div>
      )}

      {intensas.length > 0 && (
        <>
          <p className="genero-titulo">Suas maratonas</p>
          <ol className="genero-lista">
            {intensas.map((m) => (
              <li key={`${m.obra.id}:${m.n}`}>
                <span className="genero-nome">{m.obra.name}</span>
                <span className="genero-num mono">
                  {m.mesmoDia
                    ? `${m.capitulos} ${tipoDe(m.obra).unidade} ${emDias(0)}`
                    : `${m.porDia} ${tipoDe(m.obra).unidade}/dia`}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}

      {/* Vender precisão que não existe é pior do que dizer menos. */}
      {resumo.pelaMetade > 0 && (
        <p className="stats-frase fraca">
          {resumo.pelaMetade} {resumo.pelaMetade === 1 ? "leitura começou" : "leituras começaram"}{" "}
          antes de entrar na estante, então{" "}
          {resumo.pelaMetade === 1 ? "a duração dela é" : "as durações delas são"} um piso, não uma
          medida.
        </p>
      )}
    </>
  );
}
