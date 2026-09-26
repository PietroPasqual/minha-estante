// ---------- O motor das molduras de fogo (Chama e Sombra) ----------
// A Chama imita a "Fire" da loja de pontos da Steam, e a Sombra a "Shadow
// Fire". Ampliadas quadro a quadro, as duas são fogo de desenho animado
// com o mesmo jeito: a faixa ondula em volta da foto, e as LAMBIDAS
// apontam para CIMA — no alto saem para fora, embaixo sobem para dentro
// do quadro, nos lados sobem rente à faixa —, soltando gotas que sobem.
// As versões anteriores montavam o fogo com peças (bolinhas, lascas) e
// liam como colar de contas ou coroa de espinhos: a ponta de uma peça
// aponta para onde a peça aponta, e não para cima.
//
// ---------- o campo de calor ----------
// Por isso o fogo agora é um CAMPO: cada ponto tem um calor, que é o
// quanto ele está perto da linha do quadro (1 em cima dela, 0 a uma
// `largura` de distância) — mas lido num ponto DESLOCADO por um ruído
// esticado na vertical que sobe com o tempo. Onde o ruído é forte, o
// ponto lê o calor de mais embaixo: o fogo é puxado para cima numa
// lambida, e a lambida sobe e se solta em gota quando o ruído passa. As
// cores são faixas de calor: na Chama, coral por fora, laranja e o
// amarelo no mais quente; na Sombra, o violeta e o preto por dentro.
//
// O componente vivo pinta o campo num canvas, quadro a quadro; o
// MolduraArte (o SVG parado dos avatares pequenos) tira as curvas de
// nível do mesmo campo num instante fixo: o mesmo fogo nos dois.
//
// ---------- as coordenadas ----------
// As mesmas do MolduraArte: a foto é o quadrado de 0 a 100, e o canvas
// cobre de -25 a 125 (por isso ele ocupa 150% da foto, como o `<svg>`).

// ~30 quadros por segundo: o ritmo da Shadow Fire, e metade do trabalho
// de desenhar a 60.
export const QUADRO_MS = 33;

/**
 * Ruído de valor, de 0 a 1: uma grade de valores sorteados (semente
 * fixa), interpolada suave. Repete a cada 256 unidades de ruído.
 */
export function ruido(semente) {
  const N = 256;
  const tabela = new Float32Array(N * N);
  let x = semente;
  for (let i = 0; i < tabela.length; i++) tabela[i] = (x = (x * 16807) % 2147483647) / 2147483647;
  return (u, v) => {
    const iu = Math.floor(u);
    const iv = Math.floor(v);
    let fu = u - iu;
    let fv = v - iv;
    fu = fu * fu * (3 - 2 * fu);
    fv = fv * fv * (3 - 2 * fv);
    const i0 = iu & 255;
    const i1 = (iu + 1) & 255;
    const j0 = (iv & 255) * N;
    const j1 = ((iv + 1) & 255) * N;
    const a = tabela[j0 + i0];
    const b = tabela[j0 + i1];
    const c = tabela[j1 + i0];
    const d = tabela[j1 + i1];
    return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
  };
}

/** Distância (com sinal: negativa por dentro) à linha do quadro. */
export function distanciaAoQuadro(x, y, meio, raio) {
  const qx = Math.abs(x - 50) - (meio - raio);
  const qy = Math.abs(y - 50) - (meio - raio);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  // (Math.hypot é bem mais lento, e isto roda milhares de vezes por quadro)
  const fora = Math.sqrt(ox * ox + oy * oy);
  return fora + Math.min(Math.max(qx, qy), 0) - raio;
}

/**
 * O campo de calor de uma receita: devolve `calor(x, y, t)`.
 *
 *   folga, raio    a linha do quadro: `folga` para fora da foto, canto `raio`
 *   largura        a meia grossura da faixa (onde o calor chega a 0)
 *   variacao       o quanto a grossura e o calor mudam ao longo da volta
 *   subida         o comprimento das lambidas (o puxão para cima)
 *   ponta          o expoente do puxão: mais alto, lambida mais pontuda
 *   limiar         o ruído abaixo do qual não há puxão (lambidas raras)
 *   onda           o balanço de lado
 *   detalhe        o ruído fino que recorta a beirada e raja o miolo
 *   fx, fy         as frequências do ruído das lambidas (fy < fx: esticado
 *                  na vertical, como chama)
 *   velocidade     o quanto o ruído sobe por segundo (em unidades de ruído):
 *                  as formas sobem `velocidade / fy` unidades do desenho
 *                  por segundo — nas duas referências, medidas quadro a
 *                  quadro, ~55 (meia foto por segundo)
 *   gotas          quantas gotas se soltam por segundo (ver `avancar`)
 *   cantos         o quanto a faixa engorda nos cantos (o fogo junta ali)
 *   pontaNosCantos o quanto os cantos de cima sobem numa ponta
 *   fervura        o quanto a beirada borbulha no lugar, além de subir
 *   linha, calorDaLinha
 *                  uma linha fina de calor fixo por baixo de tudo (a
 *                  linha violeta da Sombra, que aparece onde não há fogo)
 */
export function campoDeFogo({
  folga,
  raio,
  largura,
  variacao,
  subida,
  ponta = 2,
  limiar = 0.4,
  onda,
  detalhe,
  fx,
  fy,
  velocidade,
  semente,
  linha = 0,
  calorDaLinha = 0,
  gotas = 0,
  cantos = 0,
  pontaNosCantos = 0,
  fervura = 0,
}) {
  const rSobe = ruido(semente);
  const rOnda = ruido(semente + 101);
  const rGrosso = ruido(semente + 202);
  const rFino = ruido(semente + 303);
  const meio = 50 + folga;
  const calor = (x, y, t) => {
    const sobe = velocidade * t;
    // o quanto as formas já subiram, em unidades do desenho: TUDO sobe junto
    // (as lambidas, a grossura, o recorte), como nas referências, onde o
    // fogo escorre para cima pelos lados a meia foto por segundo
    const subir = sobe / fy;
    const n =
      0.65 * rSobe(x * fx, y * fy + sobe) +
      0.35 * rSobe(x * fx * 2.3 + 5.3, y * fy * 2.3 + sobe * 2.3);
    // o balanço: a faixa serpenteia de lado e de cima para baixo
    const lado = rOnda(x * fx * 0.7 + 9.1, y * fy * 0.7 + sobe * 0.7) - 0.5;
    const alto = rOnda(x * 0.045 + 3.7, y * 0.045 + t * 0.35) - 0.5;
    // só o ruído alto puxa: as lambidas são a exceção, e a faixa, a regra
    // e os cantos de cima sobem numa ponta
    const quina2 = Math.min(x * x, (x - 100) * (x - 100)) + y * y;
    const puxa =
      (n > limiar ? ((n - limiar) / (1 - limiar)) ** ponta : 0) +
      pontaNosCantos * Math.exp(-quina2 / 60);
    const d = distanciaAoQuadro(x + onda * lado, y + onda * alto + subida * puxa, meio, raio);
    const perto2 = Math.min(x * x, (x - 100) * (x - 100)) + Math.min(y * y, (y - 100) * (y - 100));
    // a grossura engorda à vontade, mas afina só até a metade da variação:
    // nas referências a faixa nunca some num fio (o dono achou a Sombra
    // "fina e inconsistente" quando ela afinava até sobrar só a linha)
    const m =
      Math.max(-variacao / 2, (rGrosso(x * 0.04, (y + subir) * 0.04) - 0.5) * 2 * variacao) +
      cantos * Math.exp(-perto2 / 200);
    const corpo =
      (1 + m) * (1 - Math.abs(d) / (largura * (1 + m * 0.6))) +
      detalhe * (rFino(x * fx * 2.2 + t * fervura, y * fy * 2.2 + sobe * 2.2) - 0.5);
    return linha ? Math.max(corpo, calorDaLinha * (1 - Math.abs(d) / linha)) : corpo;
  };
  // ---------- as gotas ----------
  // Bolhas de calor que nascem na faixa — quase sempre na de cima ou na
  // de baixo —, sobem e encolhem: embaixo sobem para dentro do quadro, em
  // cima para fora, como as da referência. O calor delas SOMA ao da
  // faixa: perto dela, as duas se fundem e a gota parece se soltar.
  // `avancar(t)` anda o tempo delas (guardam estado: cada moldura viva
  // prepara o seu campo); `aleatorio` é Math.random na viva e um sorteio
  // de semente fixa na parada.
  const soltas = [];
  let antes = null;
  calor.gotas = soltas;
  calor.avancar = (t, aleatorio = Math.random) => {
    const dt = antes === null ? 0 : Math.min(0.1, Math.max(0, t - antes));
    antes = t;
    if (aleatorio() < gotas * dt) {
      const lugar = aleatorio();
      const ao = 5 + aleatorio() * 90;
      const [x, y] =
        lugar < 0.45
          ? [ao, -folga - largura * 0.8]
          : lugar < 0.9
            ? [ao, 100 + folga - largura * 0.9]
            : [lugar < 0.95 ? -folga : 100 + folga, ao];
      soltas.push({
        x,
        y,
        r: 1.3 + aleatorio() * 1.1,
        vx: (aleatorio() - 0.5) * 3,
        vy: -(14 + aleatorio() * 12),
        vida: 0,
        dura: 0.4 + aleatorio() * 0.4,
      });
    }
    for (let i = soltas.length - 1; i >= 0; i--) {
      const g = soltas[i];
      g.vida += dt;
      if (g.vida > g.dura) soltas.splice(i, 1);
      else {
        g.x += g.vx * dt;
        g.y += g.vy * dt;
      }
    }
  };
  // longe o bastante para dentro, nada chega: poupa as contas do miolo
  calor.fundo = -(largura * (1 + variacao) + onda + 3);
  // e longe o bastante para fora também (a lambida mais alta, o balanço)
  calor.teto = largura * (1 + variacao + cantos) + subida * (1 + pontaNosCantos) + onda + 3;
  calor.meio = meio;
  calor.raio = raio;
  return calor;
}

/** O calor numa grade de `passo` unidades cobrindo o canvas inteiro. */
export function grade(calor, t, passo) {
  const n = Math.floor(150 / passo) + 1;
  const v = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const y = -25 + j * passo;
    for (let i = 0; i < n; i++) {
      const x = -25 + i * passo;
      const d = distanciaAoQuadro(x, y, calor.meio, calor.raio);
      v[j * n + i] = d < calor.fundo || d > calor.teto ? -1 : calor(x, y, t);
    }
  }
  // as gotas somam o calor delas (0,95 no centro, caindo até a beirada)
  for (const g of calor.gotas || []) {
    const r = g.r * (1 - 0.5 * (g.vida / g.dura));
    const i0 = Math.max(0, Math.floor((g.x - r + 25) / passo));
    const i1 = Math.min(n - 1, Math.ceil((g.x + r + 25) / passo));
    const j0 = Math.max(0, Math.floor((g.y - r + 25) / passo));
    const j1 = Math.min(n - 1, Math.ceil((g.y + r + 25) / passo));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = -25 + i * passo - g.x;
        const dy = -25 + j * passo - g.y;
        const q = 1 - (dx * dx + dy * dy) / (r * r);
        if (q > 0) v[j * n + i] = Math.max(v[j * n + i], 0) + 0.95 * q;
      }
    }
  }
  return { v, n, passo };
}

/**
 * Pinta a grade numa ImageData: cada pixel lê o calor (interpolado entre
 * os quatro pontos da grade em volta) e ganha a cor da faixa de calor em
 * que cai. `niveis` vai do mais frio ao mais quente, cada um
 * `{ limite, cor: [r, g, b], suave? }`; `suave` é a largura da passagem
 * entre duas faixas, em calor (a beirada sem serrilhado), e cada faixa
 * pode ter a sua (o preto da Sombra se desfaz em violeta, em degradê).
 */
export function pintarNiveis(img, { v, n, passo }, k, niveis, suave) {
  const { data, width: W, height: H } = img;
  data.fill(0);
  const porPixel = 1 / (k * passo);
  const piso = niveis[0].limite - suave / 2;
  for (let py = 0; py < H; py++) {
    const gy = (py + 0.5) * porPixel;
    const j = Math.min(n - 2, gy | 0);
    const fy = gy - j;
    for (let px = 0; px < W; px++) {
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
      let alfa = 0;
      let r = 0;
      let g = 0;
      let az = 0;
      for (let q = 0; q < niveis.length; q++) {
        const nivel = niveis[q];
        const macio = nivel.suave || suave;
        let x = (h - nivel.limite) / macio + 0.5;
        if (x <= 0) break;
        if (x > 1) x = 1;
        if (q === 0) alfa = x;
        const [cr, cg, cb] = nivel.cor;
        r += (cr - r) * (q === 0 ? 1 : x);
        g += (cg - g) * (q === 0 ? 1 : x);
        az += (cb - az) * (q === 0 ? 1 : x);
      }
      const p = (py * W + px) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = az;
      data[p + 3] = alfa * 255;
    }
  }
  return img;
}

/**
 * As curvas de nível `limite` da grade, como `d` de um caminho SVG (para
 * pintar com `fill-rule="evenodd"`): em cada quadradinho da grade, onde a
 * curva cruza as arestas ("marching squares"), e os pedaços costurados em
 * voltas fechadas. Os pontos a menos de `junto` unidades do anterior
 * saem, para o desenho não pesar.
 */
export function contornos({ v, n, passo }, limite, junto = 0.7) {
  const L = n + 2;
  const val = (i, j) => (i < 0 || j < 0 || i >= n || j >= n ? -1 : v[j * n + i] - limite);
  const pontos = new Map();
  const vizinhos = new Map();
  const ponto = (chave, x, y) => {
    if (!pontos.has(chave)) pontos.set(chave, [-25 + x * passo, -25 + y * passo]);
    return chave;
  };
  // as arestas de um quadradinho: a de cima, a da direita, a de baixo e a
  // da esquerda, cada uma com o ponto onde o calor passa pelo limite
  const cima = (i, j, a, b) => ponto(((j + 1) * L + i + 1) * 2, i + a / (a - b), j);
  const esquerda = (i, j, a, d) => ponto(((j + 1) * L + i + 1) * 2 + 1, i, j + a / (a - d));
  const ligar = (p, q) => {
    for (const [x, y] of [
      [p, q],
      [q, p],
    ]) {
      const lista = vizinhos.get(x);
      if (lista) lista.push(y);
      else vizinhos.set(x, [y]);
    }
  };
  for (let j = -1; j < n; j++) {
    for (let i = -1; i < n; i++) {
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
  const visto = new Set();
  const voltas = [];
  for (const inicio of vizinhos.keys()) {
    if (visto.has(inicio)) continue;
    const volta = [];
    let antes = null;
    let atual = inicio;
    let ultimo = null;
    while (atual !== undefined && !visto.has(atual)) {
      visto.add(atual);
      const [x, y] = pontos.get(atual);
      if (!ultimo || Math.hypot(x - ultimo[0], y - ultimo[1]) >= junto) {
        volta.push(`${r1(x)} ${r1(y)}`);
        ultimo = [x, y];
      }
      const [p, q] = vizinhos.get(atual);
      const proximo = p === antes ? q : p;
      antes = atual;
      atual = proximo;
    }
    if (volta.length > 2) voltas.push(`M${volta.join("L")}Z`);
  }
  return voltas.join("");
}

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

// ---------- as receitas ----------
// Aqui, e não no componente, porque o SVG parado do MolduraArte desenha o
// mesmo fogo: as duas pontas leem a mesma receita.
//
// As cores são RELATIVAS às do app, sem nada escrito à mão, mas FIXAS:
// o fogo tem a cor das referências, qualquer que seja a cor escolhida
// para a moldura. Na Chama, as três faixas saem do ouro do app, com a
// claridade, o croma e o giro de matiz medidos na "Fire"; na Sombra, o
// violeta sai do roxo do app, e o preto é quase preto, puxado para o
// roxo. A cor da pessoa entra de leve, no brilho em volta das duas.
const ACENTO = "var(--acento-moldura, var(--acento))";

export const CHAMA = {
  campo: {
    folga: 0.8,
    raio: 3,
    largura: 5.6,
    variacao: 0.45,
    subida: 6,
    ponta: 1.3,
    onda: 4,
    detalhe: 0.3,
    fx: 0.12,
    fy: 0.07,
    velocidade: 3.85,
    semente: 5,
    limiar: 0.35,
    gotas: 5,
    cantos: 0.5,
    pontaNosCantos: 0.9,
    fervura: 5,
  },
  // As cores medidas na "Fire" — coral por fora, laranja, amarelo — tiradas
  // do ouro do app, e FIXAS: a Fire é sempre laranja. Antes elas saíam da
  // cor escolhida para a moldura, e com o violeta do dono a Chama virava
  // um fogo rosa e amarelo que não lembrava a referência em nada.
  niveis: [
    { limite: 0, cor: "oklch(from var(--gold) 0.695 0.19 calc(h - 38))" },
    { limite: 0.45, cor: "oklch(from var(--gold) 0.752 0.17 calc(h - 23))" },
    { limite: 0.7, cor: "oklch(from var(--gold) 0.847 0.166 calc(h + 6))" },
  ],
  // a cor da pessoa entra de leve, no brilho em volta
  brilho: `color-mix(in oklch, oklch(from var(--gold) 0.695 0.19 calc(h - 38)) 75%, ${ACENTO})`,
};

export const SOMBRA = {
  // Na Shadow Fire a faixa preta corre pelos lados INTEIROS, de grossura
  // quase constante, com a beirada violeta fina e viva. Com a grossura
  // variando muito (e engordando nos cantos), sobrava só a linha violeta
  // em boa parte da volta, e o dono achou a Sombra fina e inconsistente.
  campo: {
    folga: 1.2,
    raio: 2,
    largura: 4.6,
    variacao: 0.45,
    subida: 6,
    ponta: 1.5,
    onda: 3,
    detalhe: 0.45,
    fx: 0.14,
    fy: 0.08,
    velocidade: 4.4,
    semente: 7,
    linha: 0.9,
    calorDaLinha: 0.3,
    cantos: 0.25,
    pontaNosCantos: 0.8,
    gotas: 3,
    limiar: 0.4,
    fervura: 3,
  },
  niveis: [
    { limite: 0.2, cor: "oklch(from var(--purple) 0.42 0.22 calc(h - 8))", suave: 0.12 },
    { limite: 0.45, cor: "oklch(from var(--purple) 0.08 0.03 h)", suave: 0.25 },
  ],
  // o brilho violeta, com um pouco da cor da pessoa
  brilho: `color-mix(in oklch, oklch(from var(--purple) 0.4 0.2 calc(h - 8)) 88%, ${ACENTO})`,
};
