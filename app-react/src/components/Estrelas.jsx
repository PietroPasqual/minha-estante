// ---------- Nota por estrelas ----------
// 5 estrelas, cada metade vale 1 ponto (escala 1–10).
// Clicar na metade esquerda dá meia estrela; na direita, cheia.
//
// `rotuladoPor` recebe o id do rótulo "Nota" que fica acima. São dez
// botões soltos, e sem o grupo rotulado um leitor de tela anuncia "Nota
// 1", "Nota 2"… sem dizer de que obra nem do quê — o rótulo visual era
// um `<label>` que não apontava para controle nenhum.
export default function Estrelas({ valor, onChange, rotuladoPor }) {
  const n = Number(valor) || 0;

  return (
    <div className="rating-chips" role="group" aria-labelledby={rotuladoPor}>
      {Array.from({ length: 5 }, (_, i) => {
        const base = i * 2;
        const classe = n >= base + 2 ? "cheia" : n === base + 1 ? "meia" : "";
        return (
          <span className={`star ${classe}`} key={i}>
            <button
              type="button"
              className="star-half l"
              aria-label={`Nota ${base + 1}`}
              onClick={() => onChange(n === base + 1 ? "" : base + 1)}
            />
            <button
              type="button"
              className="star-half r"
              aria-label={`Nota ${base + 2}`}
              onClick={() => onChange(n === base + 2 ? "" : base + 2)}
            />
            <span className="star-ico">★</span>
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
