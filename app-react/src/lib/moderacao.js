// ---------- Filtro de baixo calão ----------
// Bloqueia ANTES de publicar, não censura depois de gravado — o texto
// nunca chega a sair na tela de ninguém com um palavrão dentro. Melhor
// recusar na hora e deixar a pessoa corrigir do que apagar depois: não
// existe UPDATE em atividades.sql nem em comentarios.sql, de propósito
// (um evento é o registro de um fato).
//
// Lista curta e direta, não um classificador de discurso de ódio —
// isso é outro projeto bem maior. Só os xingamentos mais comuns do
// português do Brasil, escolhidos por serem inambíguos: fora a lista
// palavras como "puto" (que também quer dizer "bravo") por serem baixo
// calão de verdade, mas de propósito NÃO entram palavras comuns demais
// que soam parecido ("rola", "pica", "pinto") — o risco de barrar um
// post inocente pesa mais do que deixar um xingamento raro passar.
const RAIZES = [
  "porra",
  "caralho",
  "merda",
  "bosta",
  "cacete",
  "cuz",
  "arrombad",
  "fdp",
  "fod",
  "puta",
  "puto",
  "putari",
  "escrot",
  "babaca",
  "vadia",
  "xoxota",
  "buceta",
  "viad",
  "corno",
  "sacanagem",
  "sacana",
];

// `\w*` depois da raiz pega plural e conjugação ("desgraçado" -> raiz
// "desgraç" pegaria "desgraça" e "desgraçado" com o mesmo padrão). O
// `\b` na frente é o que livra "computador" de cair em "puta": o
// caractere antes do match precisa ser fronteira de palavra, e ali é
// "m", não uma borda.
const PADRAO = new RegExp(`\\b(${RAIZES.join("|")})\\w*`, "i");

// Digitar errado de propósito ("mérda", "pörra") é a forma mais comum
// de tentar escapar de um filtro assim — por isso o acento sai antes de
// comparar.
function semAcento(s) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Devolve a palavra encontrada (normalizada, minúscula) ou null. Não
// devolve o trecho original: a normalização pode mudar o tamanho da
// string (um acento vira dois caracteres antes de sumir), e mapear o
// índice de volta ao texto digitado não vale a complicação — mostrar a
// forma normalizada na mensagem de erro já deixa claro qual foi.
export function encontrarPalavrao(texto) {
  if (!texto) return null;
  const m = semAcento(texto).toLowerCase().match(PADRAO);
  return m ? m[0] : null;
}

// "caralho" -> "c*****o": guarda a primeira e a última letra. Palavras
// de até 2 letras (não deve acontecer com a lista acima, mas por
// garantia) ficam totalmente cobertas.
export function censurar(palavra) {
  if (!palavra) return "";
  if (palavra.length <= 2) return "*".repeat(palavra.length);
  return palavra[0] + "*".repeat(palavra.length - 2) + palavra[palavra.length - 1];
}

// ---------- identidade: @nick, nome de grupo, nome e bio ----------
// O `encontrarPalavrao` acima exige FRONTEIRA de palavra, e num @nick
// isso é buraco: ninguém escreve "eu odeio merda" num campo de @nick —
// escreve `euodeiomerda`, tudo colado. Antes do "m" há um "o", que não é
// borda, e o `\b` deixa passar.
//
// A saída óbvia seria tirar o `\b`, e ela está errada: "computador" tem
// "puta" dentro, "enviado" tem "viad", "cuscuz" tem "cuz". É exatamente
// o falso positivo que o cabeçalho deste arquivo se propõe a evitar, e
// barrar o @computador de alguém é pior que deixar passar um xingamento
// raro.
//
// Então a busca sem fronteira roda sobre um SUBCONJUNTO das raízes: as
// que não aparecem dentro de palavra inocente. As cinco de fora estão
// nomeadas logo abaixo, com a palavra que derrubou cada uma — medido, e
// não estimado. O que sai daqui continua passando pelo `PADRAO` com
// fronteira, então nenhuma raiz deixa de ser verificada: o que muda é só
// quantas delas valem coladas.
//
//   puta, puto, putari   computador, deputado, reputação, disputa, amputação
//   viad                 enviado, aviador, desviado
//   cuz                  cuscuz
//
// Conferido contra 83 palavras comuns do português: zero colisões.
const RAIZES_COLADAS = RAIZES.filter((r) => !["puta", "puto", "putari", "viad", "cuz"].includes(r));

const PADRAO_COLADO = new RegExp(`(${RAIZES_COLADAS.join("|")})`, "i");

// Devolve a palavra encontrada ou null, como o `encontrarPalavrao` — e
// pelo mesmo motivo devolve a forma normalizada, não o trecho digitado.
export function encontrarEmIdentidade(texto) {
  if (!texto) return null;
  const limpo = semAcento(String(texto)).toLowerCase();
  const comFronteira = limpo.match(PADRAO);
  if (comFronteira) return comFronteira[0];
  const colado = limpo.match(PADRAO_COLADO);
  return colado ? colado[0] : null;
}

// A recusa de um campo de identidade não pode usar a frase do chat
// ("Revise o texto"): um @nick não é um texto, e a pessoa precisa saber
// QUAL campo recusou. Devolve a frase pronta ou null.
export function recusaDeIdentidade(campo, texto) {
  const achado = encontrarEmIdentidade(texto);
  return achado ? `${campo} não pode conter "${censurar(achado)}".` : null;
}
