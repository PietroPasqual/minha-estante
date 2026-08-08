// ---------- Quanto tempo uma leitura levou ----------
// Funções puras. Recebem obras (e, quando houver, as linhas da tabela
// `leituras`) e devolvem números. Nada de React, nada de Supabase.
//
// ---------- por que isto NÃO refaz o pareamento das datas ----------
// Cada leitura tem um começo e um fim, e casá-los é mais delicado do que
// parece: a 1ª leitura começa numa data DERIVADA (o `created_at` pode
// ser posterior a um término restaurado de backup), as releituras
// começam na data em que o botão Reler foi usado, e `finalizacoes[i]`
// fecha a leitura i+1 — quando existe, porque quem não rodou o
// finalizacoes.sql tem a lista curta.
//
// Tudo isso já está resolvido em `linhasDeLeitura` (lib/releitura.js), e
// é de lá que este arquivo tira os pares. Parear de novo aqui criaria uma
// segunda definição de "quando esta leitura começou" — e no dia em que as
// duas divergissem, ninguém saberia qual está certa.
//
// ---------- o que "dias" quer dizer ----------
// Dias INTEIROS decorridos, não arredondados para cima. Uma obra lida
// numa tarde dá 0, e isso é uma resposta de verdade — é justamente a
// maratona. Arredondar para 1 apagaria a diferença entre "li de uma vez"
// e "li em dois dias".

import { linhasDeLeitura } from "./releitura";

const DIA = 86400000;

// Abaixo disto, mediana é ruído: com duas leituras cronometradas, a
// "mediana" é a média de duas obras quaisquer. A tela mostra o que tem e
// diz quantas faltam, em vez de desenhar uma estatística que não é uma.
export const MINIMO_DURACOES = 3;

const instante = (v) => {
  if (!v) return null;
  const t = new Date(v).getTime();
  return isNaN(t) ? null : t;
};

// ---------- A duração de cada leitura de UMA obra ----------
// Só entram as leituras que têm as duas pontas. Leitura em andamento não
// tem fim, e obra terminada antes do finalizacoes.sql não tem carimbo —
// nos dois casos a resposta é "não sei", e inventar um fim (hoje, o
// `updated_at`) transformaria "ainda estou lendo" em "levou 400 dias".
//
// `peloMenos` é o que sobra do `exato` das linhas. Quando o começo é um
// TETO ("começou antes de tal dia"), a leitura real começou mais cedo, e
// portanto DUROU MAIS do que esta conta. O número vira um piso, e a tela
// escreve "pelo menos 12 dias" em vez de "12 dias". É a mesma disciplina
// do `~` que lib/tmdb.js usa para total somado.
export function duracoesDe(obra, leituras = []) {
  const saida = [];

  for (const linha of linhasDeLeitura(obra, leituras)) {
    const inicio = instante(linha.quando);
    const fim = instante(linha.terminou);
    if (inicio === null || fim === null) continue;

    // Terminar antes de começar não existe. Acontece com backup
    // restaurado (as duas listas voltam, o `created_at` é novo) e com
    // relógio de aparelho errado. Descartar é melhor do que uma duração
    // negativa passeando por uma mediana.
    if (fim < inicio) continue;

    saida.push({
      n: linha.n,
      rotulo: linha.rotulo,
      dias: Math.floor((fim - inicio) / DIA),
      peloMenos: linha.exato === false,
    });
  }

  // Da 1ª para a última: `linhasDeLeitura` entrega ao contrário porque a
  // tela do histórico quer o mais recente em cima, e aqui o que interessa
  // é a ordem em que as leituras aconteceram.
  return saida.sort((a, b) => a.n - b.n);
}

// ---------- Mediana, e não média ----------
// Uma obra que ficou dois anos parada e foi terminada num domingo puxa a
// MÉDIA sozinha: com dez obras de uma semana e uma de 700 dias, a média
// diz 70 dias e nenhuma leitura durou isso. A mediana diz 7, que é a
// experiência real de quem leu.
export function medianaDeDias(valores) {
  const lista = (valores || []).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!lista.length) return null;
  const meio = Math.floor(lista.length / 2);
  // Par: a média dos dois centrais, arredondada — meio dia não é uma
  // unidade que a tela saiba dizer.
  return lista.length % 2 ? lista[meio] : Math.round((lista[meio - 1] + lista[meio]) / 2);
}

// ---------- O resumo da estante ----------
// `leiturasPorObra` é opcional e por id: quem tiver as linhas da tabela
// passa e ganha precisão na 1ª leitura de cada obra; quem não tiver
// (o card, o perfil) chama sem, e o resultado continua correto.
//
// `pelaMetade` conta quantas durações são PISO e não medida. A tela
// precisa poder dizer isso: uma mediana em que metade das leituras é
// "pelo menos" é uma mediana de pisos, e esconder isso seria vender
// precisão que não existe.
export function duracaoDaEstante(obras, leiturasPorObra = {}) {
  const registros = [];

  for (const o of obras || []) {
    const leituras = (o && leiturasPorObra[o.id]) || [];
    for (const d of duracoesDe(o, leituras)) registros.push({ obra: o, ...d });
  }

  if (!registros.length) {
    return {
      n: 0,
      mediana: null,
      maisRapida: null,
      maisLenta: null,
      pelaMetade: 0,
      suficiente: false,
    };
  }

  // Desempate pelo nome: sem ele, duas obras de 3 dias trocam de lugar a
  // cada carregamento e a tela "pisca" sem ninguém entender por quê.
  const porDias = (a, b) =>
    a.dias - b.dias || String(a.obra.name || "").localeCompare(String(b.obra.name || ""), "pt-BR");
  // ---------- o pódio só aceita duração MEDIDA ----------
  // Piso não serve para extremo, e a TELA provou por quê: uma obra
  // restaurada de backup tem início desconhecido, vira piso de 0 dias, e
  // aparecia como "0 dias na mais rápida" — que é dizer "li num dia só"
  // sobre uma leitura de que não se sabe o começo.
  //
  // A MEDIANA continua contando os pisos: eles são dado, e quem tem a
  // estante toda importada veria um bloco vazio se não contassem — o
  // `pelaMetade` é que avisa. Extremo é diferente de tendência: um
  // número que ilustra precisa ser verdadeiro sozinho.
  const medidos = registros.filter((r) => !r.peloMenos).sort(porDias);

  return {
    n: registros.length,
    mediana: medianaDeDias(registros.map((r) => r.dias)),
    maisRapida: medidos[0] || null,
    maisLenta: medidos.length ? medidos[medidos.length - 1] : null,
    pelaMetade: registros.filter((r) => r.peloMenos).length,
    // A porta única do "dado insuficiente", igual à do desvio das notas.
    suficiente: registros.length >= MINIMO_DURACOES,
  };
}

// Para a tela dizer "faltam 2 obras terminadas" em vez de "dados
// insuficientes", que não diz o que fazer.
export const faltamParaMediana = (n) => Math.max(0, MINIMO_DURACOES - (Number(n) || 0));

// ---------- Ritmo ----------
// Capítulos por dia de UMA leitura. Devolve null quando não dá para
// afirmar, e são três casos diferentes:
//
//   - sem duração: não sei quando começou ou terminou;
//   - sem capítulos: obra sem contagem (o MangaDex deixa `lastChapter`
//     nulo justamente nas que estão saindo);
//   - duração 0: li tudo no mesmo dia. Dividir por zero daria Infinity,
//     e "infinitos capítulos por dia" é pior do que não dizer nada. Esse
//     caso é a maratona, e quem a mostra é o passo 4 — aqui ele devolve
//     null de propósito, com o campo `mesmoDia` ligado para a tela poder
//     escolher outra frase.
export function ritmoDe(dias, capitulos) {
  const caps = Number(capitulos);
  if (!Number.isFinite(dias) || dias < 0 || !Number.isFinite(caps) || caps <= 0) return null;
  if (dias === 0) return { porDia: null, mesmoDia: true, capitulos: caps };
  return { porDia: Math.round((caps / dias) * 10) / 10, mesmoDia: false, capitulos: caps };
}

// ---------- Maratona ----------
// A leitura mais intensa: muitos capítulos em pouco tempo.
//
// ---------- de onde saem os capítulos ----------
// `chapter` primeiro, `last_chapter` como reserva. Numa obra terminada
// os dois são o total, e a diferença só aparece em dado velho: obra
// finalizada antes de o app conhecer o total tem `last_chapter` nulo, e
// obra cujo total cresceu depois (mangá que voltou do hiato) tem
// `last_chapter` maior do que a pessoa leu naquela vez. O que ela leu é
// o `chapter`.
//
// Não é exato para releitura: quem releu uma obra de 300 capítulos leu
// 300 de novo, e é isso que se conta. Sem um registro por leitura — que
// não existe — não há como fazer melhor, e chutar menos seria inventar.
const capitulosDe = (obra) => {
  for (const v of [obra && obra.chapter, obra && obra.last_chapter]) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
};

// As leituras mais intensas, da mais para a menos.
//
// ---------- a ordem, que é a regra inteira ----------
// Quem terminou NO MESMO DIA vem na frente, sempre, ordenado por
// capítulo. Não é preferência: `ritmoDe` devolve `porDia: null` para
// duração zero (dividir por zero daria Infinity), então esses casos não
// TÊM ritmo para comparar — e são justamente as maiores maratonas. Pô-los
// no fim por falta de número seria deixar o pódio para quem leu menos.
//
// Depois deles, por capítulos por dia. O desempate final é pelo nome,
// senão duas leituras iguais trocam de lugar a cada carregamento.
export function maratonas(obras, leiturasPorObra = {}, limite = 3) {
  const linhas = [];

  for (const o of obras || []) {
    const caps = capitulosDe(o);
    if (caps === null) continue;

    const leituras = (o && leiturasPorObra[o.id]) || [];
    for (const d of duracoesDe(o, leituras)) {
      // ---------- maratona exige começo CONHECIDO ----------
      // Duração que é piso não vira intensidade. Obra restaurada de
      // backup tem início desconhecido e cai em 0 dias — e aparecia no
      // pódio como "100 capítulos no mesmo dia", que é a afirmação mais
      // forte da tela inteira tirada do dado mais fraco que existe.
      // Peguei olhando a tela renderizada, não lendo o código.
      if (d.peloMenos) continue;
      const ritmo = ritmoDe(d.dias, caps);
      if (!ritmo) continue;
      linhas.push({ obra: o, n: d.n, dias: d.dias, ...ritmo });
    }
  }

  const nome = (x) => String(x.obra.name || "");
  return linhas
    .sort((a, b) => {
      if (a.mesmoDia !== b.mesmoDia) return a.mesmoDia ? -1 : 1;
      const chave = a.mesmoDia ? b.capitulos - a.capitulos : b.porDia - a.porDia;
      return chave || nome(a).localeCompare(nome(b), "pt-BR");
    })
    .slice(0, limite);
}

// ---------- A frase ----------
// Um número de dias sozinho não diz nada sobre quem lê. "7" não
// significa; "você termina o que começa em cerca de uma semana"
// significa.
//
// Devolve null quando não há leituras cronometradas bastante, em vez de
// uma frase hedged: afirmar pouco com pouca certeza é pior do que não
// afirmar. É a mesma regra da `fraseDeNotas`.
export function fraseDeTempo({ n, mediana, suficiente, pelaMetade }) {
  if (!suficiente || mediana === null) return null;

  // O aviso vem no fim e só quando pesa: uma medida de piso entre dez não
  // muda a leitura do número; metade delas muda.
  const piso = pelaMetade * 2 >= n ? " (boa parte é piso: várias começaram antes do registro)" : "";

  if (mediana === 0) return `Você costuma terminar no mesmo dia em que começa${piso}.`;
  if (mediana === 1) return `Suas ${n} leituras terminadas levaram, na mediana, um dia${piso}.`;
  if (mediana <= 7) return `Você termina o que começa em ${mediana} dias, na mediana${piso}.`;
  if (mediana <= 31) {
    const semanas = Math.round(mediana / 7);
    return `Na mediana, você leva ${semanas} semana${semanas > 1 ? "s" : ""} para terminar uma obra${piso}.`;
  }
  const meses = Math.round(mediana / 30);
  return `Na mediana, uma obra sua leva ${meses} ${meses > 1 ? "meses" : "mês"} até o fim${piso}.`;
}
