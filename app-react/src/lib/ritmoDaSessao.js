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

// ---------- o recibo: o ritmo sem a frase ----------
// "≈ 6,2 min/cap", o terceiro número do recibo de fim de sessão. É o
// mesmo arredondamento da frase de cima (inteiro a partir de 10, uma casa
// abaixo disso), só que curto, porque mora num quadrado ao lado de "+5
// cap." e "31 min".
//
// Filme conta em minutos, e "min por min" não é ritmo de nada: ali o
// recibo mostra um traço. Sem avanço ou sem um minuto inteiro também.
export function ritmoCurto(minutos, lidos, unidade) {
  const tempo = Number(minutos);
  const quantos = Number(lidos);
  if (!(tempo > 0) || !(quantos > 0) || !unidade || unidade === "min") return null;
  const porUnidade = tempo / quantos;
  const arred = porUnidade >= 10 ? Math.round(porUnidade) : Math.round(porUnidade * 10) / 10;
  return `≈ ${String(arred).replace(".", ",")} min/${String(unidade).replace(/\.$/, "")}`;
}

// ---------- o tempo da sessão, dito como se diz ----------
// "31 min", "1 h 05 min". Minuto inteiro, e não o relógio com segundos:
// o recibo é o que a pessoa lembra da sessão, e ninguém lembra que leu
// por 31:07. Menos de um minuto é dito com todas as letras, em vez de um
// "0 min" que parece erro.
export function tempoDaSessao(ms) {
  const minutos = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
  if (minutos < 1) return "menos de 1 min";
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas} h ${String(resto).padStart(2, "0")} min` : `${horas} h`;
}

// ---------- o relógio da sessão, que começa no zero ----------
// "00:00", "18:42", "01:05:09". É o `formatarDuracao` dos cronômetros com
// uma diferença só: ele ARREDONDA PARA BAIXO. O regressivo arredonda para
// cima, e está certo — "00:01" até o último instante é o que um
// cronômetro que acaba deve dizer. O progressivo, com a mesma conta,
// nascia em "00:01" um instante depois de começar, e um relógio que
// começa no um parece quebrado.
export function relogioDaSessao(ms) {
  const segundos = Math.floor(Math.max(0, Number(ms) || 0) / 1000);
  const horas = Math.floor(segundos / 3600);
  const dois = (n) => String(n).padStart(2, "0");
  const resto = `${dois(Math.floor((segundos % 3600) / 60))}:${dois(segundos % 60)}`;
  return horas ? `${dois(horas)}:${resto}` : resto;
}
