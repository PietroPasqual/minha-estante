// ---------- O ano a ano da estante ----------
// Funções puras: recebem obras e devolvem números. Nada de React, nada
// de Supabase, nenhuma consulta nova — `obras.finalizacoes` já está em
// memória e cobre o tempo TODO, ao contrário da tabela `leituras`, que o
// cliente só busca dos últimos 182 dias.
//
// ---------- por que o fim, e não o começo ----------
// Um ano-a-ano de "quando comecei" mede intenção; de "quando terminei",
// mede o que aconteceu. Obra começada em 2023 e largada não é um 2023
// produtivo. E o fim é o único dos dois que tem carimbo exato para TODAS
// as leituras, inclusive as releituras (`finalizacoes[i]` fecha a
// leitura i+1 — ver lib/releitura.js).

import { datasDeFim, datasDeReleitura } from "./releitura";

// ---------- o ano é o LOCAL, não o UTC ----------
// `getFullYear()` lê no fuso do aparelho, e isso é deliberado. Um
// carimbo de 2025-01-01T02:00:00Z é 31/12/2024 no Brasil: a pessoa
// terminou a obra na virada, à noite, e para ela aquilo aconteceu em
// 2024. O ano do calendário dela é o que a tela promete mostrar.
//
// Devolve null para data que o navegador não entende — o cache local
// pode ser de uma versão anterior, e "Invalid Date".getFullYear() é NaN,
// que viraria uma coluna fantasma no gráfico.
function anoDe(iso) {
  const t = new Date(iso).getTime();
  return isNaN(t) ? null : new Date(t).getFullYear();
}

// Toda leitura TERMINADA da estante, com o ano e se foi releitura.
// `n === 1` é a primeira leitura; daí para cima, releitura.
export function leiturasTerminadas(obras) {
  const saida = [];
  for (const o of obras || []) {
    datasDeFim(o).forEach((quando, i) => {
      const ano = anoDe(quando);
      if (ano === null) return;
      saida.push({ obra: o, n: i + 1, ano, quando, releitura: i > 0 });
    });
  }
  return saida;
}

// ---------- A tabela por ano ----------
// Os anos VAZIOS entram com zero, e isso não é enfeite: um ano em branco
// no meio é a informação mais forte do gráfico — é onde a pessoa parou.
// Pular o ano encostaria 2023 em 2025 e apagaria o sumiço.
//
// O intervalo vai do primeiro ano com leitura ao último, e não até hoje:
// quem terminou tudo em 2024 não precisa ver 2025 e 2026 vazios só
// porque o calendário andou.
export function porAno(obras) {
  const leituras = leiturasTerminadas(obras);
  if (!leituras.length) return [];

  const contas = new Map();
  let menor = Infinity;
  let maior = -Infinity;

  for (const l of leituras) {
    if (!contas.has(l.ano)) contas.set(l.ano, { ano: l.ano, terminadas: 0, releituras: 0 });
    const linha = contas.get(l.ano);
    linha.terminadas++;
    if (l.releitura) linha.releituras++;
    if (l.ano < menor) menor = l.ano;
    if (l.ano > maior) maior = l.ano;
  }

  const saida = [];
  for (let ano = menor; ano <= maior; ano++) {
    saida.push(contas.get(ano) || { ano, terminadas: 0, releituras: 0 });
  }
  return saida;
}

// ---------- O ano de mais leituras, e só um lugar decide ----------
// Empate fica com o MAIS RECENTE: "seu melhor ano foi 2025" diz mais do
// que "foi 2019" quando os dois têm o mesmo número — e sem desempate a
// ordem mudaria a cada carregamento.
//
// Esta função existe porque eu tinha escrito a mesma regra duas vezes,
// aqui e dentro da `fraseDoAno`. As duas podiam divergir, e o teste de
// mutação provou que divergiam: desfazendo o desempate na frase, nenhum
// teste caía. Uma porta só, e a frase passa por ela.
export function melhorDe(linhas) {
  const comLeitura = (linhas || []).filter((l) => l.terminadas > 0);
  if (!comLeitura.length) return null;
  return comLeitura.reduce((m, l) => (l.terminadas >= m.terminadas ? l : m));
}

export const melhorAno = (obras) => melhorDe(porAno(obras));

// ---------- Quantas leituras a contagem não enxerga ----------
// Leitura terminada ANTES de o supabase/finalizacoes.sql existir não tem
// carimbo, e some do ano-a-ano sem deixar rastro. A tela precisa poder
// dizer "12 sem data de término" em vez de mostrar um gráfico que parece
// cobrir a estante inteira. Mesma disciplina do `semGenero`.
//
// A conta: cada obra teve (releituras + 1) leituras se está finalizada,
// e o que falta é a diferença para os carimbos que existem.
export function semDataDeFim(obras) {
  let faltando = 0;
  for (const o of obras || []) {
    if (!o || o.status !== "finalizado") continue;
    const esperadas = datasDeReleitura(o).length + 1;
    const carimbadas = datasDeFim(o).length;
    if (esperadas > carimbadas) faltando += esperadas - carimbadas;
  }
  return faltando;
}

// Abaixo de dois anos com leitura, "ano a ano" não é uma comparação — é
// um número só com um eixo desenhado em volta.
export const MINIMO_ANOS = 2;

export function fraseDoAno(linhas, semData = 0) {
  const comLeitura = (linhas || []).filter((l) => l.terminadas > 0);
  if (comLeitura.length < MINIMO_ANOS) return null;

  const melhor = melhorDe(comLeitura);
  const ultimo = comLeitura[comLeitura.length - 1];
  const vazios = linhas.filter((l) => l.terminadas === 0).length;

  // O aviso do buraco vem junto da frase, e não numa nota de rodapé que
  // ninguém lê: uma contagem com 12 leituras de fora não é a mesma coisa
  // que uma contagem completa.
  const ressalva = semData > 0 ? ` (${semData} sem data de término ficaram de fora)` : "";

  if (melhor.ano === ultimo.ano) {
    return `${melhor.ano} é o seu melhor ano até agora: ${melhor.terminadas} leituras terminadas${ressalva}.`;
  }
  if (vazios > 0) {
    return `Seu melhor ano foi ${melhor.ano}, com ${melhor.terminadas} — e houve ${vazios === 1 ? "um ano" : `${vazios} anos`} sem terminar nada${ressalva}.`;
  }
  return `Seu melhor ano foi ${melhor.ano}, com ${melhor.terminadas} leituras terminadas${ressalva}.`;
}
