// @ts-check
// ---------- O cartão da retrospectiva, em pixels ----------
// Uma imagem de 1080×1920 (a proporção de story) pintada num `<canvas>`,
// sem dependência nova: retângulos, texto e até quatro capas. O que
// este arquivo sabe é DESENHAR; carregar imagem e transformar o canvas
// em arquivo são as duas funções do fim, e a tela é quem as encadeia.
//
// ---------- o `ctx` chega de fora ----------
// `desenharCartao(ctx, …)` recebe o contexto 2D como argumento, e por
// isso roda no teste com um contexto de mentira que só anota o que foi
// chamado. O jsdom não desenha nada; o que dá para provar é que o texto
// certo foi pedido, na cor certa, e que uma capa que não carregou vira
// quadrado de recuo em vez de estourar.
//
// ---------- as cores são as do app, e são conferidas ----------
// O canvas não lê variável de CSS. Os dois neutros abaixo são o `--paper`
// e o `--ink` do tema claro, copiados — e o `cartaoRetrospectiva.test.js`
// lê o `index.css` e cobra que continuem iguais. A cor da pessoa vem da
// paleta (`lib/paletaPerfil.js`), no tom do tema CLARO, com texto branco
// em cima: é o par que o `paletaPerfil.test.js` já mede contra 4,5:1.

import { corDoPerfil } from "./paletaPerfil";

export const LARGURA = 1080;
export const ALTURA = 1920;

/** `--paper` e `--ink` do tema claro, em styles/index.css. */
export const PAPEL = "#FBF7EF";
export const TINTA = "#181410";
/** O vermelho do app, quando a pessoa não escolheu cor (`--red`). */
export const VERMELHO = "#DB392D";
/** O que se escreve em cima da cor: o `--sobre-acento` do tema claro. */
export const SOBRE_ACENTO = "#FFFFFF";

export const FONTE_TITULO = "Anton";
export const FONTE_TEXTO = "Archivo";

/**
 * A cor de fundo da faixa e da moldura: a escolhida, no tom claro, ou
 * o vermelho de sempre.
 * @param {string|null|undefined} corId
 */
export function acentoDoCartao(corId) {
  const cor = corDoPerfil(corId);
  return cor ? cor.claro : VERMELHO;
}

/**
 * Retângulo de canto arredondado, sem depender de `roundRect` (Safari velho).
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
export function retangulo(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Corta o texto com reticências até caber em `max` pixels.
 * @param {any} ctx
 * @param {string|number} texto
 * @param {number} max
 */
export function caber(ctx, texto, max) {
  let t = String(texto || "");
  if (ctx.measureText(t).width <= max) return t;
  while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

// ---------- a moldura e a sombra, que são as da tela ----------
// Todo bloco deste app é `border: 2.5px solid var(--ink)` com
// `box-shadow: 5px 5px 0 var(--ink)`. No cartão, que tem 1080px de
// largura, os mesmos valores em escala são 6px de traço e 12px de
// deslocamento. Três funções pequenas em vez de uma só porque o avatar e
// as capas precisam recortar a imagem ENTRE a sombra e a borda: a foto
// entra por cima do preenchimento e por baixo do traço.

/** O respiro das bordas do cartão, e a margem de todo o texto. */
export const MARGEM = 72;
/** O traço e o deslocamento, em escala de cartão. */
export const TRACO = 6;
export const DESLOCA = 12;
// ---------- o deslocamento da sombra de texto ----------
// A tela usa 4px sobre um número de ~48px (`.retro-grande`), que é ~8%.
// A proporção do `.perfil-section-title` (2px sobre 18px, ~11%) é de
// texto PEQUENO e não sobe junto: a 120px ela passa a ler como um
// segundo número atrás do primeiro, e não como sombra. Medido na
// renderização, 8% é o que continua sendo sombra nesta escala.
export const SOMBRA_TEXTO = 9;

/** A sombra dura, atrás da peça — e com o mesmo canto, senão ela aponta. */
/**
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
function sombra(ctx, x, y, w, h, r) {
  retangulo(ctx, x + DESLOCA, y + DESLOCA, w, h, r);
  ctx.fillStyle = TINTA;
  ctx.fill();
}

/** O traço de tinta, por cima de tudo. */
/**
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 */
export function borda(ctx, x, y, w, h, r) {
  retangulo(ctx, x, y, w, h, r);
  ctx.lineWidth = TRACO;
  ctx.strokeStyle = TINTA;
  ctx.stroke();
}

/**
 * Sombra, preenchimento e traço: uma caixa fechada.
 * @param {any} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} r
 * @param {string} cor
 */
export function caixa(ctx, x, y, w, h, r, cor) {
  sombra(ctx, x, y, w, h, r);
  retangulo(ctx, x, y, w, h, r);
  ctx.fillStyle = cor;
  ctx.fill();
  borda(ctx, x, y, w, h, r);
}

/**
 * Quantos, por extenso curto: "1.274".
 * @param {unknown} n
 */
const numero = (n) => new Intl.NumberFormat("pt-BR").format(Math.round(Number(n) || 0));

/**
 * @param {CanvasRenderingContext2D|any} ctx
 * @param {object} p
 * @param {any} p.dados  o que `calcularRetrospectiva` devolveu
 * @param {string} p.nome
 * @param {string|null} [p.corId]
 * @param {any} [p.avatar]  uma `Image` carregada, ou nulo
 * @param {any[]} [p.capas]  `Image` carregada ou nulo, uma por obra terminada
 */
export function desenharCartao(ctx, { dados, nome, corId = null, avatar = null, capas = [] }) {
  const acento = acentoDoCartao(corId);

  // ---------- o papel ----------
  ctx.fillStyle = PAPEL;
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // ---------- a faixa do topo, na cor da pessoa ----------
  // Recuada das bordas, com a moldura de tinta e a sombra dura: é o
  // `.perfil-card` da tela, na escala do cartão.
  const faixaX = MARGEM;
  const faixaY = MARGEM;
  const faixaL = LARGURA - MARGEM * 2;
  const faixaA = 430;
  caixa(ctx, faixaX, faixaY, faixaL, faixaA, 22, acento);

  const textoX = faixaX + 40;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = SOBRE_ACENTO;
  ctx.font = `800 40px ${FONTE_TEXTO}`;
  ctx.fillText("RETROSPECTIVA", textoX, faixaY + 92);
  ctx.font = `170px ${FONTE_TITULO}`;
  ctx.fillText(String(dados.ano), textoX, faixaY + 260);
  ctx.font = `700 52px ${FONTE_TEXTO}`;
  ctx.fillText(caber(ctx, nome, 520), textoX, faixaY + 350);

  // ---------- o avatar ----------
  // Quadrado de canto redondo, como o `.perfil-avatar` — o app não tem
  // avatar redondo em lugar nenhum. E ele atravessa a borda de baixo da
  // faixa, que é o gesto que a alça e a foto do perfil já fazem.
  const av = 220;
  const avX = LARGURA - MARGEM - 50 - av;
  const avY = faixaY + faixaA - av / 2;
  sombra(ctx, avX, avY, av, av, 18);
  ctx.save();
  retangulo(ctx, avX, avY, av, av, 18);
  ctx.fillStyle = PAPEL;
  ctx.fill();
  ctx.clip();
  if (avatar) {
    ctx.drawImage(avatar, avX, avY, av, av);
  } else {
    ctx.fillStyle = TINTA;
    ctx.font = `120px ${FONTE_TITULO}`;
    ctx.textAlign = "center";
    ctx.fillText(
      String(nome || "?")
        .trim()
        .slice(0, 1)
        .toUpperCase(),
      avX + av / 2,
      avY + av / 2 + 42
    );
  }
  ctx.restore();
  borda(ctx, avX, avY, av, av, 18);
  ctx.textAlign = "left";

  // ---------- os números ----------
  // As linhas são MONTADAS antes de serem escritas, porque o espaço entre
  // elas depende de quantas são: com cinco (o máximo) e um passo fixo, a
  // última caía em cima das capas — foi o que a primeira renderização
  // mostrou. Aqui o passo é o espaço disponível dividido pelas linhas,
  // com um teto para duas linhas não ficarem perdidas no meio do papel.
  /** @type {Array<[string, string]>} */
  const linhas = [];
  const principal = dados.porTipo && dados.porTipo[0];
  if (principal)
    linhas.push([numero(principal.total), `${principal.unidade} de ${principal.label}`]);
  linhas.push([
    numero(dados.finalizadas.length),
    dados.finalizadas.length === 1 ? "obra terminada" : "obras terminadas",
  ]);
  if (dados.maratona && dados.maratona.total > 0)
    linhas.push([numero(dados.maratona.total), `num dia só — ${dados.diaDaMaratona}`]);
  if (dados.melhorSequencia > 0)
    linhas.push([
      numero(dados.melhorSequencia),
      dados.melhorSequencia === 1 ? "dia seguido lendo" : "dias seguidos lendo",
    ]);
  if (dados.mesMaisAtivo) linhas.push([String(dados.mesMaisAtivo.nome), "foi o mês mais ativo"]);

  const largCapa = 200;
  const altCapa = 300;
  const capasTopo = ALTURA - MARGEM - 24 - altCapa;
  const terminadas = (dados.finalizadas || []).slice(0, 4);

  const y0 = faixaY + faixaA + av / 2 + 120;

  if (dados.vazio) {
    ctx.fillStyle = TINTA;
    ctx.font = `700 48px ${FONTE_TEXTO}`;
    ctx.fillText("Um ano sem leituras registradas.", textoX, y0);
    ctx.font = `40px ${FONTE_TEXTO}`;
    ctx.fillText("O próximo começa na primeira página.", textoX, y0 + 70);
    return;
  }

  const ultima = terminadas.length ? capasTopo - 90 : ALTURA - MARGEM - 120;
  const passo = linhas.length > 1 ? Math.min(190, (ultima - y0) / (linhas.length - 1)) : 0;

  linhas.forEach(([grande, pequeno], i) => {
    const y = y0 + passo * i;
    // O número grande leva a sombra de acento do `.perfil-section-title`:
    // acento deslocado atrás, tinta em cima. O deslocamento é a mesma
    // proporção da tela (2px sobre 18px de fonte), na escala do cartão.
    ctx.font = `112px ${FONTE_TITULO}`;
    ctx.fillStyle = acento;
    ctx.fillText(grande, textoX + SOMBRA_TEXTO, y + SOMBRA_TEXTO);
    ctx.fillStyle = TINTA;
    ctx.fillText(grande, textoX, y);
    ctx.font = `600 38px ${FONTE_TEXTO}`;
    ctx.fillStyle = TINTA;
    ctx.fillText(caber(ctx, pequeno, faixaL - 80), textoX, y + 56);
  });

  // ---------- até quatro capas das terminadas ----------
  // Cada uma com a borda e a sombra da `.cover` da tela.
  terminadas.forEach((/** @type {any} */ obra, /** @type {number} */ i) => {
    const x = MARGEM + i * (largCapa + 36);
    const img = capas[i] || null;
    sombra(ctx, x, capasTopo, largCapa, altCapa, 14);
    ctx.save();
    retangulo(ctx, x, capasTopo, largCapa, altCapa, 14);
    ctx.clip();
    if (img) {
      ctx.drawImage(img, x, capasTopo, largCapa, altCapa);
    } else {
      // A capa que não veio (sem CORS, sem URL, sem rede): um quadrado
      // na cor da pessoa com a inicial — nunca um buraco, e nunca um
      // canvas sujo que não vira arquivo.
      ctx.fillStyle = acento;
      ctx.fillRect(x, capasTopo, largCapa, altCapa);
      ctx.fillStyle = SOBRE_ACENTO;
      ctx.font = `110px ${FONTE_TITULO}`;
      ctx.textAlign = "center";
      ctx.fillText(
        String(obra.name || "?")
          .trim()
          .slice(0, 1)
          .toUpperCase(),
        x + largCapa / 2,
        capasTopo + 190
      );
      ctx.textAlign = "left";
    }
    ctx.restore();
    borda(ctx, x, capasTopo, largCapa, altCapa, 14);
  });

  // ---------- a marca ----------
  ctx.fillStyle = TINTA;
  ctx.textAlign = "right";
  ctx.font = `700 34px ${FONTE_TEXTO}`;
  ctx.fillText("estanty.com.br", LARGURA - MARGEM, ALTURA - 34);
}

/** Quanto se espera por uma capa antes de desistir dela. */
export const LIMITE_DE_ESPERA = 6000;

/**
 * Carrega uma imagem para o canvas, ou devolve nulo.
 *
 * `crossOrigin = "anonymous"` é obrigatório: sem ele uma capa de outro
 * domínio DESENHA, mas suja o canvas, e o `toBlob` do fim recusa com
 * SecurityError — a pessoa clicaria em "Compartilhar" e nada sairia. Com
 * ele, o servidor que não manda CORS faz a imagem FALHAR no carregamento,
 * que é o caso que o desenho já trata como quadrado de recuo.
 *
 * ---------- e por que há um relógio ----------
 * `onerror` é uma promessa do navegador, não uma garantia: um servidor
 * que aceita a conexão e não responde deixa a imagem sem `load` e sem
 * `error`, e a promessa ficaria pendurada para sempre — com o botão
 * "Compartilhar" preso em "Gerando…" e nada acontecendo. Depois do
 * limite a capa vale como não carregada, que é um caso que o desenho já
 * sabe tratar (quadrado de recuo).
 *
 * @param {string|null|undefined} url
 * @returns {Promise<any>}
 */
export function carregarImagem(url) {
  if (!url || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    let pronto = false;
    const responder = (/** @type {any} */ valor) => {
      if (pronto) return;
      pronto = true;
      clearTimeout(relogio);
      resolve(valor);
    };
    const relogio = setTimeout(() => responder(null), LIMITE_DE_ESPERA);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => responder(img);
    img.onerror = () => responder(null);
    img.src = url;
  });
}

/**
 * O canvas como arquivo PNG, ou nulo quando o navegador recusa (canvas
 * sujo, sem `toBlob`).
 *
 * @param {any} canvas
 * @param {string} nome
 * @returns {Promise<File|null>}
 */
export function paraArquivo(canvas, nome) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (/** @type {Blob|null} */ blob) =>
          resolve(blob ? new File([blob], nome, { type: "image/png" }) : null),
        "image/png"
      );
    } catch (e) {
      resolve(null);
    }
  });
}

/**
 * O PNG vira download quando o aparelho não sabe compartilhar arquivo.
 * @param {File} arquivo
 */
export function baixarArquivo(arquivo) {
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = arquivo.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revogar na hora corta o download em alguns navegadores; um quadro de
  // folga basta, e não deixa o blob preso na memória.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/**
 * Abre o menu de compartilhar do aparelho com o arquivo, ou baixa.
 *
 * `canShare` com o arquivo na mão é a única pergunta que vale: existe
 * aparelho com `share` que recusa arquivo, e ele cairia no erro em vez
 * de baixar. Saiu do `RetrospectivaModal` quando o cartão de citação
 * (`cartaoCitacao.js`) passou a precisar do mesmo caminho.
 *
 * Cancelar o menu levanta `AbortError`, que sobe para quem chamou: lá
 * ele é a pessoa desistindo, e não um erro para avisar.
 *
 * @param {File} arquivo
 * @param {string} titulo
 */
export async function compartilharArquivo(arquivo, titulo) {
  const n = /** @type {any} */ (typeof navigator === "undefined" ? null : navigator);
  if (n && n.share && n.canShare && n.canShare({ files: [arquivo] })) {
    await n.share({ files: [arquivo], title: titulo });
  } else {
    baixarArquivo(arquivo);
  }
}
