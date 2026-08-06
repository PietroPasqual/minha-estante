// ---------- Onde o cartão foi solto ----------
// A conta ficava dentro do componente, com document.elementFromPoint —
// que devolvia o próprio cartão arrastado (ele segue o ponteiro e fica
// por cima). A coluna dele é a de origem, então a comparação "mudou de
// coluna?" dava sempre não e arrastar nunca mudava o status.
// Aqui é geometria pura: qual retângulo contém o ponto.

export function colunaNoPonto(x, y, colunas) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const achada = (colunas || []).find(
    ({ rect }) => rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
  );
  return achada ? achada.col : null;
}

// Coordenadas do ponteiro no fim do arraste, em espaço de janela.
// O evento nativo é o mais confiável; o `point` do Motion serve de
// reserva para quando ele não traz clientX (toque em navegador antigo).
export function pontoDoArraste(evento, info) {
  const toque = evento && evento.changedTouches && evento.changedTouches[0];
  const x = evento?.clientX ?? toque?.clientX ?? info?.point?.x;
  const y = evento?.clientY ?? toque?.clientY ?? info?.point?.y;
  return { x, y };
}
