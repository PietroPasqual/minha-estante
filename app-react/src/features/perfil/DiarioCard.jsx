import { useState } from "react";
import { useStore } from "../../store/useStore";
import { estaArquivada } from "../../lib/arquivo";
import { diarioPorMes, fraseDoEvento, resumoDoMes, tituloDoDiario } from "../../lib/diario";
import { diaLocal } from "../../lib/datas";

// Três meses cabem sem transformar o perfil num rolo. O botão abre o
// resto — e some quando não há resto, para não prometer o que não tem.
const MESES_DE_INICIO = 3;

const diaEMes = (iso) => {
  const [, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}`;
};

// ---------- Diário de leitura ----------
// A estante responde "o que eu tenho" e o histórico de uma obra
// responde "como foi com esta". Este cartão responde a pergunta que
// atravessa as duas: o que eu andei lendo?
//
// Sai tudo de `obras`, que a estante já carrega inteira — nenhuma
// consulta nova. Ver lib/diario.js para de onde vem cada evento.
export default function DiarioCard({ obras }) {
  const abrirHistorico = useStore((s) => s.abrirHistorico);
  const [tudo, setTudo] = useState(false);

  // Arquivada sai: arquivar é dizer "não quero mais ver isto na
  // estante", e um diário que insiste em mostrá-la contraria o gesto.
  // O histórico da obra continua lá, para quem for procurar.
  const ativas = obras.filter((o) => !estaArquivada(o));
  const todos = diarioPorMes(ativas);
  // Todos os eventos, e não só os dos meses visíveis: o título descreve
  // o diário inteiro, e calcular sobre a fatia faria a frase mudar
  // quando alguém clicasse em "ver mais".
  const todosOsEventos = todos.flatMap((m) => m.eventos);
  const meses = tudo ? todos : todos.slice(0, MESES_DE_INICIO);
  const escondidos = todos.length - meses.length;

  return (
    <section className="perfil-card perfil-acervo">
      <span className="perfil-handle">Diário</span>
      <h3 className="perfil-section-title display">{tituloDoDiario(todosOsEventos)}</h3>

      {todos.length === 0 ? (
        <p className="perfil-empty">
          O diário se escreve sozinho: cada obra que você começa, termina ou retoma vira uma linha
          aqui.
        </p>
      ) : (
        <>
          <div className="diario">
            {meses.map((m) => (
              <div className="diario-mes" key={m.mes}>
                <div className="diario-cabeca">
                  <span className="diario-mes-nome">{m.label}</span>
                  <span className="diario-mes-resumo mono">{resumoDoMes(m.eventos)}</span>
                </div>
                <ul className="diario-lista">
                  {m.eventos.map((ev) => (
                    <li
                      className={`diario-item ${ev.tipo}`}
                      key={`${ev.obra.id}-${ev.tipo}-${ev.n}`}
                    >
                      <span className="diario-dia mono">
                        {/* "~" quando a data é um teto e não o dia certo —
                            mesma marca que lib/tmdb.js usa para número
                            somado. O título explica, para quem parar nele. */}
                        {ev.exato ? "" : "~"}
                        {diaEMes(ev.quando)}
                      </span>
                      <button
                        className="diario-texto"
                        onClick={() => abrirHistorico(ev.obra)}
                        title={
                          ev.exato
                            ? `Ver o histórico de ${ev.obra.name}`
                            : `Data aproximada: foi em ${diaEMes(ev.quando)} ou antes`
                        }
                      >
                        <span className="diario-frase">{fraseDoEvento(ev)}</span>{" "}
                        <span className="diario-obra">{ev.obra.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {escondidos > 0 && (
            <button className="diario-mais" onClick={() => setTudo(true)}>
              Ver os outros {escondidos} {escondidos === 1 ? "mês" : "meses"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
