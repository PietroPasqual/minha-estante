import { useState } from "react";
import { motion } from "motion/react";
import { useStore } from "../../store/useStore";
import { STATUS, statusLabel, fmtChap, tipoDe } from "../../lib/helpers";
import { IconeTipo } from "../../components/Icons";
import { colunaNoPonto, pontoDoArraste } from "../../lib/kanban";

// ---------- Quadro Kanban ----------
// Arrastar um cartão para outra coluna muda o status da obra.
// Usa o drag do Motion; no celular as colunas rolam na horizontal.
function Cartao({ obra, novos }) {
  // seletores por campo: `useStore()` sem seletor assinava o estado
  // inteiro e redesenhava todo cartão do quadro a cada toast
  const mudarStatus = useStore((s) => s.mudarStatus);
  const abrirForm = useStore((s) => s.abrirForm);
  const [arrastando, setArrastando] = useState(false);

  return (
    <motion.article
      layout
      layoutId={obra.id}
      className={`kb-card ${arrastando ? "arrastando" : ""}`}
      drag
      dragSnapToOrigin
      dragElastic={0.2}
      onDragStart={() => setArrastando(true)}
      onDragEnd={(e, info) => {
        setArrastando(false);
        // em qual coluna o cartão foi solto — por geometria, porque o
        // cartão arrastado fica sob o ponteiro e escondia a coluna de
        // destino de quem perguntasse ao elementFromPoint
        const { x, y } = pontoDoArraste(e, info);
        const colunas = [...document.querySelectorAll("[data-coluna]")].map((c) => ({
          col: c.dataset.coluna,
          rect: c.getBoundingClientRect(),
        }));
        const novo = colunaNoPonto(x, y, colunas);
        if (novo && novo !== obra.status) mudarStatus(obra.id, novo);
      }}
      onClick={() => !arrastando && abrirForm(obra)}
      whileDrag={{ scale: 1.04, zIndex: 5 }}
    >
      <div className="kb-topo">
        <span className="kb-tipo">
          <IconeTipo tipo={obra.tipo} />
        </span>
        {obra.favorite && <span className="kb-fav">★</span>}
        {novos > 0 && <span className="kb-novos">🆕 {novos}</span>}
      </div>
      <div className="kb-nome display">{obra.name}</div>
      <div className="kb-cap mono">
        {fmtChap(obra.chapter)}
        {obra.last_chapter ? ` / ${fmtChap(obra.last_chapter)}` : ""} {tipoDe(obra).unidade}
      </div>
    </motion.article>
  );
}

// ---------- as obras vêm de fora ----------
// Este componente chamava `useObrasAtivas()`, que só tira as arquivadas.
// Resultado: o quadro era o único modo que ignorava busca, tipo, tags,
// nota mínima e aba — os 140 cartões ficavam lá enquanto a busca dizia
// outra coisa. Agora quem manda a lista é o `Estante`, com o mesmo
// resultado que alimenta a Lista, a Grade e o Compacto.
//
// Inclusive a ABA: com "Lendo" escolhida, as outras duas colunas ficam
// vazias. É o que se pediu ao escolher a aba, e arrastar um cartão para
// uma coluna vazia continua funcionando — ele muda de status e sai do
// filtro, exatamente como sai da lista nos outros modos.
export default function Kanban({ obras = [] }) {
  const novidades = useStore((s) => s.novidades);
  const colunas = Object.keys(STATUS); // comecar, lendo, finalizado

  return (
    <div className="kanban">
      {colunas.map((col) => {
        const daColuna = obras.filter((o) => o.status === col);
        return (
          <section className="kb-col" data-coluna={col} key={col}>
            <header className={`kb-head ${col}`}>
              {statusLabel({ tipo: "manga" }, col)}
              <span className="count">{daColuna.length}</span>
            </header>
            <div className="kb-lista">
              {daColuna.length === 0 && <p className="kb-vazia">arraste um cartão para cá</p>}
              {daColuna.map((o) => (
                <Cartao obra={o} novos={novidades[o.id] || 0} key={o.id} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
