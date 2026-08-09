// ---------- Marcos da sequência de leitura ----------
// A escada pedida: 10, 25, 50, e daí dobrando — 100, 200, 400, 800,
// 1600 e assim por diante.
//
// ---------- por que a escada é GERADA e não uma lista ----------
// Uma lista escrita à mão precisa de um fim, e todo fim aqui é
// arbitrário: quem chegasse ao último degrau nunca mais veria um marco,
// e ninguém perceberia — o app simplesmente pararia de comemorar. Com a
// escada gerada sob demanda, o próximo degrau existe sempre, e o custo é
// um laço que roda umas dez vezes.
//
// O começo (10, 25, 50) não segue a duplicação de propósito: no início a
// sequência é frágil e os degraus precisam estar perto, senão a primeira
// comemoração leva mais de três meses para acontecer.
const INICIO = [10, 25, 50];

// Todos os degraus até `teto`, em ordem. Existe separado porque é o que
// a tela usa para dizer "faltam X para o próximo".
export function escadaAte(teto) {
  const degraus = INICIO.filter((d) => d <= teto);
  let d = INICIO[INICIO.length - 1] * 2;
  while (d <= teto) {
    degraus.push(d);
    d *= 2;
  }
  return degraus;
}

// O maior marco que uma sequência de `dias` já alcançou. Zero antes do
// primeiro — e zero é a resposta certa, não "nenhum": quem tem 9 dias
// ainda não conquistou nada, e a tela precisa de um número para comparar.
export function marcoDe(dias) {
  const n = Number(dias) || 0;
  if (n < INICIO[0]) return 0;
  const escada = escadaAte(n);
  return escada[escada.length - 1] || 0;
}

// O próximo degrau, para a dica de "faltam X". Nunca devolve null: a
// escada não acaba.
export function proximoMarco(dias) {
  const n = Number(dias) || 0;
  if (n < INICIO[0]) return INICIO[0];
  let d = marcoDe(n);
  const proximo = INICIO.find((x) => x > d);
  return proximo !== undefined ? proximo : d * 2;
}

// ---------- o nível é o que a tela PINTA ----------
// A chama fica mais intensa a cada degrau, e o CSS precisa de um número
// pequeno e estável para escolher a intensidade. O nível é a posição na
// escada: 0 antes do primeiro marco, 1 em 10 dias, 2 em 25, e por aí.
//
// Tem TETO, ao contrário da escada: a partir de um ponto não há mais
// vermelho para intensificar, e continuar somando níveis geraria uma
// classe CSS que não existe — a chama voltaria ao normal justo em quem
// mais leu. O teto é o último nível desenhado.
export const NIVEL_MAXIMO = 8;

export function nivelDe(dias) {
  const marco = marcoDe(dias);
  if (!marco) return 0;
  return Math.min(escadaAte(marco).length, NIVEL_MAXIMO);
}

// Cruzou um degrau agora? Compara o antes com o depois em vez de olhar
// só o número de hoje — é o que separa "acabei de chegar aos 10" de
// "estou nos 10 desde a semana passada".
//
// A pessoa pediu a comemoração no momento da MUDANÇA, e é isso que esta
// função responde. Quem guarda o que já foi comemorado é o store; aqui
// não há memória, para a regra continuar pura e testável.
export function cruzouMarco(antes, depois) {
  const de = marcoDe(antes);
  const para = marcoDe(depois);
  return para > de ? para : 0;
}
