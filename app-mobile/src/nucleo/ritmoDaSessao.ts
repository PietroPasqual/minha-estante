// ---------- o ritmo da sessão, dito em palavras ----------
// Porte de `lib/ritmoDaSessao.js`, conferido por vetor
// (vetores/ritmo-sessao.json, ADR 0007). A frase é a da web, palavra por
// palavra: "≈ 6 min por capítulo — nesse ritmo, o fim fica a ~28 h".
//
// Só com avanço de verdade e pelo menos um minuto de sessão: sem isso a
// conta divide por zero ou mente.
export function ritmoDaSessao(
  minutos: number,
  antes: unknown,
  depois: unknown,
  total: unknown,
  unidadeLonga: string
): string | null {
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

// ---------- o ritmo enquanto se lê ----------
// A mesma conta, viva, no rodapé do card da obra: "+4 cap. · 24 min · ≈ 6
// min por capítulo — nesse ritmo, o fim fica a ~28 h". Sem avanço não há
// frase; com avanço e menos de um minuto, a frase existe sem o ritmo.
export function resumoDaSessao(
  minutos: unknown,
  antes: unknown,
  depois: unknown,
  total: unknown,
  unidade: string,
  unidadeLonga: string
): string | null {
  const lidos = Number(depois) - Number(antes);
  if (!(lidos > 0)) return null;
  const inteiros = Math.max(0, Math.floor(Number(minutos) || 0));
  const tempo = inteiros >= 1 ? `${inteiros} min` : "menos de 1 min";
  const base = `+${Number(lidos.toFixed(2))} ${unidade} · ${tempo}`;
  const ritmo = ritmoDaSessao(inteiros, antes, depois, total, unidadeLonga);
  return ritmo ? `${base} · ${ritmo}` : base;
}

// ---------- o tamanho do passo, por tipo de obra ----------
// +5 para o que se conta em capítulos e episódios; livro (páginas) e filme
// (minutos) andam de 10 em 10. Recebe o `tipo` cru da obra, e não a tabela
// de tipos: é o que deixa a conta igual nas duas plataformas.
const UNIDADE_GRANDE = new Set(["livro", "filme"]);

export const saltoDaSessao = (tipo: string | null | undefined): number =>
  UNIDADE_GRANDE.has(tipo ?? "") ? 10 : 5;

// As metas rápidas ("+3 · +5 · +10 nesta sessão"), na escala da unidade.
export function metasDaSessao(tipo: string | null | undefined): number[] {
  if (tipo === "livro") return [10, 25, 50];
  if (tipo === "filme") return [15, 30, 60];
  return [3, 5, 10];
}

// ---------- quanto da meta já foi ----------
// A barra fina ("2 / 5 cap.") e o selo de meta batida. O avanço pode
// passar da meta, mas a barra para cheia. Sem meta, não há barra.
export type ProgressoDaMeta = { feito: number; meta: number; fracao: number; batida: boolean };

export function progressoDaMeta(feito: unknown, meta: unknown): ProgressoDaMeta | null {
  const alvo = Number(meta);
  if (!Number.isFinite(alvo) || alvo <= 0) return null;
  const lidos = Math.max(0, Number(feito) || 0);
  return {
    feito: lidos,
    meta: alvo,
    fracao: Math.min(1, lidos / alvo),
    batida: lidos >= alvo,
  };
}
