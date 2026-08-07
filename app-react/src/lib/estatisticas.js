// ---------- Estatísticas da estante ----------
// Uma função pura por métrica. Nada de React, nada de Supabase, nada de
// consulta: recebe a lista de obras e devolve número.
//
// ---------- o que este arquivo NÃO faz ----------
// Não filtra arquivadas. Quem chama passa a lista já ativa (o hook
// `useObrasAtivas` existe justamente para isso, e a regra mora em
// lib/arquivo.js). Filtrar de novo aqui criaria uma segunda definição de
// "obra que conta" — e quando as duas divergissem, ninguém saberia qual
// está certa.
//
// ---------- a escala das notas ----------
// `obras.rating` vai de 0 a 10, e cada unidade é MEIA estrela: 10 é o
// cinco estrelas cheio (ver components/Estrelas.jsx). Zero não é "nota
// zero", é "não avaliei" — o app nunca grava zero como avaliação, e é
// por isso que todo cálculo aqui começa descartando o que não é > 0.

// Abaixo disso, desvio padrão é ruído com aparência de precisão: com
// três notas, uma obra que você odiou muda o número inteiro. A tela
// mostra a média e diz que ainda faltam notas, em vez de desenhar uma
// dispersão que não significa nada.
export const MINIMO_NOTAS = 5;

// As notas que valem, na ordem em que apareceram. Sai daqui, e não de um
// `.filter()` em cada função, para "o que conta como nota" ter uma
// definição só.
export function notasDe(obras) {
  const notas = [];
  for (const o of obras || []) {
    const n = Number(o && o.rating);
    if (isFinite(n) && n > 0) notas.push(Math.min(10, n));
  }
  return notas;
}

// ---------- Histograma ----------
// Dez faixas, de 1 a 10. É o gráfico que mais diz sobre uma pessoa: quem
// só dá 8, 9 e 10 aparece na hora.
//
// A nota é arredondada para o inteiro mais próximo porque a importação
// do AniList traz decimal (9.5 numa escala de 0-10), e o app só oferece
// meia estrela — sem arredondar, essas obras cairiam fora de todas as
// faixas e sumiriam do gráfico sem deixar rastro.
//
// `maximo` volta junto porque quem desenha a barra precisa da escala, e
// calcular isso no componente seria a regra vazando para a tela.
export function histogramaDeNotas(obras) {
  const notas = notasDe(obras);
  const barras = Array.from({ length: 10 }, (_, i) => ({ nota: i + 1, n: 0 }));

  for (const n of notas) {
    const faixa = Math.min(10, Math.max(1, Math.round(n)));
    barras[faixa - 1].n++;
  }

  return {
    barras,
    total: notas.length,
    maximo: barras.reduce((m, b) => Math.max(m, b.n), 0),
  };
}

// ---------- Média e desvio ----------
// Desvio POPULACIONAL (divide por n, não por n-1). A diferença importa e
// a escolha é deliberada: aqui não se estima a dispersão de um universo
// maior a partir de uma amostra — estas SÃO todas as notas que a pessoa
// deu. Descrever o conjunto inteiro é exatamente o caso do divisor n.
export function mediaEDesvio(obras) {
  const notas = notasDe(obras);
  const n = notas.length;
  if (!n) return { n: 0, media: null, desvio: null, suficiente: false };

  const media = notas.reduce((a, b) => a + b, 0) / n;
  const variancia = notas.reduce((s, x) => s + (x - media) * (x - media), 0) / n;

  return {
    n,
    media: arredondar(media),
    desvio: arredondar(Math.sqrt(variancia)),
    // A porta única do "dado insuficiente". Quem desenha pergunta isto e
    // não recalcula o limite — dois lugares decidindo o mesmo iam
    // divergir no dia em que o número mudasse.
    suficiente: n >= MINIMO_NOTAS,
  };
}

const arredondar = (x) => Math.round(x * 10) / 10;

// ---------- A frase ----------
// Um número sozinho não diz nada para quem não pensa em desvio padrão.
// "1.9" não significa nada; "suas notas variam bastante" significa.
//
// Devolve null quando não há nota suficiente, em vez de uma frase
// hedged do tipo "talvez você goste de tudo": afirmar pouco com pouca
// certeza é pior do que não afirmar. A tela mostra o convite a avaliar
// mais obras.
export function fraseDeNotas({ n, media, desvio, suficiente }) {
  if (!suficiente || media === null) return null;

  // A dispersão vem primeiro porque é a que mais surpreende quem lê: a
  // média é intuitiva, o espalhamento não.
  const espalhamento = desvio < 1 ? "concentradas" : desvio > 2.2 ? "espalhadas" : "variadas";

  if (espalhamento === "concentradas") {
    if (media >= 8.5) {
      return `Você dá nota alta para quase tudo — média ${media}, e quase todas as ${n} notas perto dela.`;
    }
    return `Suas ${n} notas ficam quase todas perto de ${media}: você pontua com régua estável.`;
  }

  if (espalhamento === "espalhadas") {
    return `Média ${media}, mas suas notas vão de um extremo ao outro — você separa bem o que ama do que só terminou.`;
  }

  if (media >= 8.5) return `Média ${media}: você é generoso, com algumas exceções.`;
  if (media <= 6) return `Média ${media}: você é exigente com nota.`;
  return `Média ${media}, com variação saudável entre as ${n} notas.`;
}

// ---------- Contra a média dos amigos ----------
// Separada da frase acima porque depende de um dado que pode não existir:
// amigo nenhum, ou amigos que não avaliam. Nesse caso devolve null e a
// tela simplesmente não mostra a linha — em vez de "0.0 acima da média",
// que soaria como um fato.
//
// A diferença só é dita quando passa de meia estrela (0.5 na escala de
// 10). Abaixo disso é empate, e chamar de "acima" um 0.1 seria dar
// significado a ruído.
export function contraAmigos(media, mediaAmigos) {
  if (media === null || mediaAmigos === null || mediaAmigos === undefined) return null;
  const deles = Number(mediaAmigos);
  if (!isFinite(deles) || deles <= 0) return null;

  const diff = arredondar(media - deles);
  if (Math.abs(diff) < 0.5)
    return { diff, texto: `Na média dos seus amigos (${arredondar(deles)}).` };

  return {
    diff,
    texto:
      diff > 0
        ? `${diff} acima da média dos seus amigos (${arredondar(deles)}).`
        : `${Math.abs(diff)} abaixo da média dos seus amigos (${arredondar(deles)}).`,
  };
}

// ---------- Quantas faltam ----------
// Para a tela poder dizer "faltam 2 notas" em vez de "dados
// insuficientes", que não diz o que fazer.
export const faltamParaDesvio = (n) => Math.max(0, MINIMO_NOTAS - (Number(n) || 0));
