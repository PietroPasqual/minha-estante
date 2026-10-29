// ---------- o ritmo, dito em palavras ----------
// "~4 min por capítulo" e, com o total conhecido, quanto falta nesse
// ritmo. Só com avanço de verdade e pelo menos um minuto de sessão: sem
// isso a conta divide por zero ou mente.
export function ritmoDaSessao(minutos, antes, depois, total, unidadeLonga) {
  const lidos = Number(depois) - Number(antes);
  if (!(minutos > 0) || !(lidos > 0)) return null;
  const porUnidade = minutos / lidos;
  const arred = porUnidade >= 10 ? Math.round(porUnidade) : Math.round(porUnidade * 10) / 10;
  let frase = `≈ ${String(arred).replace(".", ",")} min por ${unidadeLonga.toLowerCase()}`;
  const faltam = Number(total) - Number(depois);
  if (Number(total) > 0 && faltam > 0) {
    const horas = (faltam * porUnidade) / 60;
    frase +=
      horas < 1
        ? ` — nesse ritmo, o fim fica a ${Math.max(1, Math.round(horas * 60))} min`
        : ` — nesse ritmo, o fim fica a ~${Math.round(horas)} h`;
  }
  return frase;
}
