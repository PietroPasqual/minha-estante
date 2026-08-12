import { useEffect, useMemo } from "react";
import { useStore } from "../../store/useStore";
import { fmtChap, tipoDe } from "../../lib/helpers";
import Modal from "../../components/Modal";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { escrever } from "../../lib/armazenamento";

// ---------- Estante Wrapped ----------
// Retrospectiva em cards deslizáveis, montada a partir das obras.
//
// ---------- uma cor por cartão ----------
// Os oito saíam do mesmo gradiente verde-azulado. Num carrossel isso
// custa caro: deslizar não parecia AVANÇAR, porque o que entrava era
// igual ao que saiu. As cores vêm da paleta que o app já usa nos status
// e nos selos — nenhuma nova —, e o ciclo é por índice, então
// acrescentar um slide não repinta os outros.
const CORES = ["--social", "--red", "--blue", "--purple", "--green", "--gold"];
export default function WrappedModal() {
  const fecharWrapped = useStore((s) => s.fecharWrapped);
  const obras = useObrasAtivas();

  // marca a conquista "Retrospectiva" na primeira vez
  useEffect(() => {
    escrever("achv:wrapped", "1");
  }, []);

  const slides = useMemo(() => {
    const totalCaps = obras.reduce((s, o) => s + (Number(o.chapter) || 0), 0);
    const finalizadas = obras.filter((o) => o.status === "finalizado").length;
    const notas = obras.map((o) => Number(o.rating)).filter((n) => !isNaN(n) && n > 0);
    const media = notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(1) : "—";

    const maisLida = [...obras].sort((a, b) => (b.chapter || 0) - (a.chapter || 0))[0];
    const melhorNota = [...obras].filter((o) => o.rating).sort((a, b) => b.rating - a.rating)[0];

    const contTags = {};
    obras.forEach((o) =>
      (o.tags || []).forEach((t) => {
        contTags[t] = (contTags[t] || 0) + 1;
      })
    );
    const topTag = Object.entries(contTags).sort((a, b) => b[1] - a[1])[0];

    const contTipos = {};
    obras.forEach((o) => {
      const k = o.tipo || "manga";
      contTipos[k] = (contTipos[k] || 0) + 1;
    });
    const topTipo = Object.entries(contTipos).sort((a, b) => b[1] - a[1])[0];

    return [
      { emoji: "📚", num: obras.length, txt: "obras na sua estante" },
      { emoji: "🔥", num: fmtChap(totalCaps), txt: "capítulos/episódios acompanhados" },
      { emoji: "🏁", num: finalizadas, txt: "obras finalizadas" },
      maisLida && {
        emoji: "👑",
        num: "",
        titulo: "Sua obra mais avançada:",
        destaque: maisLida.name,
        sub: `${fmtChap(maisLida.chapter)} ${tipoDe(maisLida).unidade}`,
      },
      // via tipoDe, que cai em "mangá" no desconhecido: um backup com um
      // tipo que o app não conhece derrubava a retrospectiva inteira em
      // TIPOS[k].emoji — e a importação aceita o que vier no arquivo
      topTipo && {
        emoji: tipoDe({ tipo: topTipo[0] }).emoji,
        num: "",
        titulo: "Seu formato favorito:",
        destaque: tipoDe({ tipo: topTipo[0] }).label,
        sub: `${topTipo[1]} obras`,
      },
      topTag && {
        emoji: "🏷️",
        num: "",
        titulo: "Seu gênero mais presente:",
        destaque: `#${topTag[0]}`,
        sub: `${topTag[1]} obras`,
      },
      melhorNota && {
        emoji: "⭐",
        num: "",
        titulo: "Sua nota mais alta:",
        destaque: melhorNota.name,
        sub: `${melhorNota.rating}/10`,
      },
      {
        emoji: "✨",
        num: "",
        titulo: "Nota média geral:",
        destaque: media,
        sub: "Continue enchendo essa estante!",
      },
    ].filter(Boolean);
  }, [obras]);

  return (
    <Modal onClose={fecharWrapped} className="wrapped-modal" rotulo="Retrospectiva">
      <h2 className="display">✨ Estanty Wrapped</h2>

      <div className="wrapped-scroll">
        {slides.map((s, i) => (
          <div
            className="wrapped-card"
            key={i}
            style={{ "--wrap-cor": `var(${CORES[i % CORES.length]})` }}
          >
            {/* Quantos são e onde estou. A barra de rolagem do carrossel
                é escondida (`scrollbar-width: none`), então sem isto a
                única pista de que há mais cartões é a beirada do
                próximo aparecendo — e no último não há nem isso.
                Estático de propósito: um contador que segue a rolagem
                pediria um listener de scroll para responder a mesma
                pergunta que o índice já responde. */}
            <span className="wrapped-passo mono">
              {i + 1} / {slides.length}
            </span>
            <div className="wrapped-emoji">{s.emoji}</div>
            {s.num !== "" && <div className="wrapped-num display">{s.num}</div>}
            <div className="wrapped-txt">
              {s.titulo && (
                <>
                  {s.titulo}
                  <br />
                </>
              )}
              {s.destaque ? <strong>{s.destaque}</strong> : s.txt}
              {s.sub && (
                <>
                  <br />
                  <small>{s.sub}</small>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={fecharWrapped}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
