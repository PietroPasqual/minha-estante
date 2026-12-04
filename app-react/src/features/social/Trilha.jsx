import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { fmtChap, tipoDe, tempoRel } from "../../lib/helpers";
import { useTrilhas } from "../../hooks/useTrilhas";
import { IconBandeira, IconChatBalao, IconMedalha } from "../../components/Icons";
import Capa from "../../components/Capa";
import Segmentado from "../../components/Segmentado";

// Só as três primeiras posições ganham medalha; da quarta em diante o
// nome vai sozinho.
const POSICOES_COM_MEDALHA = 3;

// A frase que abre o card, e o recado que o botão leva junto. As duas
// saem do MESMO rival — o que está encostado em você, não o primeiro
// colocado: ficar em 4º e ler "199 atrás do líder" é um placar, não uma
// disputa.
function narrar(rival, un, nomeObra) {
  if (!rival) return null;
  const n = `${rival.n} ${un}`;
  if (rival.tipo === "empate")
    return {
      frase: `empatado com ${rival.nome}`,
      recado: `Empatados em ${nomeObra} 👀`,
    };
  if (rival.tipo === "atras")
    return {
      frase: `${n} atrás de ${rival.nome}`,
      recado: `Tô ${n} atrás de você em ${nomeObra} 👀`,
    };
  return {
    frase: `${n} à frente de ${rival.nome}`,
    recado: `Tô ${n} na frente em ${nomeObra} 😎`,
  };
}

// ---------- Trilha ----------
// Mostra, para cada obra que você e algum amigo têm em comum, quem está
// mais adiantado. A conta em si mora em lib/trilha.js: a aba do topo
// precisa do mesmo número para o contador.
//
// ---------- de placar para corrida ----------
// Antes ela dizia só quem estava em que capítulo, ordenado por
// quantidade de gente. Faltava tudo o que faz uma disputa: a distância
// (que é o número que se usa para decidir se lê mais um hoje), a ordem
// pela briga mais apertada, quem se mexeu, e um jeito de falar com quem
// está do outro lado.
export default function Trilha() {
  const carregarSocial = useStore((s) => s.carregarSocial);
  const abrirChat = useStore((s) => s.abrirChat);
  const { trilhas, carregando } = useTrilhas();
  const [recorte, setRecorte] = useState("ativa");

  useEffect(() => {
    carregarSocial();
  }, [carregarSocial]);

  if (carregando) return <div className="loading mono">carregando…</div>;

  if (!trilhas.length) {
    return (
      // A mesma caixa tracejada do Feed vazio: solta, a frase lia como um
      // parágrafo esquecido no alto da aba, sem moldura de "estado vazio".
      <p className="perfil-empty">
        Nenhuma obra em comum ainda. Quando você e um amigo acompanharem a mesma obra, ela aparece
        aqui com a comparação de capítulos.
      </p>
    );
  }

  // ---------- disputa ativa ou todas em comum ----------
  // Com trinta obras em comum (inclusive as pausadas e as terminadas há
  // anos) a corrida que importa — a que está acontecendo agora — se
  // perdia no meio da lista. "Disputa ativa" é o que VOCÊ está lendo:
  // é a corrida em que dá para ultrapassar alguém hoje.
  const ativas = trilhas.filter((t) => t.obra.status === "lendo");
  const filtro = recorte === "todas" || !ativas.length ? "todas" : recorte;
  const mostradas = filtro === "ativa" ? ativas : trilhas;

  return (
    <>
      {ativas.length > 0 && ativas.length < trilhas.length && (
        <Segmentado
          opcoes={[
            { id: "ativa", rotulo: `Disputa ativa · ${ativas.length}` },
            { id: "todas", rotulo: `Todas em comum · ${trilhas.length}` },
          ]}
          valor={filtro}
          onChange={setRecorte}
          rotulo="Quais obras da trilha mostrar"
          className="trilha-recorte"
        />
      )}
      <div className="cards">
        {mostradas.map(({ obra, partes, final, minhaPos, total, rival }) => {
          const maximo = Math.max(final || 0, ...partes.map((p) => p.cap), 1);
          // a unidade é da obra: numa trilha de anime, "cap." era o nome
          // errado do mesmo número que o card mostra como "EP."
          const un = tipoDe(obra).unidade;
          const disputa = narrar(rival, un, obra.name);
          return (
            <article className={`card st-${obra.status}`} key={obra.id}>
              <div className="trilha-head">
                <Capa url={obra.cover_url} nome={obra.name} tipo={obra.tipo} />
                <div style={{ minWidth: 0 }}>
                  <h3 className="card-title display">{obra.name}</h3>
                  <div className="pasta-meta mono">
                    {minhaPos}º de {total}
                    {final ? (
                      <>
                        {" "}
                        · <IconBandeira /> {un} {fmtChap(final)}
                      </>
                    ) : (
                      ""
                    )}
                  </div>
                </div>
              </div>

              {/* A linha da disputa e o botão andam juntos porque saem do
                mesmo rival: o recado do chat é a frase daqui, escrita do
                ponto de vista de quem vai receber. */}
              {disputa && (
                <div className={`trilha-disputa ${rival.tipo}`}>
                  <span className="trilha-disputa-frase">{disputa.frase}</span>
                  {rival.userId && (
                    <button
                      className="trilha-cutucar"
                      onClick={() => abrirChat("amigo", rival.userId, rival.nome, disputa.recado)}
                      title={`Cutucar ${rival.nome}`}
                    >
                      <IconChatBalao /> Cutucar
                    </button>
                  )}
                </div>
              )}

              <div className="trilha-rows">
                {partes.map((p, i) => (
                  <div className={`trilha-row ${p.eu ? "eu" : ""}`} key={p.nome + i}>
                    <span className="trilha-nome">
                      {/* Quem está em zero ainda não entrou na corrida:
                        medalha ali seria premiar quem só adicionou a
                        obra. O `aria-label` diz a posição em palavras —
                        a cor não pode ser a única forma de saber. */}
                      {p.cap > 0 && p.pos <= POSICOES_COM_MEDALHA && (
                        <IconMedalha
                          className={`trilha-medalha pos-${p.pos}`}
                          role="img"
                          aria-label={`${p.pos}º lugar`}
                        />
                      )}
                      <span className="trilha-nome-txt" title={p.nome}>
                        {p.nome}
                      </span>
                    </span>
                    <div className="trilha-bar">
                      <div
                        className={`trilha-fill ${p.eu ? "eu" : ""}`}
                        style={{ width: `${Math.min(100, (p.cap / maximo) * 100)}%` }}
                      />
                    </div>
                    <span className="trilha-cap mono">
                      {un} {fmtChap(p.cap)}
                    </span>
                    {/* Sem carimbo (obra de amigo importada sem data) a
                      coluna fica vazia em vez de sumir: as linhas têm de
                      continuar alinhadas entre si. */}
                    <span className="trilha-quando mono">{tempoRel(p.quando)}</span>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
