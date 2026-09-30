import { useState } from "react";
import { useStore } from "../store/useStore";
import { useCampos } from "../store/useCampos";
import { mapaDeCalor, porMesDeLeitura } from "../lib/streak";
import { fmtChap } from "../lib/helpers";
import { IconChama } from "./Icons";
import AnelMarco from "./AnelMarco";
import { nivelDe } from "../lib/marcos";
import { escrever, ler } from "../lib/armazenamento";

// ---------- Sequência de leitura e mapa do ano ----------
// A sequência aparece na estante; o mapa completo fica nas estatísticas.
export function StreakBar() {
  const { streak, melhor } = useCampos("streak", "melhor");
  if (!streak.atual && !melhor) return null;

  return (
    // O `data-nivel` pinta a chama E o anel pelo degrau da sequência —
    // o mesmo do cabeçalho, para a barra e o selo nunca discordarem.
    <div className="streak-bar com-chama" data-nivel={nivelDe(streak.atual)}>
      {/* ---------- a chama, agora dentro do anel ----------
          A chama continua decorativa: o número e o texto ao lado já
          dizem tudo, e um "chama" lido em voz alta antes de "5 dias
          seguidos" só atrapalha. Quem fala é o anel — ele carrega o
          "faltam X para o próximo marco", que até aqui só existia num
          `title` do cabeçalho e nunca aparecia no celular. */}
      <AnelMarco dias={streak.atual}>
        <span className={`streak-chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
          <IconChama />
        </span>
      </AnelMarco>
      <span className="streak-num display">{streak.atual}</span>
      <span className="streak-txt">
        {streak.atual === 1 ? "dia seguido" : "dias seguidos"}
        {!streak.hojeLido && streak.atual > 0 && " — leia hoje para manter"}
      </span>
      {melhor > streak.atual && <span className="streak-melhor mono">recorde: {melhor}</span>}
    </div>
  );
}

// ---------- Mapa de calor ----------
export function Heatmap() {
  const leituras = useStore((s) => s.leituras);
  const dias = mapaDeCalor(leituras, 182);
  if (!leituras.length) return null;

  // agrupa em semanas (colunas de 7 dias)
  const semanas = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));

  return (
    <>
      <div className="heatmap">
        {semanas.map((semana, i) => (
          <div className="hm-semana" key={i}>
            {semana.map((d) => (
              <span
                key={d.dia}
                className={`hm-dia n${d.nivel}`}
                title={`${d.dia}: ${d.total} capítulo${d.total === 1 ? "" : "s"}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="hm-legenda mono">
        <span>menos</span>
        {[0, 1, 2, 3, 4].map((n) => (
          <span className={`hm-dia n${n}`} key={n} />
        ))}
        <span>mais</span>
      </div>
    </>
  );
}

// ---------- As mesmas leituras, em colunas ----------
// O mapa é ótimo para constância e cego para volume: do nível 4 em
// diante todo dia tem a mesma cor, então 40 capítulos e 400 ficam
// idênticos. A coluna tem altura proporcional e responde a outra
// pergunta com a mesma base. Ver `porMesDeLeitura` em lib/streak.js.
export function Colunas() {
  const leituras = useStore((s) => s.leituras);
  const meses = porMesDeLeitura(leituras, 6);
  // O teto é o maior mês, não um número redondo: com escala fixa, quem
  // lê 3 capítulos por mês veria seis tracinhos colados no chão.
  const teto = Math.max(...meses.map((m) => m.total), 1);
  const virouAno = meses.some((m) => m.ano !== meses[meses.length - 1].ano);

  return (
    <>
      <div className="chart">
        {meses.map((m) => (
          <div className="bar-col" key={m.mes}>
            {/* o zero fica sem número: um "0" pendurado em cada mês vazio
                é ruído, e a coluna ausente já diz o que houve */}
            <span className="bar-val mono">{m.total ? fmtChap(m.total) : ""}</span>
            {/* mês vazio não desenha barra NENHUMA. `height: 0` não bastava:
                a borda de 2px da barra continuava aparecendo como um risco
                rente ao chão, que de longe parece uma leitura minúscula —
                exatamente o oposto do que aconteceu no mês. */}
            {m.total > 0 && (
              <div
                className={`bar ${m.atual ? "now" : ""}`}
                /* 2% de piso para o mês de leitura pouca não sumir de vez
                   na base — sem isso, 1 capítulo contra 900 vira nada e a
                   coluna some, dizendo "não li" onde a pessoa leu */
                style={{ height: `${Math.max(2, (m.total / teto) * 100)}%` }}
                title={`${m.label}/${m.ano}: ${m.total} em ${m.dias} dia${m.dias === 1 ? "" : "s"}`}
              />
            )}
          </div>
        ))}
      </div>
      <div className="chart-labels">
        {meses.map((m) => (
          <span className="bar-label mono" key={m.mes}>
            {/* o ano só entra quando a janela atravessa o Ano-Novo, que é
                quando "dez" e "jan" lado a lado ficam ambíguos */}
            {virouAno ? `${m.label}/${String(m.ano).slice(2)}` : m.label}
          </span>
        ))}
      </div>
    </>
  );
}

// ---------- As duas vistas, no mesmo lugar ----------
// Alternam em vez de empilhar: são a MESMA base de dados respondendo a
// perguntas diferentes, e mostrar as duas ao mesmo tempo num cartão de
// 360px daria dois gráficos apertados em vez de um legível.
//
// A escolha fica guardada porque ela é da pessoa e não da tela: quem
// prefere colunas prefere colunas no perfil e nas estatísticas, e teria
// de clicar de novo toda vez que abrisse qualquer um dos dois.
const CHAVE_VISTA = "streak:vista";

const vistaGuardada = () => {
  try {
    return ler(CHAVE_VISTA) === "colunas" ? "colunas" : "mapa";
  } catch {
    // modo privado de alguns navegadores recusa até a leitura
    return "mapa";
  }
};

export function SeisMeses() {
  const temLeituras = useStore((s) => s.leituras.length > 0);
  const [vista, setVista] = useState(vistaGuardada);
  if (!temLeituras) return null;

  const trocar = (v) => {
    setVista(v);
    try {
      escrever(CHAVE_VISTA, v);
    } catch {
      // sem espaço ou sem permissão: a vista vale para esta sessão e
      // pronto — perder a preferência não pode derrubar o gráfico
    }
  };

  return (
    <>
      <div className="chart-head">
        <p className="chart-title">Últimos 6 meses</p>
        <div className="chart-vistas" role="group" aria-label="Formato do gráfico">
          {[
            ["mapa", "Mapa", "um quadrado por dia — mostra constância"],
            ["colunas", "Colunas", "um mês por coluna — mostra volume"],
          ].map(([id, rotulo, ajuda]) => (
            <button
              key={id}
              type="button"
              className={`chart-vista ${vista === id ? "on" : ""}`}
              aria-pressed={vista === id}
              title={ajuda}
              onClick={() => trocar(id)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>
      {vista === "colunas" ? <Colunas /> : <Heatmap />}
    </>
  );
}
