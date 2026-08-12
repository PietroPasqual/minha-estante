import { useState } from "react";
import { motion, useDragControls } from "motion/react";
import { useStore } from "../../store/useStore";
import { STATUS, statusLabel, fmtChap, tipoDe } from "../../lib/helpers";
import { IconeTipo } from "../../components/Icons";
import { colunaNoPonto, pontoDoArraste } from "../../lib/kanban";
import { ehToque } from "../../lib/media";

// ---------- Quadro Kanban ----------
// Arrastar um cartão para outra coluna muda o status da obra.
// Usa o drag do Motion; no celular as colunas rolam na horizontal.
//
// ---------- no celular o arraste sai SÓ da alça ----------
// O quadro era impossível de percorrer no celular: "não consegui chegar
// ao outro lado da lista porque fiquei pegando obra sem querer".
//
// A causa é o `touch-action: none` que o arraste exige. Ele diz ao
// navegador "nunca role a partir daqui", e no celular o cartão ocupa
// quase toda a superfície da coluna (`.kb-col { flex: 0 0 78% }`) —
// então praticamente todo toque virava arraste, e a rolagem horizontal
// do `.kanban` nunca recebia o gesto.
//
// É o MESMO defeito que o modal já teve, com a mesma solução: o Motion
// marca o elemento arrastável com `touch-action`, e a saída é
// `dragListener={false}` + `dragControls`, com o gesto partindo de uma
// alça pequena. Ver o cabeçalho de components/Modal.jsx.
//
// No computador não há conflito — o quadro é grid de três colunas, sem
// rolagem — então lá o cartão inteiro continua arrastando e a alça nem
// aparece. Mesma escolha que o modal faz com a alça dele.
function Cartao({ obra, novos }) {
  // seletores por campo: `useStore()` sem seletor assinava o estado
  // inteiro e redesenhava todo cartão do quadro a cada toast
  const mudarStatus = useStore((s) => s.mudarStatus);
  const abrirForm = useStore((s) => s.abrirForm);
  const [arrastando, setArrastando] = useState(false);
  // `pointer: coarse` e não largura de tela: um tablet deitado passa dos
  // 559px e continua sendo dedo. Lido uma vez, no primeiro desenho — o
  // tipo de ponteiro não muda no meio da sessão.
  const [toque] = useState(ehToque);
  const controles = useDragControls();

  return (
    <motion.article
      layout
      layoutId={obra.id}
      className={`kb-card ${arrastando ? "arrastando" : ""}`}
      drag
      dragListener={!toque}
      dragControls={controles}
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
        {/* A alça: único ponto do cartão que segura o toque. Fica no topo
            à direita, longe do polegar que rola — e o resto do cartão
            volta a ser rolagem e toque para abrir. */}
        {toque && (
          <span
            className="kb-alca"
            onPointerDown={(e) => controles.start(e)}
            aria-hidden="true"
            title="Arraste para mudar de coluna"
          >
            ⠿
          </span>
        )}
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
  // lendo, comecar, em_pausa, finalizado — na ordem de lib/helpers.js.
  // O comentário aqui dizia "comecar, lendo, finalizado": três nomes, na
  // ordem trocada, de antes de o `em_pausa` existir. Uma lista escrita à
  // mão ao lado de um `Object.keys` sempre acaba assim; a contagem certa
  // agora é assunto do kanban-colunas.test.js.
  const colunas = Object.keys(STATUS);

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
