// @ts-check
// ---------- O cartão de citação, em pixels ----------
// Item UX 04 de `docs/VALIDACAO-UX-UI.md`: um trecho de uma obra, como
// imagem para mandar a alguém ou postar. 1080×1350, a proporção 4:5 do
// feed — um trecho é curto, e no formato de story (9:16) ele ficaria
// boiando num mar de papel.
//
// O idioma é o do cartão da retrospectiva, e as peças vêm de lá
// (`cartaoRetrospectiva.js`): o papel e a tinta do tema claro, a cor que
// a pessoa escolheu no perfil, a moldura de 6px com sombra dura. Duas
// imagens do mesmo app precisam parecer do mesmo app.
//
// ---------- o texto é da pessoa, e cabe sempre ----------
// O trecho vai de uma linha a quatrocentos caracteres. Em vez de cortar,
// a letra diminui até caber (de 76px a 38px). Só quando nem a menor cabe
// a última linha leva reticências — o que, com o limite de caracteres
// do formulário, não acontece com texto comum.
//
// ---------- o `ctx` chega de fora ----------
// Como em `desenharCartao`: o jsdom não desenha, e o teste passa um
// contexto que só anota o que foi pedido.

import {
  FONTE_TEXTO,
  FONTE_TITULO,
  MARGEM,
  PAPEL,
  SOBRE_ACENTO,
  TINTA,
  acentoDoCartao,
  borda,
  caber,
  caixa,
} from "./cartaoRetrospectiva";

export const LARGURA = 1080;
export const ALTURA = 1350;
/** Quantos caracteres o trecho aceita: o que ainda se lê numa imagem. */
export const LIMITE_TRECHO = 400;
/** Da maior para a menor; a primeira em que o trecho cabe é a usada. */
export const TAMANHOS = [76, 68, 60, 54, 48, 43, 38];
const ENTRELINHA = 1.32;

// A faixa colorida ocupa o alto do cartão; o rodapé, com a capa e o
// nome da obra, fica no papel embaixo dela.
const PAINEL_A = 900;
const RESPIRO = 64;
const CAPA_L = 150;
const CAPA_A = 225;

/**
 * Quebra o texto em linhas que cabem em `max` pixels, na fonte que já
 * está no `ctx`. Respeita a quebra de linha que a pessoa digitou, e
 * parte uma palavra grande demais (um link, um "AAAAAH") por letra.
 *
 * @param {any} ctx
 * @param {string} texto
 * @param {number} max
 * @returns {string[]}
 */
export function quebrarLinhas(ctx, texto, max) {
  /** @type {string[]} */
  const linhas = [];
  for (const paragrafo of String(texto || "").split(/\r?\n/)) {
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    if (!palavras.length) {
      // Linha em branco no meio conta; no começo e no fim, não.
      if (linhas.length) linhas.push("");
      continue;
    }
    let atual = "";
    for (let palavra of palavras) {
      while (ctx.measureText(palavra).width > max && palavra.length > 1) {
        // A palavra sozinha não cabe: fecha a linha atual e corta.
        if (atual) {
          linhas.push(atual);
          atual = "";
        }
        let n = palavra.length - 1;
        while (n > 1 && ctx.measureText(palavra.slice(0, n)).width > max) n--;
        linhas.push(palavra.slice(0, n));
        palavra = palavra.slice(n);
      }
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (atual && ctx.measureText(tentativa).width > max) {
        linhas.push(atual);
        atual = palavra;
      } else {
        atual = tentativa;
      }
    }
    if (atual) linhas.push(atual);
  }
  while (linhas.length && linhas[linhas.length - 1] === "") linhas.pop();
  return linhas;
}

/**
 * Escolhe o maior tamanho em que o trecho cabe na caixa. Devolve o
 * tamanho e as linhas; quando nem o menor cabe, corta e põe reticências.
 *
 * @param {any} ctx
 * @param {string} texto
 * @param {number} largura
 * @param {number} altura
 */
export function caberTrecho(ctx, texto, largura, altura) {
  for (const tamanho of TAMANHOS) {
    ctx.font = `700 ${tamanho}px ${FONTE_TEXTO}`;
    const linhas = quebrarLinhas(ctx, texto, largura);
    if (linhas.length * tamanho * ENTRELINHA <= altura) return { tamanho, linhas };
  }
  const tamanho = TAMANHOS[TAMANHOS.length - 1];
  ctx.font = `700 ${tamanho}px ${FONTE_TEXTO}`;
  const cabem = Math.max(1, Math.floor(altura / (tamanho * ENTRELINHA)));
  const linhas = quebrarLinhas(ctx, texto, largura).slice(0, cabem);
  linhas[cabem - 1] = caber(ctx, `${linhas[cabem - 1]}…`, largura);
  return { tamanho, linhas };
}

/**
 * @param {CanvasRenderingContext2D|any} ctx
 * @param {object} p
 * @param {string} p.trecho
 * @param {string} p.obra  o nome da obra
 * @param {string} [p.referencia]  "Capítulo 112", "Ep. 4" — livre
 * @param {string} [p.nome]  quem está compartilhando
 * @param {string|null} [p.corId]
 * @param {any} [p.capa]  uma `Image` carregada, ou nulo
 */
export function desenharCitacao(
  ctx,
  { trecho, obra, referencia = "", nome = "", corId = null, capa = null }
) {
  const acento = acentoDoCartao(corId);

  // ---------- o papel ----------
  ctx.fillStyle = PAPEL;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // ---------- a faixa, na cor da pessoa ----------
  const px = MARGEM;
  const py = MARGEM;
  const pl = LARGURA - MARGEM * 2;
  caixa(ctx, px, py, pl, PAINEL_A, 22, acento);

  // As aspas grandes são o desenho, e não pontuação: ficam fora do
  // texto, e o leitor de tela nunca as encontra (é imagem).
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = SOBRE_ACENTO;
  ctx.font = `260px ${FONTE_TITULO}`;
  ctx.fillText("“", px + RESPIRO - 8, py + 250);

  // ---------- o trecho ----------
  const tx = px + RESPIRO;
  const tl = pl - RESPIRO * 2;
  // Abaixo das aspas (que, na Anton, ocupam só o alto da linha).
  const topo = py + 200;
  const alturaUtil = py + PAINEL_A - RESPIRO - topo;
  const { tamanho, linhas } = caberTrecho(ctx, trecho, tl, alturaUtil);
  const passo = tamanho * ENTRELINHA;
  // O bloco fica no meio da faixa: um trecho de uma linha, preso no
  // alto, deixava meia faixa vazia embaixo dele.
  const inicio = topo + Math.max(0, (alturaUtil - linhas.length * passo) / 2);
  ctx.fillStyle = SOBRE_ACENTO;
  linhas.forEach((linha, i) => {
    if (linha) ctx.fillText(linha, tx, inicio + tamanho + i * passo);
  });

  // ---------- o rodapé: a capa e de onde veio ----------
  const ry = py + PAINEL_A + 48;
  let rx = MARGEM;
  if (capa) {
    // Recortada entre a sombra e a borda, como as capas da retrospectiva.
    ctx.fillStyle = TINTA;
    ctx.fillRect(rx + 10, ry + 10, CAPA_L, CAPA_A);
    ctx.drawImage(capa, rx, ry, CAPA_L, CAPA_A);
    borda(ctx, rx, ry, CAPA_L, CAPA_A, 0);
    rx += CAPA_L + 40;
  }
  const rl = LARGURA - MARGEM - rx;
  ctx.fillStyle = TINTA;
  ctx.font = `68px ${FONTE_TITULO}`;
  ctx.fillText(caber(ctx, obra, rl), rx, ry + 76);
  if (referencia) {
    ctx.font = `600 38px ${FONTE_TEXTO}`;
    ctx.fillText(caber(ctx, referencia, rl), rx, ry + 136);
  }
  ctx.font = `800 28px ${FONTE_TEXTO}`;
  const assinatura = nome ? `NA ESTANTE DE ${nome.toUpperCase()} · ESTANTY` : "ESTANTY";
  ctx.fillText(caber(ctx, assinatura, rl), rx, ry + (referencia ? 196 : 136));
}
