import { useEffect, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { CONQUISTAS, calcularStats, progressoDe, quaseLa } from "../../lib/conquistas";
import { SeisMeses } from "../../components/StreakBar";
import { leiturasPorSemana } from "../../services/statsService";
import { fmtChap, totalLido, somaPorUnidade } from "../../lib/helpers";
import { IconGrafico } from "../../components/Icons";
import { ICONES_CONQUISTA, IconTrancada } from "../../components/IconesConquista";
import Modal from "../../components/Modal";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { mediaEDesvio } from "../../lib/estatisticas";
import GraficoBarras from "./GraficoBarras";
import NotasCard from "./NotasCard";
import GenerosCard from "./GenerosCard";
import TempoCard from "./TempoCard";
import AnosCard from "./AnosCard";
import "./stats.css";

const diaMes = (t) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

// ---------- Modal de Estatísticas ----------
export default function StatsModal() {
  const { amizades, grupos, leituras, fecharStats } = useCampos(
    "amizades",
    "grupos",
    "leituras",
    "fecharStats"
  );
  const obras = useObrasAtivas();
  const [semanas, setSemanas] = useState(null);

  useEffect(() => {
    let vivo = true;
    leiturasPorSemana()
      .then((s) => vivo && setSemanas(s))
      .catch(() => vivo && setSemanas({ inicios: [], valores: [] }));
    return () => {
      vivo = false;
    };
  }, []);

  const amigos = amizades.filter((a) => a.status === "aceita").length;
  const maxSemana = semanas ? Math.max(...semanas.valores, 0) : 0;
  const stats = calcularStats(obras, { amigos, grupos: grupos.length, maxSemana, leituras });
  const feitas = CONQUISTAS.filter((c) => c.test(stats)).length;

  // ---------- a média sai de lib/estatisticas.js ----------
  // Estava calculada à mão aqui, com um `.filter(n => n > 0)` próprio —
  // uma segunda definição de "o que conta como nota", ao lado da que já
  // existia na biblioteca. Duas contas para a mesma coisa divergem no
  // dia em que uma delas mudar, e aí ninguém sabe qual está certa.
  const resumoNotas = mediaEDesvio(obras);
  const media = resumoNotas.media === null ? "—" : resumoNotas.media;

  // ---------- "Cap. lidos" somava capítulo, episódio, página e MINUTO ----------
  // O `stats.totalCaps` é `obras.reduce((s, o) => s + o.chapter)`, sem
  // olhar o tipo. Num acervo misto ele não quer dizer nada, e o pior
  // caso não é o episódio: `TIPOS.filme` conta em MINUTO, então um filme
  // de duas horas entrava neste quadro valendo 120 — mais que a maioria
  // dos mangás inteiros da estante.
  //
  // O `functions/previa.js` recusa exatamente esta soma, e escreve o
  // motivo: "um número que mente não fica melhor por estar num cartão
  // bonito". Aqui o tipo está na mão — a soma é sobre `obras`, e cada
  // obra tem `.tipo` na mesma linha —, então dá para fazer o certo sem
  // migração nenhuma: o `somaPorUnidade` já existe, já é o que a pasta,
  // o ranking e a estante pública usam, e já vai no bundle.
  //
  // O `stats.totalCaps` continua existindo e NÃO muda: é ele que
  // destrava as conquistas, e mexer nisso trancaria de volta o que
  // alguém já abriu. Ver o cabeçalho de `lib/conquistas.js`.
  const porUnidade = somaPorUnidade(obras);
  const lido = totalLido(obras);

  return (
    <Modal onClose={fecharStats} className="largo painel-stats" rotulo="Estatísticas de leitura">
      <h2 className="display">
        <IconGrafico /> Estatísticas
      </h2>

      <div className="stat-grid">
        <div className="stat-box">
          <div className="stat-num display">{stats.totalObras}</div>
          <div className="stat-lab">Obras</div>
        </div>
        <div className="stat-box">
          {/* Uma unidade só (a estante de quem só lê mangá) sai igual ao
              que saía antes. Duas ou mais viram "210 cap. · 130 ep.", e
              aí o número encolhe para caber — a frase é mais longa que
              um numeral, e mantê-la em 1.6rem estouraria o quadro no
              celular. */}
          <div className={`stat-num display ${porUnidade.length > 1 ? "stat-num-misto" : ""}`}>
            {lido || 0}
          </div>
          <div className="stat-lab">Lidos</div>
        </div>
        <div className="stat-box">
          <div className="stat-num display">{stats.finalizadas}</div>
          <div className="stat-lab">Finalizadas</div>
        </div>
        <div className="stat-box">
          <div className="stat-num display">{media}</div>
          <div className="stat-lab">Nota média</div>
        </div>
      </div>

      {/* ---------- e aqui o rótulo é o que dá para consertar ----------
          Este gráfico soma `leituras.delta`, e a tabela `leituras` é
          `{obra_id, delta, created_at}` — sem tipo. Ele só sairia de uma
          junção com `obras.tipo`, que tem três buracos, e os três são do
          esquema: `obra_id` é anulável; `leituras_obra_id_fkey` é
          `on delete cascade`, então obra apagada levou o histórico dela
          junto; e obra RETIPADA retipa todo o passado de uma vez.
          Separar por unidade aqui seria inventar um dado que não existe.
          O que dá, e é honesto, é o número parar de dizer "capítulos"
          quando conta episódio e minuto também. */}
      <p className="chart-title">Progresso por semana</p>
      {/* ---------- oito semanas em branco não são um gráfico ----------
          Sem avanço nenhum, sobravam a linha de base e oito datas embaixo
          de ~300px de vazio — e nada dizendo se aquilo era falta de dado
          ou defeito. As duas figuras vizinhas ("Como você dá nota" e "Ano
          a ano") já trocam o gráfico vazio por uma frase que diz de onde
          o dado vem; esta faz o mesmo. Zero é "nenhum", não "carregando". */}
      {!semanas ? (
        <div className="loading mono">carregando…</div>
      ) : !semanas.valores.some((v) => v > 0) ? (
        <p className="stats-vazio">
          Nenhum avanço nas últimas oito semanas. Cada capítulo, episódio ou página que você marca
          na estante vira uma barra aqui.
        </p>
      ) : (
        <GraficoBarras
          formatar={fmtChap}
          barras={semanas.valores.map((v, i) => ({
            chave: semanas.inicios[i],
            rotulo: diaMes(semanas.inicios[i]),
            valor: v,
            // a semana atual é sempre a última que o serviço devolve
            destaque: i === semanas.valores.length - 1,
          }))}
        />
      )}

      <SeisMeses />

      <NotasCard obras={obras} />
      <GenerosCard obras={obras} />
      <TempoCard obras={obras} />
      <AnosCard obras={obras} />

      <p className="achv-title">
        Conquistas · {feitas}/{CONQUISTAS.length}
      </p>
      {/* As três trancadas mais perto de abrir, antes da grade inteira:
          a que está em 98/100 é a que dá vontade de terminar hoje. */}
      {quaseLa(stats).length > 0 && (
        <div className="achv-quase" aria-label="Quase lá">
          <span className="achv-quase-titulo mono">Quase lá</span>
          {quaseLa(stats).map(({ c, prog }) => (
            <div className="achv-quase-item" key={c.nome} title={c.desc}>
              <span className="nm">{c.nome}</span>
              <span className="achv-prog">
                <span style={{ width: `${prog.pct}%` }} />
              </span>
              <span className="achv-num mono">
                {prog.atual}/{prog.alvo}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="achv-grid">
        {CONQUISTAS.map((c) => {
          const ok = c.test(stats);
          const prog = ok ? null : progressoDe(c, stats);
          const Icone = ICONES_CONQUISTA[c.nome];
          return (
            <div className={`achv ${ok ? "" : "locked"}`} key={c.nome} title={c.desc}>
              {/* Ícone traçado, e não o emoji: 📖 é chapado, 🏆 é
                  lustroso e 🐉 é 3D — três famílias de desenho lado a
                  lado, cada uma renderizada de um jeito diferente em
                  cada aparelho. Ver components/IconesConquista.jsx. */}
              <span className="emo" aria-hidden="true">
                {ok ? <Icone /> : <IconTrancada />}
              </span>
              <span>
                <span className="nm">{c.nome}</span>
                <br />
                <span className="ds">{c.desc}</span>
                {prog && (
                  <>
                    <span className="achv-prog">
                      <span style={{ width: `${prog.pct}%` }} />
                    </span>
                    <span className="achv-num mono">
                      {prog.atual}/{prog.alvo}
                    </span>
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fecharStats}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
