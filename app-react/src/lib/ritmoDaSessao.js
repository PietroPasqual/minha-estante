// ---------- o ritmo, dito em palavras ----------
// "~4 min por capítulo" e, com o total conhecido, quanto falta nesse
// ritmo. Só com avanço de verdade e pelo menos um minuto de sessão: sem
// isso a conta divide por zero ou mente.
//
// Este arquivo é portado para o app (app-mobile/src/nucleo/ritmoDaSessao.ts)
// e conferido por vetor (vetores/ritmo-sessao.json): mudar uma frase aqui
// sem regenerar o vetor faz o CI do app acusar a deriva.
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

// ---------- o ritmo enquanto se lê ----------
// A mesma conta, viva: "+4 cap. · 24 min · ≈ 6 min por capítulo — nesse
// ritmo, o fim fica a ~28 h". Antes ela só aparecia na pergunta de
// encerrar, depois de a leitura acabar — justamente quando ela já não
// mudava nada.
//
// Sem avanço não há frase (a tela diz "nada registrado ainda"). Com
// avanço e menos de um minuto, a frase existe sem o ritmo: dividir 40
// segundos por um capítulo daria um "0,7 min por capítulo" que é ruído.
export function resumoDaSessao(minutos, antes, depois, total, unidade, unidadeLonga) {
  const lidos = Number(depois) - Number(antes);
  if (!(lidos > 0)) return null;
  const inteiros = Math.max(0, Math.floor(Number(minutos) || 0));
  const tempo = inteiros >= 1 ? `${inteiros} min` : "menos de 1 min";
  const base = `+${Number(lidos.toFixed(2))} ${unidade} · ${tempo}`;
  const ritmo = ritmoDaSessao(inteiros, antes, depois, total, unidadeLonga);
  return ritmo ? `${base} · ${ritmo}` : base;
}

// ---------- o tamanho do passo, por tipo de obra ----------
// Quem lê cinco capítulos num site e volta precisa de UM toque, e não de
// cinco. O salto é +5 para o que se conta em capítulos e episódios; livro
// (páginas) e filme (minutos) andam de 10 em 10, porque 5 páginas é um
// passo pequeno demais para valer um botão.
//
// Recebe o `tipo` cru da obra ("livro", "filme"…), e não a tabela TIPOS:
// é o que deixa esta conta igual nas duas plataformas sem que as duas
// tabelas precisem ter o mesmo formato.
const UNIDADE_GRANDE = new Set(["livro", "filme"]);

export const saltoDaSessao = (tipo) => (UNIDADE_GRANDE.has(tipo) ? 10 : 5);

// As metas rápidas ("+3 · +5 · +10 nesta sessão"), na escala da unidade:
// três capítulos é uma meta; três páginas, não.
export function metasDaSessao(tipo) {
  if (tipo === "livro") return [10, 25, 50];
  if (tipo === "filme") return [15, 30, 60];
  return [3, 5, 10];
}

// ---------- quanto da meta já foi ----------
// A barra fina do card ("2 / 5 cap.") e o selo de meta batida. O avanço
// pode passar da meta — quem bateu 5 e leu 7 leu 7 —, mas a barra para
// cheia. Sem meta, ou com uma que não é meta, não há barra.
export function progressoDaMeta(feito, meta) {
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
