import { useStore } from "../../store/useStore";
import { statusLabel, tipoDe } from "../../lib/helpers";
import { seloDeReleitura } from "../../lib/releitura";
import Modulo from "./Modulo";

// ---------- Cartão de estatísticas (reutilizado para anime e mangá) ----------
// O selo diz a categoria do cartão e o título diz de que mídia ele fala.
// Os dois traziam o mesmo texto, palavra por palavra, um em cima do outro.
export default function StatsCard({ titulo, cor = "", dados, tipoRef, mostrarBotao = true }) {
  const abrirStats = useStore((s) => s.abrirStats);
  const { total, notaMedia, favoritos, arquivadas, porStatus, releituras, campeas } = dados;
  // Nem toda chamada passa (o cartão é reaproveitado), e quem nunca
  // releu nada não precisa ver um "0" ocupando espaço.
  const relidas = releituras && releituras.vezes > 0 ? releituras : null;
  const somaBarra = total || 1;

  // Roxo para "em pausa" — a mesma cor que o status tem no resto do app
  // (faixa do card, aba, pílula), e a mesma família do
  // selo ⏸ de hiato. Um status com duas cores diferentes dependendo da
  // tela é o tipo de coisa que ninguém reporta e todo mundo estranha.
  const segmentos = [
    { chave: "lendo", label: statusLabel(tipoRef, "lendo"), valor: porStatus.lendo, cor: "verde" },
    {
      chave: "finalizado",
      label: statusLabel(tipoRef, "finalizado"),
      valor: porStatus.finalizado,
      cor: "azul",
    },
    {
      chave: "comecar",
      label: statusLabel(tipoRef, "comecar"),
      valor: porStatus.comecar,
      cor: "cinza",
    },
    {
      chave: "em_pausa",
      label: statusLabel(tipoRef, "em_pausa"),
      valor: porStatus.em_pausa,
      cor: "roxo",
    },
    // Terracota pelo mesmo motivo do roxo acima: é a cor que o Dropado
    // tem na aba, na faixa do card e na pílula (ver index.css).
    {
      chave: "dropado",
      label: statusLabel(tipoRef, "dropado"),
      valor: porStatus.dropado,
      cor: "terracota",
    },
    { chave: "arquivadas", label: "Arquivadas", valor: arquivadas, cor: "vermelho" },
  ];

  return (
    <Modulo
      // Há DOIS cartões de estatísticas na mesma tela (anime e mangá), e
      // eles precisam lembrar do próprio estado separadamente — daí o id
      // sair do `tipoRef`, que é o que já os distingue.
      id={`stats-${tipoRef?.tipo || "geral"}`}
      alca="Estatísticas"
      alcaAlt={cor === "alt"}
      titulo={titulo}
    >
      {total === 0 ? (
        <p className="perfil-empty">Nada por aqui ainda.</p>
      ) : (
        <>
          <div className="perfil-stats-top mono">
            <div className="perfil-stat-box">
              <span className="perfil-stat-box-num">{total}</span>
              <span className="perfil-stat-box-label">Total</span>
            </div>
            <div className="perfil-stat-box">
              <span className="perfil-stat-box-num">{notaMedia ? notaMedia.toFixed(2) : "—"}</span>
              <span className="perfil-stat-box-label">Nota média</span>
            </div>
            <div className="perfil-stat-box">
              <span className="perfil-stat-box-num">{favoritos}</span>
              <span className="perfil-stat-box-label">Favoritos</span>
            </div>
          </div>

          <div className="perfil-bar" role="img" aria-label={`Distribuição de status de ${titulo}`}>
            {segmentos.map(
              (s) =>
                s.valor > 0 && (
                  <span
                    key={s.chave}
                    className={`perfil-bar-seg ${s.cor}`}
                    style={{ width: `${(s.valor / somaBarra) * 100}%` }}
                  />
                )
            )}
          </div>

          <div className="perfil-legend mono">
            {segmentos.map((s) => (
              <div className="perfil-legend-row" key={s.chave}>
                <span className={`perfil-dot ${s.cor}`} />
                <span className="perfil-legend-label">{s.label}</span>
                <span className="perfil-legend-val">{s.valor}</span>
              </div>
            ))}
          </div>

          {/* Releitura fica FORA da barra de status de propósito: ela não
              é um estado da obra, é uma coisa que aconteceu. Somá-la aos
              segmentos faria o total do cartão parar de bater com a
              estante. */}
          {relidas && (
            <div className="perfil-releituras">
              {/* "6 releituras" não serve para o cartão de séries, e
                  "revisões" quer dizer outra coisa. O verbo no passado
                  funciona nos dois: "Releu 3 obras" / "Reviu 3 obras". */}
              <p className="perfil-releituras-topo mono">
                ↺ {tipoDe(tipoRef).rePassado} {relidas.obras}{" "}
                {relidas.obras === 1 ? "obra" : "obras"}
                {" · "}
                {relidas.vezes} {relidas.vezes === 1 ? "vez" : "vezes"}
              </p>
              {/* O MESMO texto do selo do card, e não "4×": o cabeçalho
                  conta releituras (6) e a linha contaria leituras (4+3+2
                  = 9), convidando a uma soma que não fecha. Um ordinal
                  não se soma, e é o que a pessoa já viu na estante. */}
              <div className="perfil-legend mono">
                {campeas.map(({ obra }) => (
                  <div className="perfil-legend-row" key={obra.id}>
                    <span className="perfil-legend-label">{obra.name}</span>
                    <span className="perfil-legend-val">{seloDeReleitura(obra)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {mostrarBotao && (
        <button className="perfil-btn-detail" onClick={abrirStats}>
          Ver estatísticas detalhadas
        </button>
      )}
    </Modulo>
  );
}
