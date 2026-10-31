// ---------- Nota por estrelas ----------
// 5 estrelas, cada metade vale 1 ponto (escala 1–10).
// Clicar na metade esquerda dá meia estrela; na direita, cheia.
//
// `rotuladoPor` recebe o id do rótulo "Nota" que fica acima. São dez
// botões soltos, e sem o grupo rotulado um leitor de tela anuncia "Nota
// 1", "Nota 2"… sem dizer de que obra nem do quê — o rótulo visual era
// um `<label>` que não apontava para controle nenhum.
import { useRef } from "react";
import { IconEstrela } from "./Icons";

// ---------- a estrela é o SVG do app, e não o caractere ★ ----------
// O glifo ★ não existe nem na Archivo nem na Anton: o Windows e o Android
// o desenhavam com a fonte de reserva, gordo e torto — o mesmo motivo de
// o favorito do card já usar `IconEstrela`. A meia estrela é a estrela
// cheia recortada ao meio por CSS (`clip-path`), sem gradiente no SVG, que
// precisaria de um `id` único por estrela.
//
// ---------- e dá para arrastar o dedo ----------
// Acertar a metade de 22px de uma estrela para dar nota ímpar exigia mira.
// Arrastando sobre as estrelas a nota segue o dedo, de meio em meio ponto.
// Depois de arrastar, o clique que o navegador dispara ao soltar é
// ignorado — senão soltar sobre a metade já marcada apagava a nota.
export default function Estrelas({ valor, onChange, rotuladoPor }) {
  const n = Number(valor) || 0;
  const grupo = useRef(null);
  const arrastou = useRef(false);
  const origem = useRef(null);

  const notaEm = (x) => {
    const estrelas = grupo.current?.querySelectorAll(".star");
    if (!estrelas?.length) return null;
    const caixas = [...estrelas].map((e) => e.getBoundingClientRect());
    if (x <= caixas[0].left) return 1;
    for (let i = 0; i < caixas.length; i++) {
      if (x <= caixas[i].right) return i * 2 + (x < (caixas[i].left + caixas[i].right) / 2 ? 1 : 2);
    }
    return 10;
  };
  const aoMover = (e) => {
    if (e.buttons !== 1 || origem.current === null) return;
    if (!arrastou.current && Math.abs(e.clientX - origem.current) < 6) return;
    arrastou.current = true;
    const nota = notaEm(e.clientX);
    if (nota !== null && nota !== n) onChange(nota);
  };

  return (
    <div
      className="rating-chips"
      role="group"
      aria-labelledby={rotuladoPor}
      ref={grupo}
      onPointerDown={(e) => {
        arrastou.current = false;
        origem.current = e.clientX;
      }}
      onPointerMove={aoMover}
      onPointerUp={() => {
        origem.current = null;
      }}
    >
      {Array.from({ length: 5 }, (_, i) => {
        const base = i * 2;
        const classe = n >= base + 2 ? "cheia" : n === base + 1 ? "meia" : "";
        return (
          <span className={`star ${classe}`} key={i}>
            <button
              type="button"
              className="star-half l"
              aria-label={`Nota ${base + 1}`}
              onClick={() => {
                if (arrastou.current) return void (arrastou.current = false);
                onChange(n === base + 1 ? "" : base + 1);
              }}
            />
            <button
              type="button"
              className="star-half r"
              aria-label={`Nota ${base + 2}`}
              onClick={() => {
                if (arrastou.current) return void (arrastou.current = false);
                onChange(n === base + 2 ? "" : base + 2);
              }}
            />
            <span className="star-ico" aria-hidden="true">
              <IconEstrela className="star-vazia" />
              <IconEstrela className="star-cheia-ico" />
            </span>
          </span>
        );
      })}
      <button
        type="button"
        className="rating-limpar"
        title="Limpar nota"
        onClick={() => onChange("")}
      >
        ✕
      </button>
      <span className="rating-num mono">{n ? `${n}/10` : ""}</span>
    </div>
  );
}
