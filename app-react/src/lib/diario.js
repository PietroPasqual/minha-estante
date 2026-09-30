// ---------- O diário de leitura ----------
// A estante responde "o que eu tenho". O histórico de uma obra responde
// "como foi com ESTA". Faltava a pergunta que atravessa as duas:
//
//     o que eu andei lendo?
//
// Este arquivo monta a linha do tempo — começos e términos de todas as
// obras, em ordem, agrupados por mês. Nada aqui vai ao banco: sai tudo
// de `obras`, que a estante já carrega inteira.
//
// ---------- de onde vem cada evento ----------
//   começou     `inicioDaPrimeira` (lib/releitura.js), que concilia o
//               `created_at` com as datas que o contradizem
//   recomeçou   `obras.releituras[i]`   -> supabase/releituras.sql
//   terminou    `obras.finalizacoes[i]` -> supabase/finalizacoes.sql
//
// Os dois SQL são opcionais. Sem eles o diário não fica vazio: fica
// menor, com os começos que o `created_at` sustenta. Cada evento que
// falta é um evento que o banco não sabe — nenhum é inventado.

import { diaLocal } from "./datas";
import { tipoDe } from "./helpers";
import { datasDeFim, datasDeReleitura, inicioDaPrimeira, ordinal } from "./releitura";

// prettier-ignore
const MESES = [
  "janeiro", "fevereiro", "março",    "abril",   "maio",     "junho",
  "julho",   "agosto",    "setembro", "outubro", "novembro", "dezembro",
];

export function nomeDoMes(chave) {
  const [ano, mes] = String(chave).split("-");
  const nome = MESES[Number(mes) - 1];
  return nome ? `${nome} de ${ano}` : String(chave);
}

// O mesmo, com o dia na frente: "4 de janeiro de 2026".
//
// Aqui e não no `lib/datas.js` porque o que ele precisa é a tabela de
// MESES, que é desta casa. Mudá-la de lugar para o `datas.js` faria o
// diário importar de lá para escrever o próprio cabeçalho — um `import`
// a mais para não repetir um `split`.
//
// `toLocaleDateString` resolveria em uma linha e não é usado em lugar
// nenhum deste app: ele depende dos dados de idioma do aparelho, e num
// Android sem o locale pt-BR sai "January". A tabela escrita à mão é o
// preço de a tela dizer a mesma coisa em todo lugar.
/** @param {string} chave  "AAAA-MM-DD" */
export function diaPorExtenso(chave) {
  const [, , dia] = String(chave).split("-");
  const n = Number(dia);
  return n ? `${n} de ${nomeDoMes(chave)}` : nomeDoMes(chave);
}

const instante = (iso) => {
  const t = new Date(iso).getTime();
  return isNaN(t) ? null : t;
};

// ---------- quem ainda não começou ----------
// Toda obra tem `created_at`, inclusive a que entrou na lista de
// "quero ler um dia" e nunca foi aberta. Sem esta guarda, adicionar
// quarenta obras numa tarde encheria o diário de quarenta "começou a
// ler" que não aconteceram — e o diário passaria a ser sobre quando a
// pessoa MEXEU no app, não sobre o que ela leu.
//
// A guarda é conservadora de propósito: só cala quando TODOS os sinais
// dizem que nada aconteceu. Basta um capítulo marcado, um término ou
// uma releitura para a obra entrar.
//
// Dropado passa pela MESMA guarda: ele vale com ou sem progresso
// (pedido do dono, 27/09), e uma obra largada antes do primeiro
// capítulo não foi começada — dizer "começou a ler" seria inventar. A
// dropada com progresso entra normalmente. E o diário não ganha um
// evento "dropou": ele é feito de DATAS guardadas (registro, términos,
// releituras), e dropar não carimba data nenhuma — o `updated_at` muda
// a cada capítulo e não diria quando a pessoa parou.
function nuncaComecou(obra) {
  if (!obra || (obra.status !== "comecar" && obra.status !== "dropado")) return false;
  if (datasDeFim(obra).length || datasDeReleitura(obra).length) return false;
  const primeiro = Number(obra.first_chapter);
  const base = primeiro > 0 ? primeiro - 1 : 0;
  return !(Number(obra.chapter) > base);
}

// ---------- Os eventos, do mais recente para o mais antigo ----------
// Cada um carrega a obra inteira: quem desenha precisa do nome, do tipo
// (para escolher entre "ler" e "ver") e da capa, e reencontrar a obra
// pelo id na hora de renderizar seria refazer a busca a cada linha.
export function eventosDoDiario(obras) {
  const lista = Array.isArray(obras) ? obras : [];
  const eventos = [];

  for (const obra of lista) {
    if (!obra) continue;
    const fins = datasDeFim(obra);
    const recomecos = datasDeReleitura(obra);

    if (!nuncaComecou(obra)) {
      const inicio = inicioDaPrimeira(obra);
      const t = inicio && instante(inicio.quando);
      if (t !== null && t !== undefined && inicio) {
        eventos.push({
          tipo: "comecou",
          obra,
          n: 1,
          quando: inicio.quando,
          t,
          // Quando a data é um teto e não o começo, a tela escreve
          // "antes de" — mesma distinção do histórico da obra.
          exato: inicio.exato,
        });
      }
    }

    recomecos.forEach((quando, i) => {
      const t = instante(quando);
      if (t === null) return;
      eventos.push({ tipo: "recomecou", obra, n: i + 2, quando, t, exato: true });
    });

    fins.forEach((quando, i) => {
      const t = instante(quando);
      if (t === null) return;
      eventos.push({ tipo: "terminou", obra, n: i + 1, quando, t, exato: true });
    });
  }

  // Do mais recente para o mais antigo, com DOIS desempates.
  //
  // O primeiro é para a mesma obra. Quando `inicioDaPrimeira` devolve um
  // teto, o começo da 1ª leitura fica com o MESMO instante da releitura
  // que o produziu — e o empate saía com "começou a ler Parasyte" acima
  // de "começou a 2ª leitura de Parasyte", ou seja, a 1ª leitura
  // aparecendo como mais recente que a 2ª. A ordem dos fatos numa obra é
  // conhecida mesmo quando os relógios empatam.
  //
  // O segundo é para obras diferentes, e é só estabilidade: várias obras
  // no mesmo instante (uma importação, um lote) ficariam à mercê de
  // `Array.prototype.sort`, que não promete nada para iguais — e a lista
  // trocaria de ordem entre dois carregamentos.
  eventos.sort(
    (a, b) =>
      b.t - a.t ||
      (a.obra.id === b.obra.id ? ordemNaObra(b) - ordemNaObra(a) : 0) ||
      String(a.obra.name).localeCompare(String(b.obra.name))
  );
  return eventos;
}

// A ordem dos fatos DENTRO de uma obra, que nenhum relógio pode
// contradizer: começou → terminou → recomeçou (2ª) → terminou (2ª) → …
function ordemNaObra(ev) {
  if (ev.tipo === "comecou") return 0;
  if (ev.tipo === "terminou") return 2 * ev.n - 1;
  return 2 * ev.n - 2; // recomecou
}

// O que vem ANTES do nome da obra em cada linha — a tela só encosta o
// nome no fim. Fica aqui e não no componente porque a escolha entre
// "ler" e "ver" é a mesma regra que o resto do app já aplica, e porque
// assim ela tem teste sem precisar de tela.
//
// O "de" faz parte da frase de propósito: quando ela termina em VERBO
// ("começou a ler Berserk") ele não entra, e quando termina em
// SUBSTANTIVO ele é obrigatório — "terminou a 2ª leitura Berserk" foi
// como saiu na primeira vez, e não é português.
export function fraseDoEvento(ev) {
  const t = tipoDe(ev.obra);
  if (ev.tipo === "terminou") {
    // "terminou" serve para os seis tipos; o número só aparece quando
    // houve mais de uma passagem, senão todo término viraria "1ª".
    return ev.n > 1 ? `terminou a ${ordinal(ev.n)} ${t.reNome} de` : "terminou";
  }
  if (ev.tipo === "recomecou") return `começou a ${ordinal(ev.n)} ${t.reNome} de`;
  return `começou a ${t.infinitivo}`;
}

// ---------- O título do diário ----------
// Era "O que você andou lendo", fixo no componente. Num diário que lista
// anime, série e dorama — e o do autor lista —, o cabeçalho contradiz as
// próprias linhas logo abaixo, que dizem "começou a VER".
//
// A escolha entre ler e ver é a MESMA regra do `fraseDoEvento` aí em
// cima, e por isso mora aqui e não no JSX: são duas leituras do mesmo
// `TIPOS[].infinitivo`, e separá-las garantiria que um dia uma mudasse
// sem a outra.
//
// Quem chama passa TODOS os eventos, não só os do mês visível: o título
// descreve o diário inteiro, e calcular sobre a fatia faria a frase mudar
// quando alguém clicasse em "ver mais".
export function tituloDoDiario(eventos) {
  let le = false;
  let ve = false;
  for (const ev of eventos || []) {
    if (tipoDe(ev && ev.obra).infinitivo === "ler") le = true;
    else ve = true;
  }
  if (le && ve) return "O que você andou lendo e vendo";
  if (ve) return "O que você andou vendo";
  // Diário vazio cai aqui também, e "lendo" é o certo: sem obra nenhuma
  // não há o que afirmar, e esta é a palavra que o app já usava.
  return "O que você andou lendo";
}

// ---------- Agrupado por mês ----------
// O mês vem do relógio de quem usa, não de UTC: um término às 22h de 31
// de julho no Brasil cairia em agosto pela conta de UTC, e o diário
// mostraria o mês errado. Mesmo motivo de lib/datas.js.
export function diarioPorMes(obras, limiteDeMeses = 0) {
  const eventos = eventosDoDiario(obras);
  const meses = [];
  let atual = null;

  for (const ev of eventos) {
    const chave = diaLocal(ev.quando).slice(0, 7);
    if (!atual || atual.mes !== chave) {
      if (limiteDeMeses > 0 && meses.length >= limiteDeMeses) break;
      atual = { mes: chave, label: nomeDoMes(chave), eventos: [] };
      meses.push(atual);
    }
    atual.eventos.push(ev);
  }
  return meses;
}

// ---------- O resumo de um período ----------
// "3 começou, 2 terminou" é o que dá a um mês uma forma reconhecível na
// rolagem — sem isso, um mês de vinte linhas e um de duas parecem a
// mesma coisa até você ler as duas listas.
export function resumoDoMes(eventos) {
  const conta = { comecou: 0, recomecou: 0, terminou: 0 };
  for (const ev of eventos || []) conta[ev.tipo] = (conta[ev.tipo] || 0) + 1;
  const partes = [];
  const comecos = conta.comecou + conta.recomecou;
  if (comecos) partes.push(`${comecos} ${comecos === 1 ? "começo" : "começos"}`);
  if (conta.terminou) partes.push(`${conta.terminou} terminada${conta.terminou === 1 ? "" : "s"}`);
  return partes.join(" · ");
}
