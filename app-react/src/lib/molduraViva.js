// ---------- O motor das molduras de fogo (Chama e Sombra) ----------
// A Chama imita a "Fire" da loja de pontos da Steam, e a Sombra a "Shadow
// Fire" — as duas do Don't Starve Together. Na loja elas são o MESMO
// desenho em duas cores, e a gravação da Shadow Fire (uma cópia que circula
// na DeviantArt) deu o movimento: um laço de 21 quadros em 0,63 s.
//
// ---------- como a original é feita ----------
// É animação de desenho, quadro a quadro, e estudada imagem por imagem ela
// segue uma regra só: NADA PULSA NO LUGAR, TUDO SOBE.
//
//   nos lados   a faixa é um tubo que serpenteia, com contas (trechos
//               gordos ligados por pescoços) — e a serpente e as contas
//               SOBEM juntas, a ~50 unidades por segundo (medido: ~14 px
//               por quadro a 37 quadros por segundo, com a foto em ~890 px),
//               com farpas pequenas apontando para cima;
//   no alto e   a faixa é mais fina, com contas escuras, e o fogo cresce
//   embaixo     para CIMA dela: embaixo, um bulbo em "M" sobe depressa,
//               estrangula, se solta, e o pedaço é comido de lado até
//               sobrar uma lua que flutua e some; no alto, o mesmo para
//               fora do quadro;
//   as cores    chapadas, com a beirada de largura constante: na Fire a
//               beirada vermelho-laranja, o corpo laranja e o amarelo em
//               lentes onde a faixa engorda; na Shadow Fire a beirada
//               violeta e o miolo preto, que se desfaz nela.
//
// A versão anterior modelava peças que nasciam, INCHAVAM e murchavam no
// lugar (mordidas redondas, bojos, senos lentos na grossura), e o dono
// resumiu o efeito numa palavra: gelatina. Esta segue a técnica do fogo de
// desenho animado ("toon fire"): um COMBUSTÍVEL em volta da linha, esticado
// para cima, mais um ruído que SOBE com o tempo, cortado em faixas de cor.
// O ruído sobe, então as formas sobem; o combustível acaba acima da faixa,
// então as línguas afinam, se soltam e somem subindo — sem nada voltar.
//
// ---------- o campo ----------
// Cada ponto tem um valor, e o fogo é onde ele passa de zero. Depois de
// montado, o campo é dividido pela própria inclinação: vira a DISTÂNCIA
// até a borda do fogo, em unidades do desenho. Com isso a beirada tem a
// mesma largura em volta de tudo e o miolo é chapado, como na original.
//
// O fogo não guarda estado: é uma função do tempo. A moldura viva pinta o
// campo num canvas a cada quadro; o MolduraArte (o SVG parado dos
// avatares pequenos) tira as curvas de nível do mesmo campo num instante
// fixo — o mesmo fogo nos dois.
//
// ---------- as coordenadas ----------
// As mesmas do MolduraArte: a foto é o quadrado de 0 a 100, e o canvas
// cobre de -25 a 125 (por isso ele ocupa 150% da foto, como o `<svg>`).

// ~30 quadros por segundo: o ritmo da Shadow Fire, e metade do trabalho de
// desenhar a 60.
export const QUADRO_MS = 33;

// O valor de onde não há fogo nenhum: longe de tudo.
const VAZIO = -99;
// a tabela de cores tem uma entrada a cada centésimo de profundidade
const PASSOS_DA_COR = 100;

// ============================================================
// Ruído
// ============================================================

/** Um inteiro embaralhado a partir de três (a posição e a semente). */
function misturar(i, j, s) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Um número de 0 a 1, sempre o mesmo para a mesma posição e semente. */
export const sorte = (i, j, s) => misturar(i, j, s) / 4294967296;

// 256 direções para o ruído de gradiente: sem seno nem cosseno por ponto
const GX = new Float32Array(256);
const GY = new Float32Array(256);
for (let k = 0; k < 256; k++) {
  GX[k] = Math.cos((k / 256) * Math.PI * 2);
  GY[k] = Math.sin((k / 256) * Math.PI * 2);
}

/**
 * Ruído de gradiente (Perlin), de mais ou menos 0 a 1, em volta de 0,5. O
 * de valor, que as versões anteriores usavam, desenha losangos e bicos
 * retos; este faz curva.
 */
export function ruido(semente) {
  return (u, w) => {
    const iu = Math.floor(u);
    const iw = Math.floor(w);
    const fu = u - iu;
    const fw = w - iw;
    const su = fu * fu * fu * (fu * (fu * 6 - 15) + 10);
    const sw = fw * fw * fw * (fw * (fw * 6 - 15) + 10);
    let k = misturar(iu, iw, semente) & 255;
    const a = GX[k] * fu + GY[k] * fw;
    k = misturar(iu + 1, iw, semente) & 255;
    const b = GX[k] * (fu - 1) + GY[k] * fw;
    k = misturar(iu, iw + 1, semente) & 255;
    const c = GX[k] * fu + GY[k] * (fw - 1);
    k = misturar(iu + 1, iw + 1, semente) & 255;
    const d = GX[k] * (fu - 1) + GY[k] * (fw - 1);
    return 0.5 + 0.9 * (a + (b - a) * su + (c - a) * sw + (a - b - c + d) * su * sw);
  };
}

/** Distância (com sinal: negativa por dentro) à linha do quadro. */
export function distanciaAoQuadro(x, y, meio, raio) {
  const qx = Math.abs(x - 50) - (meio - raio);
  const qy = Math.abs(y - 50) - (meio - raio);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  // (Math.hypot é bem mais lento, e isto roda milhares de vezes por quadro)
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - raio;
}

// ============================================================
// O fogo
// ============================================================

/**
 * O fogo de uma receita (ver CHAMA e SOMBRA, lá embaixo): uma função do
 * tempo. `avancar(t)` diz em que instante ele está, e `grade` o lê.
 *
 *   folga, raio    a linha do quadro: `folga` para fora da foto, canto `raio`
 *   transicao      a largura, nos cantos, da passagem entre os dois regimes
 *   H              o alto e embaixo: `w` a meia grossura, `larg` o quanto
 *                  ela varia (as contas, de `lx` por `ly` unidades), `esticao`
 *                  o quanto o fogo se estica para cima, `v` a subida por
 *                  segundo, `forca` o peso do ruído (de `sx` por `sy`, e o
 *                  fino de `sx2` por `sy2`, que sobe `v2` vezes mais depressa),
 *                  `dobra` o quanto o ruído é torcido (as línguas curvas) e
 *                  `cantosCima` e `cantosBaixo` o quanto a faixa engorda neles
 *   L              os lados: `w`, `esticao`, `v` e `forca` como acima, a
 *                  serpente (`serp` de amplitude, a cada `serpY` unidades),
 *                  as contas (`larg`, uma a cada `contaY` unidades) e as
 *                  farpas (o ruído fino, de peso `forca2`)
 *   B              os bulbos: a cada `periodo` segundos cada coluna de `cw`
 *                  unidades tem a `chance` de soltar um; ele vive `vida`
 *                  segundos, sobe `alto` unidades e tem raio `r` (os de cima,
 *                  `rCima` e `chanceCima`)
 *   semente        para a Chama e a Sombra não pegarem fogo igual
 */
export function campoDeFogo(receita) {
  const s = receita.semente * 1000;
  const fogo = {
    receita,
    meio: 50 + receita.folga,
    t: 0,
    ruidos: {
      grosso: ruido(s + 11),
      fino: ruido(s + 23),
      conta: ruido(s + 37),
      serpente: ruido(s + 41),
      dobraX: ruido(s + 53),
      dobraY: ruido(s + 59),
    },
  };
  /** Põe o fogo no instante `t`, em segundos (ele não guarda estado). */
  fogo.avancar = (t) => {
    fogo.t = t;
  };
  return fogo;
}

// o quanto o ponto está num lado (1) ou no alto/embaixo (0), suave nos cantos
function noLado(x, y, transicao) {
  let l = (Math.abs(x - 50) - Math.abs(y - 50)) / transicao + 0.5;
  if (l <= 0) return 0;
  if (l >= 1) return 1;
  return l * l * (3 - 2 * l);
}

// ---------- o alto e embaixo ----------
// Faixa fina, com contas, e o fogo esticado para CIMA dela (para fora no
// alto, para dentro do quadro embaixo): o ruído que sobe corta as línguas
// e as solta.
function regimeH(fogo, x, y, d0) {
  const { H } = fogo.receita;
  const { grosso, fino, conta, dobraX, dobraY } = fogo.ruidos;
  const t = fogo.t;
  const yw = y + H.esticao * Math.abs(d0);
  const sobe = yw + H.v * t;
  const d = distanciaAoQuadro(x, yw, fogo.meio, fogo.receita.raio);
  // o quanto o ponto está perto de um canto, medido na posição dele PRESA
  // ao quadro: fora do quadro, na diagonal, o reforço para de crescer (sem
  // isso ele era máximo justamente onde não há canto nenhum)
  const cx = Math.min(1, Math.abs(x - 50) / fogo.meio);
  const cy = Math.min(1, Math.abs(y - 50) / fogo.meio);
  let perto = Math.min(1, Math.max(0, (Math.min(cx, cy) - 0.72) / 0.28));
  perto = perto * perto * (3 - 2 * perto);
  const canto = 1 + (y > 50 ? H.cantosBaixo : H.cantosCima) * perto;
  const w = Math.max(0.7, H.w * canto * (1 + H.larg * (conta(x / H.lx, sobe / H.ly) - 0.5) * 2));
  const qx = H.dobra * (dobraX(x / 9, sobe / 14) - 0.5);
  const qy = H.dobra * (dobraY(x / 9, sobe / 14) - 0.5);
  const n =
    H.mix * grosso((x + qx) / H.sx, (sobe + qy) / H.sy) +
    (1 - H.mix) * fino((x + qx) / H.sx2, (yw + qy + H.v * H.v2 * t) / H.sy2);
  return w - Math.abs(d) + H.forca * w * (n - 0.5);
}

// ---------- os lados ----------
// O tubo que serpenteia, com as contas: as duas sobem com o tempo. As
// contas são uma onda (a gravação é quase periódica), com a fase e o
// tamanho mexidos por ruído para não virar parafuso.
function regimeL(fogo, x, y, d0) {
  const { L } = fogo.receita;
  const { grosso, fino, conta, serpente } = fogo.ruidos;
  const t = fogo.t;
  const yw = y + L.esticao * Math.abs(d0);
  const sobe = yw + L.v * t;
  // cada lado com o seu ruído (um é a coluna 0, o outro a 7)
  const lz = x > 50 ? 7.3 : 0.3;
  const xs = x + L.serp * (serpente(lz, sobe / L.serpY) - 0.5) * 2;
  const d = distanciaAoQuadro(xs, yw, fogo.meio, fogo.receita.raio);
  const fase = (sobe / L.contaY) * Math.PI * 2 + 3 * conta(lz, sobe / 23);
  const w = Math.max(
    0.9,
    L.w * (1 + L.larg * (0.75 * Math.sin(fase) + 0.5 * (conta(lz + 3, sobe / 9) - 0.5)))
  );
  const n = grosso((x + 3) / L.sx, sobe / L.sy);
  // as farpas: uma oitava fina, que sobe um pouco mais depressa
  const f = fino((x + 3) / L.sx2, (yw + L.v * L.v2 * t) / L.sy2);
  return w - Math.abs(d) + L.forca * w * (n - 0.5) + L.forca2 * w * (f - 0.5);
}

/** O valor do fogo (antes de virar distância) num ponto do desenho. */
function valor(fogo, x, y) {
  const d0 = distanciaAoQuadro(x, y, fogo.meio, fogo.receita.raio);
  const l = noLado(x, y, fogo.receita.transicao);
  if (l >= 1) return regimeL(fogo, x, y, d0);
  if (l <= 0) return regimeH(fogo, x, y, d0);
  return regimeH(fogo, x, y, d0) * (1 - l) + regimeL(fogo, x, y, d0) * l;
}

/**
 * Os bulbos vivos agora. Cada coluna do alto e de baixo tem, a cada
 * `periodo`, a chance de soltar um — sorteado pela posição e pelo número
 * do período, e não guardado: o mesmo instante dá sempre os mesmos. Ele
 * nasce na linha, sobe depressa e desacelera (sai rápido e flutua), cresce
 * saindo da faixa e encolhe no alto; a mordida começa como o entalhe do
 * "M" e, depois de solto, cresce e gira para o lado até sobrar a lua.
 */
export function bulbos(fogo) {
  const { B, folga, semente } = fogo.receita;
  const t = fogo.t;
  const lista = [];
  const colunas = Math.floor(100 / B.cw);
  const agora = Math.floor(t / B.periodo);
  for (const [borda, base, chance, raio] of [
    [0, 100 + folga, B.chance, B.r],
    [1, -folga, B.chanceCima, B.rCima],
  ]) {
    for (let i = 0; i < colunas; i++) {
      for (let j = agora - Math.ceil(B.vida / B.periodo); j <= agora; j++) {
        const semear = semente * 7 + borda * 3;
        if (sorte(i, j, semear) > chance) continue;
        const nasce = (j + 0.8 * sorte(i, j, semear + 1)) * B.periodo;
        const idade = t - nasce;
        if (idade < 0 || idade >= B.vida) continue;
        const p = idade / B.vida;
        // sai depressa e flutua
        const h = B.alto * (1 - (1 - p) ** 2.2);
        const r =
          raio * Math.min(1, p / 0.15) * (1 - p) ** 0.6 * (0.8 + 0.4 * sorte(i, j, semear + 2));
        if (r < 0.3) continue;
        const lado = sorte(i, j, semear + 3) < 0.5 ? -1 : 1;
        const solto = Math.max(0, (p - 0.3) / 0.7);
        const ang = -Math.PI / 2 + lado * solto * 1.7;
        const afasta = r * (1.25 - 0.5 * solto);
        const x = (i + 0.2 + 0.6 * sorte(i, j, semear + 4)) * B.cw;
        const y = base - h;
        lista.push({
          x,
          y,
          r,
          mx: x + Math.cos(ang) * afasta,
          my: y + Math.sin(ang) * afasta * B.estica,
          mr: r * (0.5 + 0.35 * solto),
        });
      }
    }
  }
  return lista;
}

/**
 * O fogo numa grade de `passo` unidades cobrindo o canvas inteiro, como
 * DISTÂNCIA até a borda (positiva dentro), no instante em que ele está.
 */
export function grade(fogo, passo) {
  const n = Math.floor(150 / passo) + 1;
  // a mesma memória de um quadro para o outro: 90 mil números a cada
  // 33 ms seriam lixo para o coletor
  if (!fogo.memoria || fogo.memoria.length !== n * n) {
    fogo.memoria = new Float32Array(n * n);
    fogo.bruto = new Float32Array(n * n);
  }
  const F = fogo.bruto.fill(VAZIO);
  const { meio, receita } = fogo;
  const { raio, alcanceFora, alcanceDentro } = receita;

  // ---------- o valor, só perto da linha ----------
  // Nas linhas da grade que cortam o miolo da foto, só os dois trechos dos
  // lados; nas de cima e de baixo, a largura toda.
  const coluna = (qx) => Math.round((qx + 75) / passo);
  const trechos = [0, 0, 0, 0];
  for (let j = 0; j < n; j++) {
    const y = -25 + j * passo;
    const Y = Math.abs(y - 50);
    if (Y > meio + alcanceFora) continue;
    const longe = meio + alcanceFora;
    if (Y < meio - alcanceDentro) {
      const perto = meio - alcanceDentro;
      trechos[0] = coluna(-longe);
      trechos[1] = coluna(-perto);
      trechos[2] = coluna(perto);
      trechos[3] = coluna(longe);
    } else {
      trechos[0] = coluna(-longe);
      trechos[1] = coluna(longe);
      trechos[2] = 1;
      trechos[3] = 0;
    }
    for (let q = 0; q < 4; q += 2) {
      const i0 = Math.max(0, trechos[q]);
      const i1 = Math.min(n - 1, trechos[q + 1]);
      for (let i = i0; i <= i1; i++) {
        const x = -25 + i * passo;
        const d0 = distanciaAoQuadro(x, y, meio, raio);
        if (d0 > alcanceFora || d0 < -alcanceDentro) continue;
        // perto do fim do alcance, o fogo é apertado até zero: uma língua
        // alta demais sai pontuda, e não cortada reta na beira da conta
        F[j * n + i] = Math.min(valor(fogo, x, y), alcanceFora - d0, alcanceDentro + d0);
      }
    }
  }

  // ---------- os bulbos, carimbados por cima ----------
  const { estica, costura } = receita.B;
  for (const b of bulbos(fogo)) {
    const m = b.r * estica + 1.5;
    const i0 = Math.max(0, Math.floor((b.x - m + 25) / passo));
    const i1 = Math.min(n - 1, Math.ceil((b.x + m + 25) / passo));
    const j0 = Math.max(0, Math.floor((b.y - m + 25) / passo));
    const j1 = Math.min(n - 1, Math.ceil((b.y + m + 25) / passo));
    for (let j = j0; j <= j1; j++) {
      const y = -25 + j * passo;
      for (let i = i0; i <= i1; i++) {
        const x = -25 + i * passo;
        const dy = (y - b.y) / estica;
        const gota = b.r - Math.sqrt((x - b.x) ** 2 + dy * dy);
        const mdy = (y - b.my) / estica;
        const mordida = Math.sqrt((x - b.mx) ** 2 + mdy * mdy) - b.mr;
        const f = Math.min(gota, mordida);
        const o = j * n + i;
        // unido à faixa por uma costura macia: enquanto está perto, o
        // bulbo sai dela por um pescoço, que afina até estrangular
        const h = Math.max(costura - Math.abs(f - F[o]), 0) / costura;
        F[o] = Math.max(f, F[o]) + h * h * costura * 0.25;
      }
    }
  }

  // ---------- o valor vira distância ----------
  // Dividido pela inclinação, ele passa a medir a distância até a borda: a
  // beirada sai da mesma largura em volta de tudo, e o miolo, chapado. A
  // inclinação é a maior de um lado só — no meio da faixa o valor faz
  // quina, e a diferença centrada daria zero ali (e acenderia um fio de
  // miolo no meio do tubo).
  const v = fogo.memoria.fill(VAZIO);
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const o = j * n + i;
      const f0 = F[o];
      if (f0 <= VAZIO) continue;
      const a = F[o - 1];
      const b = F[o + 1];
      const c = F[o - n];
      const d = F[o + n];
      if (a <= VAZIO || b <= VAZIO || c <= VAZIO || d <= VAZIO) {
        v[o] = f0;
        continue;
      }
      const gx = Math.max(Math.abs(b - f0), Math.abs(f0 - a)) / passo;
      const gy = Math.max(Math.abs(d - f0), Math.abs(f0 - c)) / passo;
      const g = Math.max(receita.inclinacaoMinima, Math.sqrt(gx * gx + gy * gy));
      // Longe da borda a divisão só atrapalha: o ruído mexe na inclinação
      // e acenderia anéis e pontos de miolo no meio da faixa. Lá dentro vale
      // o valor bruto, que é suave; a passagem é gradual.
      const fundo = Math.min(1, Math.max(0, (f0 - 0.8) / 1.4));
      v[o] = f0 / (g + (1 - g) * fundo * fundo * (3 - 2 * fundo));
    }
  }
  return { v, n, passo };
}

/**
 * Pinta a grade numa ImageData: cada pixel lê a profundidade (interpolada
 * entre os quatro pontos da grade em volta) e ganha a cor da faixa em que
 * cai. `niveis` vai de fora para dentro, cada um `{ limite, cor: [r, g, b],
 * suave? }`; `suave` é a largura da passagem entre duas faixas, em
 * unidades do desenho. A primeira passagem (a do fogo para o nada) é a
 * `borda`, de um pixel e pouco: a beirada sem serrilhado, e sem borrão.
 */
export function pintarNiveis(img, { v, n, passo }, k, niveis, borda) {
  const { data, width: W, height: H } = img;
  data.fill(0);
  const porPixel = 1 / (k * passo);
  const pixelPorCelula = k * passo;
  const piso = niveis[0].limite - borda / 2;
  // A cor de cada profundidade, numa tabela de centésimos: do nada (a
  // borda de fora) até o miolo pleno. Cada pixel só procura a dele.
  const fim = niveis[niveis.length - 1];
  const topo = fim.limite + (niveis.length > 1 ? fim.suave || borda : borda) / 2;
  const ultima = Math.ceil((topo - piso) * PASSOS_DA_COR);
  const cores = new Uint8ClampedArray((ultima + 1) * 4);
  for (let q = 0; q <= ultima; q++) {
    const h = piso + (q + 0.5) / PASSOS_DA_COR;
    let alfa = 0;
    let r = 0;
    let g = 0;
    let az = 0;
    for (let nv = 0; nv < niveis.length; nv++) {
      const nivel = niveis[nv];
      const macio = nv === 0 ? borda : nivel.suave || borda;
      let x = (h - nivel.limite) / macio + 0.5;
      if (x <= 0) break;
      if (x > 1) x = 1;
      const [cr, cg, cb] = nivel.cor;
      if (nv === 0) {
        alfa = x;
        r = cr;
        g = cg;
        az = cb;
      } else {
        r += (cr - r) * x;
        g += (cg - g) * x;
        az += (cb - az) * x;
      }
    }
    cores[q * 4] = r;
    cores[q * 4 + 1] = g;
    cores[q * 4 + 2] = az;
    cores[q * 4 + 3] = alfa * 255;
  }
  // Em cada linha da grade, os trechos de células com algum fogo: o miolo
  // da foto (mais da metade dos pixels) nem chega a ser olhado.
  const trechos = [];
  for (let j = 0; j < n - 1; j++) {
    const linha = [];
    let inicio = -1;
    for (let i = 0; i < n - 1; i++) {
      const o = j * n + i;
      const aceso = v[o] >= piso || v[o + 1] >= piso || v[o + n] >= piso || v[o + n + 1] >= piso;
      if (aceso && inicio < 0) inicio = i;
      else if (!aceso && inicio >= 0) {
        linha.push(inicio, i - 1);
        inicio = -1;
      }
    }
    if (inicio >= 0) linha.push(inicio, n - 2);
    trechos.push(linha);
  }
  for (let py = 0; py < H; py++) {
    const gy = (py + 0.5) * porPixel;
    const j = Math.min(n - 2, gy | 0);
    const fy = gy - j;
    const linha = trechos[j];
    for (let t = 0; t < linha.length; t += 2) {
      const px0 = Math.max(0, Math.floor(linha[t] * pixelPorCelula - 1));
      const px1 = Math.min(W - 1, Math.ceil((linha[t + 1] + 1) * pixelPorCelula));
      for (let px = px0; px <= px1; px++) {
        const gx = (px + 0.5) * porPixel;
        const i = Math.min(n - 2, gx | 0);
        const o = j * n + i;
        const a = v[o];
        const b = v[o + 1];
        const c = v[o + n];
        const d = v[o + n + 1];
        if (a < piso && b < piso && c < piso && d < piso) continue;
        const fx = gx - i;
        const h = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
        let q = ((h - piso) * PASSOS_DA_COR) | 0;
        if (q >= ultima) q = ultima;
        const p = (py * W + px) * 4;
        const e = q * 4;
        data[p] = cores[e];
        data[p + 1] = cores[e + 1];
        data[p + 2] = cores[e + 2];
        data[p + 3] = cores[e + 3];
      }
    }
  }
  return img;
}

// ============================================================
// As curvas de nível (o SVG parado)
// ============================================================

/**
 * Tira os pontos que não mudam o desenho (Ramer–Douglas–Peucker): numa
 * beirada quase reta, dezenas de pontos viram dois.
 */
function simplificar(pts, tol) {
  if (pts.length < 4) return pts;
  const manter = new Uint8Array(pts.length);
  manter[0] = manter[pts.length - 1] = 1;
  const pilha = [[0, pts.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax;
    const dy = by - ay;
    const l = Math.hypot(dx, dy) || 1e-9;
    let pior = -1;
    let qual = -1;
    for (let i = a + 1; i < b; i++) {
      const dist = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / l;
      if (dist > pior) {
        pior = dist;
        qual = i;
      }
    }
    if (pior > tol) {
      manter[qual] = 1;
      pilha.push([a, qual], [qual, b]);
    }
  }
  return pts.filter((_, i) => manter[i]);
}

/**
 * Em cada linha de quadradinhos da grade (de j a j + 1, a partir de
 * j = -1), os trechos `[i0, i1, ...]` onde algum canto passa de `limite`,
 * com uma célula de folga para cada lado. Guardado na própria grade: as
 * curvas dos níveis de cima cabem nos trechos do de baixo, e a grade é
 * varrida uma vez só, e não uma por curva.
 */
function trechosAcima(g, limite) {
  if (g.trechos && g.trechosDe <= limite) return g.trechos;
  const { v, n } = g;
  const aceso = new Uint8Array(n * n);
  for (let o = 0; o < n * n; o++) aceso[o] = v[o] > limite ? 1 : 0;
  const trechos = [];
  for (let j = -1; j < n; j++) {
    const linha = [];
    let inicio = null;
    let fim = -2;
    for (let i = -1; i < n; i++) {
      const tem =
        (j >= 0 && ((i >= 0 && aceso[j * n + i]) || (i + 1 < n && aceso[j * n + i + 1]))) ||
        (j + 1 < n &&
          ((i >= 0 && aceso[(j + 1) * n + i]) || (i + 1 < n && aceso[(j + 1) * n + i + 1])));
      if (!tem) continue;
      if (inicio !== null && i <= fim + 2) fim = i;
      else {
        if (inicio !== null) linha.push(inicio, fim);
        inicio = i;
        fim = i;
      }
    }
    if (inicio !== null) linha.push(inicio, fim);
    trechos.push(linha);
  }
  g.trechos = trechos;
  g.trechosDe = limite;
  return trechos;
}

/**
 * As curvas de nível `limite` da grade, como `d` de um caminho SVG (para
 * pintar com `fill-rule="evenodd"`): em cada quadradinho da grade, onde a
 * curva cruza as arestas ("marching squares"), e os pedaços costurados em
 * voltas fechadas e simplificados até `tolerancia` unidades.
 */
export function contornos(g, limite, tolerancia = 0.12) {
  const { v, n, passo } = g;
  const L = n + 2;
  const val = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? -1 : v[j * n + i] - limite);
  // Cada ponto da curva mora numa aresta da grade, e a aresta dá a chave
  // dele; os pontos e os dois vizinhos de cada um ficam em listas por
  // número (sem um par alocado por ponto: são milhares por curva).
  const chaveParaPonto = new Int32Array(2 * L * L).fill(-1);
  const xs = [];
  const ys = [];
  const viz = [];
  const ponto = (chave, x, y) => {
    let p = chaveParaPonto[chave];
    if (p < 0) {
      p = xs.length;
      chaveParaPonto[chave] = p;
      xs.push(-25 + x * passo);
      ys.push(-25 + y * passo);
      viz.push(-1, -1);
    }
    return p;
  };
  // as arestas de um quadradinho: a de cima, a da direita, a de baixo e a
  // da esquerda, cada uma com o ponto onde a profundidade passa pelo limite
  const cima = (i, j, a, b) => ponto(((j + 1) * L + i + 1) * 2, i + a / (a - b), j);
  const esquerda = (i, j, a, d) => ponto(((j + 1) * L + i + 1) * 2 + 1, i, j + a / (a - d));
  const ligar = (p, q) => {
    viz[2 * p + (viz[2 * p] < 0 ? 0 : 1)] = q;
    viz[2 * q + (viz[2 * q] < 0 ? 0 : 1)] = p;
  };
  // Só os trechos de cada linha onde há fogo acima do limite (ver
  // `trechosAcima`): o resto é o nada de fora e o miolo da foto.
  const trechos = trechosAcima(g, limite);
  for (let j = -1; j < n; j++) {
    const linha = trechos[j + 1];
    for (let t = 0; t < linha.length; t += 2)
      for (let i = linha[t]; i <= linha[t + 1]; i++) {
        const a = val(i, j);
        const b = val(i + 1, j);
        const c = val(i + 1, j + 1);
        const d = val(i, j + 1);
        const caso = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
        if (caso === 0 || caso === 15) continue;
        const T = () => cima(i, j, a, b);
        const R = () => esquerda(i + 1, j, b, c);
        const B = () => cima(i, j + 1, d, c);
        const E = () => esquerda(i, j, a, d);
        const centro = (a + b + c + d) / 4 > 0;
        switch (caso) {
          case 1:
          case 14:
            ligar(E(), T());
            break;
          case 2:
          case 13:
            ligar(T(), R());
            break;
          case 3:
          case 12:
            ligar(E(), R());
            break;
          case 4:
          case 11:
            ligar(R(), B());
            break;
          case 6:
          case 9:
            ligar(T(), B());
            break;
          case 7:
          case 8:
            ligar(B(), E());
            break;
          case 5:
            if (centro) {
              ligar(T(), R());
              ligar(B(), E());
            } else {
              ligar(E(), T());
              ligar(R(), B());
            }
            break;
          default: // 10
            if (centro) {
              ligar(E(), T());
              ligar(R(), B());
            } else {
              ligar(T(), R());
              ligar(B(), E());
            }
        }
      }
  }
  const r1 = (x) => Math.round(x * 10) / 10;
  const visto = new Uint8Array(xs.length);
  const voltas = [];
  for (let inicio = 0; inicio < xs.length; inicio++) {
    if (visto[inicio]) continue;
    const volta = [];
    let antes = -1;
    let atual = inicio;
    while (atual >= 0 && !visto[atual]) {
      visto[atual] = 1;
      volta.push([xs[atual], ys[atual]]);
      const p = viz[2 * atual];
      const proximo = p === antes ? viz[2 * atual + 1] : p;
      antes = atual;
      atual = proximo;
    }
    const enxuta = simplificar(volta, tolerancia);
    if (enxuta.length > 2)
      voltas.push(`M${enxuta.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z`);
  }
  return voltas.join("");
}

/**
 * As faixas de cor do fogo parado. O SVG não tem a passagem macia do
 * canvas entre uma cor e a outra: onde a passagem é larga (o preto da
 * Sombra se desfazendo no violeta), ela vira dois degraus, cada um com a
 * mistura das duas cores naquele ponto. As estreitas ficam num degrau só.
 */
export function camadasParadas(niveis) {
  const camadas = [];
  niveis.forEach((nivel, q) => {
    if (q === 0 || !nivel.suave || nivel.suave < 0.5) {
      camadas.push({ limite: nivel.limite, cor: nivel.cor });
      return;
    }
    const antes = niveis[q - 1].cor;
    for (const x of [1 / 4, 3 / 4]) {
      const quanto = Math.round((x + 1 / 4) * 100);
      camadas.push({
        limite: nivel.limite + (x - 0.5) * nivel.suave,
        cor: quanto >= 100 ? nivel.cor : `color-mix(in oklch, ${nivel.cor} ${quanto}%, ${antes})`,
      });
    }
  });
  return camadas;
}

// ============================================================
// O desenho vivo (o canvas)
// ============================================================

/**
 * O canvas não entende `var()` nem cor relativa: a cor é resolvida pelo
 * próprio elemento (que herda as variáveis do tema e da cor escolhida
 * pela pessoa) e passada por um pixel de canvas para virar [r, g, b].
 */
export function rgbDe(el, expressao, pixel) {
  el.style.color = expressao;
  const cor = getComputedStyle(el).color;
  const ctx = pixel.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillStyle = cor;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}

/**
 * Prepara o fogo de uma receita num canvas e devolve o desenho de um
 * quadro, `({ t, ms, W, H, k })` — o que o `useLacoDeMoldura` pede.
 * Devolve `null` sem contexto 2D (o jsdom dos testes), e aí o laço
 * desiste.
 */
export function desenharFogo(canvas, receita) {
  const ctx = canvas.getContext("2d");
  const tela = document.createElement("canvas");
  const tx = tela.getContext("2d");
  if (!ctx || !tx) return null;
  const pixel = document.createElement("canvas");
  pixel.width = pixel.height = 1;
  const fogo = campoDeFogo(receita.campo);
  let niveis = null;
  let corDoBrilho = "#000";
  let leuCoresEm = -Infinity;
  let img = null;

  return ({ t, ms, W, H, k }) => {
    // relidas a cada segundo, para acompanhar tema e cor escolhida
    if (ms - leuCoresEm > 1000) {
      niveis = receita.niveis.map((nivel) => ({ ...nivel, cor: rgbDe(canvas, nivel.cor, pixel) }));
      const [r, g, b] = rgbDe(canvas, receita.brilho.cor, pixel);
      corDoBrilho = `rgb(${r} ${g} ${b} / ${receita.brilho.forca})`;
      leuCoresEm = ms;
    }
    fogo.avancar(t);
    // O fogo é pintado numa tela de até 400 px e esticado: acima disso o
    // traço não fica mais fino na tela do celular, só mais caro.
    const esc = Math.min(1, 400 / W);
    const lado = Math.max(1, Math.round(W * esc));
    if (tela.width !== lado || !img) {
      tela.width = tela.height = lado;
      img = tx.createImageData(lado, lado);
    }
    // O campo é suave, e a pintura interpola entre os pontos da grade: uma
    // grade de 0,8 unidade (dois pixels no avatar do perfil) desenha igual
    // à de meia unidade pela metade do trabalho. Nas telas pequenas, mais
    // rala; a borda tem um pixel e pouco em qualquer tamanho.
    const pxPorUnidade = k * esc;
    const passo = Math.min(1.4, Math.max(0.8, 1.8 / pxPorUnidade));
    pintarNiveis(img, grade(fogo, passo), pxPorUnidade, niveis, 1.3 / pxPorUnidade);
    tx.putImageData(img, 0, 0);

    ctx.clearRect(0, 0, W, H);
    ctx.save();
    // O brilho em volta é a sombra do próprio desenho: `shadowBlur` borra
    // em todo navegador (o `filter` do canvas o Safari ignorou por anos).
    ctx.shadowColor = corDoBrilho;
    ctx.shadowBlur = receita.brilho.raio * k;
    ctx.drawImage(tela, 0, 0, W, H);
    ctx.restore();
  };
}

// ============================================================
// As receitas
// ============================================================
// Aqui, e não no componente, porque o SVG parado do MolduraArte desenha o
// mesmo fogo: as duas pontas leem a mesma receita.
//
// A GEOMETRIA é uma só, porque na loja a Fire e a Shadow Fire são o mesmo
// desenho; muda a semente (para as duas não pegarem fogo igual quando
// aparecem juntas) e as cores. Os números saíram de comparar, na mesma
// escala e quadro a quadro, este fogo com a gravação da Shadow Fire: a
// grossura do tubo e das contas, a subida, o tamanho e o tempo do bulbo.
//
// As cores são RELATIVAS às do app, sem nada escrito à mão, mas FIXAS: o
// fogo tem a cor das referências, qualquer que seja a cor escolhida para
// a moldura. Claridade, croma e matiz medidos nas referências (em OKLCH)
// e escritos como giro do matiz do ouro do app (a Chama) e do roxo (a
// Sombra), no tema escuro, que é o das duas referências. A cor da pessoa
// entra de leve, no brilho em volta.
const ACENTO = "var(--acento-moldura, var(--acento))";

const GEOMETRIA = {
  folga: 1.2,
  raio: 5,
  transicao: 12,
  // até onde o fogo pode chegar da linha (fora dos bulbos): o resto da
  // grade nem é calculado
  alcanceFora: 14,
  alcanceDentro: 12,
  inclinacaoMinima: 0.35,
  H: {
    w: 2.7,
    larg: 0.9,
    lx: 10,
    ly: 10,
    esticao: 0.35,
    v: 35,
    forca: 0.85,
    sx: 7,
    sy: 9,
    sx2: 2.8,
    sy2: 4,
    v2: 1.5,
    mix: 0.7,
    dobra: 5,
    // o fogo junta nos cantos, e mais embaixo (as poças amarelas da Fire)
    cantosCima: 0.8,
    cantosBaixo: 1.2,
  },
  L: {
    w: 3.8,
    esticao: 0.25,
    v: 50,
    forca: 0.35,
    sx: 6,
    sy: 6,
    serp: 3.5,
    serpY: 30,
    larg: 0.45,
    contaY: 21,
    forca2: 0.3,
    sx2: 2.4,
    sy2: 3.5,
    v2: 1.3,
  },
  B: {
    periodo: 0.6,
    vida: 0.55,
    cw: 14,
    chance: 0.22,
    chanceCima: 0.12,
    alto: 15,
    r: 4.2,
    rCima: 3.2,
    estica: 1.4,
    costura: 2.5,
  },
};

export const CHAMA = {
  campo: { ...GEOMETRIA, semente: 5 },
  // o instante do desenho parado: a lua solta embaixo, à esquerda (onde a
  // Fire da loja tem a dela), e um bulbo saindo no alto
  instanteParado: 7.13,
  // A beirada vermelho-laranja (fina: na Fire ela é quase só o contorno),
  // o corpo laranja e as lentes amarelas da Fire (medidas: #E44E1E,
  // #FD6120, #FFF607), estas só onde a faixa passa de 3,3 unidades — as
  // contas gordas e os cantos.
  niveis: [
    { limite: 0, cor: "oklch(from var(--gold) 0.625 0.194 calc(h - 43))" },
    { limite: 0.45, cor: "oklch(from var(--gold) 0.687 0.203 calc(h - 40))", suave: 0.3 },
    { limite: 3.3, cor: "oklch(from var(--gold) 0.93 0.19 calc(h + 26))", suave: 0.45 },
  ],
  brilho: {
    cor: `color-mix(in oklch, oklch(from var(--gold) 0.66 0.2 calc(h - 42)) 80%, ${ACENTO})`,
    forca: 0.55,
    raio: 2.6,
  },
};

export const SOMBRA = {
  campo: { ...GEOMETRIA, semente: 7 },
  instanteParado: 10.62,
  // A beirada violeta da Shadow Fire (medida: #4500A1, a mais viva) e o
  // miolo preto, que na gravação se desfaz no violeta em degradê — por
  // isso as passagens largas.
  niveis: [
    { limite: 0, cor: "oklch(from var(--purple) 0.4 0.215 calc(h - 11))" },
    { limite: 1.1, cor: "oklch(from var(--purple) 0.25 0.14 calc(h - 5))", suave: 0.9 },
    { limite: 1.9, cor: "oklch(from var(--purple) 0.08 0.035 h)", suave: 1 },
  ],
  brilho: {
    cor: `color-mix(in oklch, oklch(from var(--purple) 0.42 0.21 calc(h - 11)) 85%, ${ACENTO})`,
    forca: 0.75,
    raio: 3,
  },
};
