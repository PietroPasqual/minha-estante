// ---------- O motor das molduras de fogo (Chama e Sombra) ----------
// A Chama imita a "Fire" da loja de pontos da Steam, e a Sombra a "Shadow
// Fire" — as duas do Don't Starve Together. Na loja elas são o MESMO
// desenho em duas cores: a mesma faixa, as mesmas pontas, a mesma brasa
// em lua crescente no canto de baixo. A "Shadow Fire" que circula na
// DeviantArt é uma cópia pixelada dela, e foi a gravação dessa cópia que
// deu o movimento, quadro a quadro.
//
// ---------- o que as referências mostram ----------
// Ampliada, a Fire é fogo de DESENHO, recortado a tesoura:
//
//   a faixa     grossa, de grossura irregular, mais grossa nos cantos de
//               baixo (onde o fogo junta) e com bojos que SOBEM pelos
//               lados, a meia foto por segundo (medido na gravação: ~14 px
//               por quadro a 37 quadros por segundo, com a foto em ~890 px);
//   a beirada   em CONCHAS: arcos que comem a faixa por dentro e por fora
//               e deixam, entre um e outro, uma cúspide afiada — é isso,
//               e não um borrão, que faz o traço de tesoura da Klei;
//   as línguas  pontas curvas como espinho: em cima saem para fora e
//               sobem, embaixo sobem para dentro do quadro, nos lados
//               sobem inclinadas; as de cima e as de baixo às vezes se
//               soltam;
//   as brasas   o que se solta vira uma gota que sobe e é comida de lado
//               até sobrar uma LUA CRESCENTE, que afina e some;
//   as cores    na Fire, a beirada vermelho-laranja, o corpo laranja e o
//               amarelo em LENTES, só onde a faixa é grossa; na Shadow
//               Fire, a beirada violeta e o miolo preto, que se desfaz no
//               violeta em degradê.
//
// A versão anterior era um campo de "calor" puxado por ruído e borrado
// por cima, e lia como uma faixa laranja desfocada: nem conchas, nem
// cúspides, nem lua. Esta é a terceira volta, e a primeira que modela as
// PEÇAS do desenho.
//
// ---------- o campo de profundidade ----------
// Cada ponto tem uma PROFUNDIDADE: o quanto ele está para dentro do fogo,
// em unidades do desenho (positiva dentro, negativa fora — uma função de
// distância com sinal). As peças se combinam como numa colagem:
//
//   a faixa e as línguas se UNEM com uma costura macia (`smax`), que faz
//     o pescoço curvo da língua na faixa;
//   as mordidas SUBTRAEM um círculo (`min`), e a quina entre duas
//     mordidas vizinhas é a cúspide;
//   a brasa é uma gota menos a sua mordida: a lua.
//
// As cores são faixas de profundidade: a beirada logo na borda, o corpo
// mais para dentro, e o miolo (o amarelo, o preto) só onde a peça é
// grossa o bastante para ter um "mais para dentro" — as lentes da Fire
// saem sozinhas dos bojos e dos cantos.
//
// O componente vivo pinta o campo num canvas, quadro a quadro; o
// MolduraArte (o SVG parado dos avatares pequenos) tira as curvas de
// nível do mesmo campo num instante fixo: o mesmo fogo nos dois.
//
// ---------- as coordenadas ----------
// As mesmas do MolduraArte: a foto é o quadrado de 0 a 100, e o canvas
// cobre de -25 a 125 (por isso ele ocupa 150% da foto, como o `<svg>`).

// ~30 quadros por segundo: o ritmo da Shadow Fire (medido na gravação, 21
// quadros num laço de 0,63 s), e metade do trabalho de desenhar a 60.
export const QUADRO_MS = 33;

// A profundidade de onde não há fogo nenhum: longe de tudo.
const VAZIO = -99;
// A faixa nunca passa de TETO_DA_FAIXA de profundidade; acima de MIOLO só
// a lente chega. É assim que um campo só carrega as duas coisas: a
// beirada e o corpo vêm da distância à borda, e o miolo, da lente.
const TETO_DA_FAIXA = 2.6;
const MIOLO = 3.3;
// a tabela de cores tem uma entrada a cada centésimo de profundidade
const PASSOS_DA_COR = 100;

// ============================================================
// A linha do quadro
// ============================================================
// Um retângulo de canto redondo em volta da foto, andado no sentido do
// relógio a partir do canto de cima à esquerda: o lado de cima, o canto
// de cima à direita, o lado direito, e assim por diante. `u` é a posição
// ao longo dessa volta, em unidades do desenho.

/**
 * A linha do quadro, `folga` para fora da foto e com canto `raio`.
 * `ponto(u)` devolve `[x, y, nx, ny]`, com a normal apontando para fora.
 */
export function linhaDoQuadro(folga, raio) {
  const meio = 50 + folga;
  const reta = 2 * (meio - raio);
  const arco = (Math.PI * raio) / 2;
  const trecho = reta + arco;
  const volta = 4 * trecho;
  const lo = 50 - meio + raio;
  const hi = 50 + meio - raio;
  const ponto = (u) => {
    const w0 = ((u % volta) + volta) % volta;
    const lado = Math.min(3, Math.floor(w0 / trecho));
    const w = w0 - lado * trecho;
    if (w < reta) {
      if (lado === 0) return [lo + w, 50 - meio, 0, -1];
      if (lado === 1) return [50 + meio, lo + w, 1, 0];
      if (lado === 2) return [hi - w, 50 + meio, 0, 1];
      return [50 - meio, hi - w, -1, 0];
    }
    const a = (w - reta) / raio;
    const s = Math.sin(a);
    const c = Math.cos(a);
    if (lado === 0) return [hi + raio * s, lo - raio * c, s, -c];
    if (lado === 1) return [hi + raio * c, hi + raio * s, c, s];
    if (lado === 2) return [lo - raio * s, hi + raio * c, -s, c];
    return [lo - raio * c, lo - raio * s, -c, -s];
  };
  // o meio de cada canto na volta: cima-direita, baixo-direita,
  // baixo-esquerda, cima-esquerda
  const cantos = [0, 1, 2, 3].map((k) => k * trecho + reta + arco / 2);
  return { meio, raio, reta, arco, trecho, volta, lo, hi, ponto, cantos };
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
// As formas
// ============================================================

/**
 * A distância com sinal a uma "cápsula desigual": o círculo `r1` em
 * (ax, ay) ligado ao círculo `r2` em (bx, by) pelas tangentes. Com `r2`
 * quase zero é uma gota — a língua do fogo é feita delas. (A conta é a
 * de Inigo Quilez, levada para um segmento qualquer.)
 */
export function capsula(px, py, ax, ay, bx, by, r1, r2) {
  const dx = bx - ax;
  const dy = by - ay;
  const h = Math.sqrt(dx * dx + dy * dy);
  const lx = px - ax;
  const ly = py - ay;
  // um círculo dentro do outro: fica só o maior
  if (h <= Math.abs(r1 - r2) + 1e-3) {
    return r1 >= r2
      ? Math.sqrt(lx * lx + ly * ly) - r1
      : Math.sqrt((px - bx) ** 2 + (py - by) ** 2) - r2;
  }
  const ux = dx / h;
  const uy = dy / h;
  const ao = lx * ux + ly * uy;
  const de = Math.abs(lx * uy - ly * ux);
  const b = (r1 - r2) / h;
  const a = Math.sqrt(1 - b * b);
  const k = -b * de + a * ao;
  if (k < 0) return Math.sqrt(de * de + ao * ao) - r1;
  if (k > a * h) return Math.sqrt(de * de + (ao - h) * (ao - h)) - r2;
  return de * a + ao * b - r1;
}

/** A união macia de duas profundidades: o pescoço curvo entre as peças. */
function smax(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + h * h * k * 0.25;
}

// sobe rápido, fica, e desce: o envelope de quase tudo que nasce e morre
const onda = (p) => (p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p));
const entre = (aleatorio, [a, b]) => a + (b - a) * aleatorio();

// ============================================================
// O fogo
// ============================================================

/**
 * O fogo de uma receita (ver CHAMA e SOMBRA, lá embaixo): o estado das
 * peças, que `avancar(t)` anda no tempo, e que `grade` lê.
 *
 *   folga, raio    a linha do quadro
 *   largura        a meia grossura da faixa, para cada lado da linha
 *   irregular      o quanto a grossura muda, devagar, ao longo da volta
 *   serpente       o quanto a faixa serpenteia para fora e para dentro
 *   cantos         o quanto a faixa engorda em cada canto (cima-direita,
 *                  baixo-direita, baixo-esquerda, cima-esquerda), em
 *                  frações da largura: o fogo junta embaixo
 *   calor          o miolo: `cantos` (a meia largura da lente em cada
 *                  canto), `bojos` (a fração da amplitude de cada bojo que
 *                  vira lente) e `limiar` (quanto se desconta de tudo)
 *   velocidade     o quanto tudo sobe pelos lados, em unidades por segundo
 *   bojos          os inchaços da faixa que sobem pelos lados
 *   mordidas       os arcos que recortam a beirada em conchas
 *   linguas        as pontas
 *   brasas         as gotas que se soltam sozinhas (as línguas também
 *                  soltam as delas)
 *
 * Cada família de peças tem `taxa` (quantas nascem por segundo) e faixas
 * `[mín, máx]` sorteadas para cada uma.
 */
export function campoDeFogo(receita) {
  const {
    folga,
    raio,
    largura,
    irregular,
    serpente,
    cantos,
    calor,
    velocidade,
    bojos,
    mordidas,
    linguas,
    brasas,
    semente,
  } = receita;
  const linha = linhaDoQuadro(folga, raio);
  const { volta, ponto } = linha;

  // A grossura mora numa tabela ao longo da volta, a cada meia unidade, e
  // é refeita a cada quadro: a base (larga nos cantos, com a
  // irregularidade devagar) mais os bojos. A faixa de dentro nunca passa
  // do raio do canto, senão o miolo da foto ficaria mais perto do canto
  // do que da linha e a conta da volta se perderia ali.
  const DU = 0.5;
  const M = Math.ceil(volta / DU);
  const fora = new Float32Array(M);
  const dentro = new Float32Array(M);
  // O miolo (o amarelo, o preto) tem tabela própria: a meia largura da
  // lente em cada ponto da volta (negativa onde não há lente). Tirado só
  // da grossura, ele virava um fio comprido em todo trecho um pouco mais
  // grosso; na Fire ele é LENTE — gorda nos cantos de baixo e nos bojos,
  // e nada no resto.
  const miolo = new Float32Array(M);
  const tetoDentro = raio - 0.4;

  // A irregularidade: senos com número inteiro de voltas (fecham sem
  // emenda no canto de partida), de fase e passo sorteados pela semente.
  // Uma parte engorda e afina a faixa; a outra a empurra para fora de um
  // lado e para dentro do outro, e a faixa serpenteia em vez de correr
  // reta em volta da foto.
  let s = semente;
  const semeado = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const senos = [2, 3, 5, 7, 9].map((k) => ({
    k,
    fase: semeado() * Math.PI * 2,
    passo: (semeado() - 0.5) * 2.4,
    faseDentro: semeado() * Math.PI * 2,
    faseSerpente: semeado() * Math.PI * 2,
  }));
  // o quanto cada ponto da tabela está perto de cada canto
  const pertoDoCanto = new Float32Array(M);
  const qualCanto = new Uint8Array(M);
  for (let i = 0; i < M; i++) {
    const u = i * DU;
    let melhor = 0;
    for (let c = 0; c < 4; c++) {
      let du = Math.abs(u - linha.cantos[c]);
      du = Math.min(du, volta - du);
      const g = Math.exp(-(du * du) / 90);
      if (g > melhor) {
        melhor = g;
        qualCanto[i] = c;
      }
    }
    pertoDoCanto[i] = melhor;
  }

  const fogo = {
    linha,
    du: DU,
    fora,
    dentro,
    miolo,
    maxFora: 0,
    maxDentro: 0,
    t: 0,
    bojos: [],
    mordidas: [],
    linguas: [],
    brasas: [],
  };

  const grossuraEm = (tabela, u) => {
    const f = ((((u % volta) + volta) % volta) / DU) % M;
    const i = Math.floor(f);
    const w = f - i;
    return tabela[i] + (tabela[(i + 1) % M] - tabela[i]) * w;
  };

  // O seno e o cosseno de cada volta em cada ponto da tabela, contados uma
  // vez: a cada quadro, sen(kθ + fase) sai da soma de ângulos, com duas
  // multiplicações em vez de um Math.sin por ponto e por seno.
  const senK = senos.map(({ k }) =>
    Float32Array.from({ length: M }, (_, i) => Math.sin((k * i * Math.PI * 2) / M))
  );
  const cosK = senos.map(({ k }) =>
    Float32Array.from({ length: M }, (_, i) => Math.cos((k * i * Math.PI * 2) / M))
  );
  const sen3 = senK[senos.findIndex(({ k }) => k === 3)];
  const cos3 = cosK[senos.findIndex(({ k }) => k === 3)];
  const fases = new Float32Array(senos.length * 6);

  /** Refaz a tabela da grossura para o instante `t`. */
  const engrossar = (t) => {
    senos.forEach(({ fase, passo, faseDentro, faseSerpente }, q) => {
      const f = [fase + passo * t, faseDentro - passo * t * 0.8, faseSerpente + passo * t * 0.6];
      for (let e = 0; e < 3; e++) {
        fases[q * 6 + e * 2] = Math.cos(f[e]);
        fases[q * 6 + e * 2 + 1] = Math.sin(f[e]);
      }
    });
    const cosPulso = Math.cos(t * 5);
    const senPulso = Math.sin(t * 5);
    const S = senos.length;
    for (let i = 0; i < M; i++) {
      let ir = 0;
      let irDentro = 0;
      let serp = 0;
      for (let q = 0; q < S; q++) {
        const sk = senK[q][i];
        const ck = cosK[q][i];
        const o = q * 6;
        ir += sk * fases[o] + ck * fases[o + 1];
        irDentro += sk * fases[o + 2] + ck * fases[o + 3];
        serp += sk * fases[o + 4] + ck * fases[o + 5];
      }
      const canto = 1 + cantos[qualCanto[i]] * pertoDoCanto[i];
      const empurra = (serpente * serp) / S;
      fora[i] = Math.max(0.6, largura * canto * (1 + (irregular * ir) / S) + empurra);
      dentro[i] = Math.max(0.6, largura * canto * (1 + (irregular * irDentro) / S) - empurra);
      // o miolo dos cantos pulsa de leve
      const pulso = sen3[i] * cosPulso + cos3[i] * senPulso;
      miolo[i] = calor.cantos[qualCanto[i]] * pertoDoCanto[i] * (1 + 0.25 * pulso) - calor.limiar;
    }
    // O bojo engorda a faixa e acende o miolo num trecho mais comprido que
    // o do inchaço: a lente sai alongada, como as da Fire, e não uma conta
    // redonda no meio da faixa.
    for (const b of fogo.bojos) {
      const a = b.amp * onda(b.idade / b.dura);
      const lente = b.largura * 1.7;
      const passos = Math.ceil((lente * 2.5) / DU);
      const centro = b.u / DU;
      const c0 = Math.round(centro);
      for (let q = -passos; q <= passos; q++) {
        const i = (((c0 + q) % M) + M) % M;
        const du2 = ((c0 + q - centro) * DU) ** 2;
        const g = a * Math.exp(-du2 / (2 * b.largura * b.largura));
        if (b.lado >= 0) fora[i] += g;
        if (b.lado <= 0) dentro[i] += g;
        miolo[i] += a * b.calor * Math.exp(-du2 / (2 * lente * lente));
      }
    }
    let mf = 0;
    let md = 0;
    // nem os senos nem os bojos, somados no mesmo lugar, fazem um calombo
    const tetoFora = largura * 2.4;
    for (let i = 0; i < M; i++) {
      if (fora[i] > tetoFora) fora[i] = tetoFora;
      if (dentro[i] > tetoDentro) dentro[i] = tetoDentro;
      if (fora[i] > mf) mf = fora[i];
      if (dentro[i] > md) md = dentro[i];
    }
    fogo.maxFora = mf;
    fogo.maxDentro = md;
  };

  // ---------- o fluxo ----------
  // Tudo o que mora na faixa sobe por ela: nos lados a toda velocidade, nos
  // cantos cada vez mais devagar (a tangente vira), e no alto e embaixo
  // fica no lugar — e aí o fogo cresce e se solta em vez de andar. Nos
  // cantos de cima o fogo dos lados se amontoa e sobe em ponta, como nas
  // duas referências.
  const fluir = (u, dt) => {
    const [, , nx] = ponto(u);
    return u - velocidade * nx * dt;
  };

  // onde cada peça nasce: o peso de cada trecho da volta
  const sortearLugar = (aleatorio, pesos) => {
    for (let tentativa = 0; tentativa < 12; tentativa++) {
      const u = aleatorio() * volta;
      const [, , nx, ny] = ponto(u);
      const peso =
        pesos.cima * Math.max(0, -ny) ** 2 +
        pesos.baixo * Math.max(0, ny) ** 2 +
        pesos.lados * nx * nx;
      if (aleatorio() < peso) return u;
    }
    return aleatorio() * volta;
  };

  const nascer = (aleatorio, dt, familia, criar) => {
    if (!familia) return;
    const esperado = familia.taxa * dt;
    let n = Math.floor(esperado);
    if (aleatorio() < esperado - n) n++;
    for (let q = 0; q < n; q++) criar();
  };

  const soltarBrasa = (aleatorio, x, y, r, vx, vy) => {
    fogo.brasas.push({
      x,
      y,
      r,
      vx,
      vy,
      idade: 0,
      dura: entre(aleatorio, brasas.dura),
      // a lua abre para um lado ou para o outro
      giro: aleatorio() < 0.5 ? -1 : 1,
    });
  };

  const envelhecer = (lista, dt) => {
    for (let i = lista.length - 1; i >= 0; i--) {
      lista[i].idade += dt;
      if (lista[i].idade >= lista[i].dura) lista.splice(i, 1);
    }
  };

  let antes = null;
  /**
   * Anda o tempo até `t` (em segundos). `aleatorio` é Math.random na
   * moldura viva e um sorteio de semente fixa na parada.
   */
  fogo.avancar = (t, aleatorio = Math.random) => {
    const dt = antes === null ? 0 : Math.min(0.1, Math.max(0, t - antes));
    antes = t;
    fogo.t = t;

    // ---------- nascem ----------
    nascer(aleatorio, dt, bojos, () => {
      const u = sortearLugar(aleatorio, bojos.onde);
      const r = aleatorio();
      fogo.bojos.push({
        u,
        lado: r < 0.4 ? 1 : r < 0.7 ? -1 : 0,
        amp: entre(aleatorio, bojos.amplitude),
        // nem todo bojo acende o miolo
        calor: aleatorio() < 0.7 ? calor.bojos * (0.6 + 0.8 * aleatorio()) : 0,
        largura: entre(aleatorio, bojos.largura),
        idade: 0,
        dura: entre(aleatorio, bojos.dura),
      });
    });
    // As mordidas precisam ficar ENCOSTADAS umas nas outras, senão a
    // beirada vira uma linha reta com buracos: a que nasceria em cima de
    // outra, do mesmo lado, tenta outro lugar.
    nascer(aleatorio, dt, mordidas, () => {
      for (let tentativa = 0; tentativa < 4; tentativa++) {
        const u = aleatorio() * volta;
        const lado = aleatorio() < mordidas.fora ? 1 : -1;
        const r = entre(aleatorio, mordidas.raio);
        const junto = fogo.mordidas.some((m) => {
          if (m.lado !== lado) return false;
          const du = Math.abs(m.u - u);
          return Math.min(du, volta - du) < (m.r + r) * mordidas.espaco;
        });
        if (junto) continue;
        fogo.mordidas.push({
          u,
          lado,
          r,
          funda: entre(aleatorio, mordidas.funda),
          idade: 0,
          dura: entre(aleatorio, mordidas.dura),
        });
        return;
      }
    });
    nascer(aleatorio, dt, linguas, () => {
      const u = sortearLugar(aleatorio, linguas.onde);
      const [, , nx, ny] = ponto(u);
      // em cima, por fora; embaixo, por dentro; nos lados, dos dois jeitos
      const lado = ny < -0.5 ? 1 : ny > 0.5 ? -1 : aleatorio() < linguas.fora ? 1 : -1;
      // Para onde ela aponta: para cima, puxada para o lado de fora da
      // faixa. Nos lados, mais para cima (as farpas inclinadas da Fire).
      const ex = nx * lado;
      const ey = ny * lado - 0.7 - 1.0 * nx * nx;
      const n = Math.hypot(ex, ey) || 1;
      const sobe = -ey / n;
      fogo.linguas.push({
        u,
        lado,
        dx: ex / n,
        dy: ey / n,
        // nos lados e quem aponta para baixo é curta
        comprimento:
          entre(aleatorio, linguas.comprimento) *
          (0.35 + 0.65 * Math.max(0, sobe)) *
          (1 - 0.45 * nx * nx),
        curva: (aleatorio() < 0.5 ? -1 : 1) * entre(aleatorio, [0.4, 1]),
        fase: aleatorio() * Math.PI * 2,
        solta: sobe > 0.6 && aleatorio() < linguas.solta,
        bulbo: lado < 0 && ny > 0.5,
        soltou: false,
        idade: 0,
        dura: entre(aleatorio, linguas.dura),
      });
    });
    nascer(aleatorio, dt, brasas, () => {
      const u = sortearLugar(aleatorio, brasas.onde);
      const [x, y, nx, ny] = ponto(u);
      const lado = ny < 0 ? 1 : -1;
      const g = lado > 0 ? grossuraEm(fora, u) : grossuraEm(dentro, u);
      soltarBrasa(
        aleatorio,
        x + nx * lado * g,
        y + ny * lado * g,
        entre(aleatorio, brasas.raio),
        (aleatorio() - 0.5) * 6,
        -entre(aleatorio, brasas.subida)
      );
    });

    // ---------- andam ----------
    for (const b of fogo.bojos) b.u = fluir(b.u, dt);
    for (const m of fogo.mordidas) m.u = fluir(m.u, dt);
    for (const l of fogo.linguas) l.u = fluir(l.u, dt);
    for (const b of fogo.brasas) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 1 - 2 * dt;
    }
    envelhecer(fogo.bojos, dt);
    envelhecer(fogo.mordidas, dt);
    envelhecer(fogo.linguas, dt);
    envelhecer(fogo.brasas, dt);

    engrossar(t);

    // ---------- as línguas se soltam ----------
    // Quando a língua chega no alto, a ponta vira brasa e o resto encolhe
    // de volta para a faixa, como na gravação: o fogo de baixo sobe,
    // estrangula e solta uma gota que vira lua.
    for (const l of fogo.linguas) {
      const p = l.idade / l.dura;
      if (l.solta && !l.soltou && p > 0.5) {
        l.soltou = true;
        const f = forma(l);
        soltarBrasa(
          aleatorio,
          f.mx + (f.tx - f.mx) * 0.35,
          f.my + (f.ty - f.my) * 0.35,
          f.rm * 1.35,
          l.dx * 8 + (aleatorio() - 0.5) * 4,
          Math.min(-10, l.dy * entre(aleatorio, brasas.subida))
        );
      }
    }
  };

  /**
   * A forma de uma língua agora: a raiz (dentro da faixa), o meio e a
   * ponta, e os raios. Duas gotas emendadas — raiz→meio e meio→ponta —
   * com o meio deslocado para o lado: a língua sai curva, como espinho.
   */
  const forma = (l) => {
    const p = l.idade / l.dura;
    const [x, y, nx, ny] = ponto(l.u);
    const g = l.lado > 0 ? grossuraEm(fora, l.u) : grossuraEm(dentro, l.u);
    // cresce rápido e encolhe devagar; depois de soltar, encolhe de vez
    let alto = p < 0.3 ? Math.sin((p / 0.3) * (Math.PI / 2)) : 1 - ((p - 0.3) / 0.7) ** 1.6;
    if (l.soltou) alto *= 0.45;
    const L = l.comprimento * alto;
    // a ponta balança de um lado para o outro enquanto a língua vive
    const curva = l.curva + 0.35 * Math.sin(fogo.t * 9 + l.fase);
    const px = -l.dy;
    const py = l.dx;
    const ax = x + nx * l.lado * g * 0.3;
    const ay = y + ny * l.lado * g * 0.3;
    // as de baixo, que sobem para dentro do quadro, são bulbos gordos que
    // estrangulam e soltam a lua; as outras, pontas
    const ra = Math.max(1, g * (l.bulbo ? 1.35 : 1.05));
    return {
      ax,
      ay,
      ra,
      mx: ax + l.dx * (g * 0.7 + L * 0.45) + px * curva * L * 0.12,
      my: ay + l.dy * (g * 0.7 + L * 0.45) + py * curva * L * 0.12,
      rm: Math.max(0.45, ra * (l.bulbo ? 0.72 : 0.5)),
      tx: ax + l.dx * (g * 0.7 + L) + px * curva * L * 0.36,
      ty: ay + l.dy * (g * 0.7 + L) + py * curva * L * 0.36,
    };
  };
  fogo.forma = forma;
  fogo.grossuraEm = grossuraEm;

  engrossar(0);
  return fogo;
}

/**
 * A profundidade numa grade de `passo` unidades cobrindo o canvas
 * inteiro, no instante em que o fogo está (ver `avancar`).
 */
export function grade(fogo, passo) {
  const n = Math.floor(150 / passo) + 1;
  // a mesma memória de um quadro para o outro: 90 mil números a cada
  // 33 ms seriam lixo para o coletor
  if (!fogo.memoria || fogo.memoria.length !== n * n) fogo.memoria = new Float32Array(n * n);
  const v = fogo.memoria.fill(VAZIO);
  const { meio, raio, reta, trecho, lo, hi } = fogo.linha;
  const { fora, dentro, miolo, du } = fogo;
  const M = fora.length;
  const limFora = fogo.maxFora + 1;
  const limDentro = fogo.maxDentro + 1;
  const cel = (x) => (x + 25) / passo;

  // ---------- a faixa ----------
  // Para cada ponto, a distância à linha e a posição dele na volta (para
  // ler a grossura dali). A profundidade é a distância à beirada mais
  // perto: a de fora ou a de dentro.
  //
  // Só as células perto da linha são visitadas: nas linhas da grade que
  // cortam o miolo da foto, só os dois trechos dos lados; nas de cima e
  // de baixo, a largura toda. (A grade inteira tem 90 mil células, e o
  // fogo mora em menos de um terço delas.)
  const coluna = (qx) => Math.round((qx + 75) / passo);
  const trechos = [0, 0, 0, 0];
  for (let j = 0; j < n; j++) {
    const y = -25 + j * passo;
    const qy = y - 50;
    const Y = Math.abs(qy);
    if (Y > meio + limFora + passo) continue;
    const ay = Y - (meio - raio);
    const longe = meio + limFora + passo;
    if (Y < meio - limDentro - passo) {
      const perto = meio - limDentro - passo;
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
    for (let t = 0; t < 4; t += 2) {
      const i0 = Math.max(0, trechos[t]);
      const i1 = Math.min(n - 1, trechos[t + 1]);
      for (let i = i0; i <= i1; i++) {
        const x = -25 + i * passo;
        const qx = x - 50;
        const ax = Math.abs(qx) - (meio - raio);
        let d;
        let u;
        if (ax > 0 && ay > 0) {
          d = Math.sqrt(ax * ax + ay * ay) - raio;
          if (d > limFora || d < -limDentro) continue;
          if (qy < 0) {
            u =
              qx > 0
                ? reta + raio * Math.atan2(ax, ay)
                : 3 * trecho + reta + raio * Math.atan2(ay, ax);
          } else {
            u =
              qx > 0
                ? trecho + reta + raio * Math.atan2(ay, ax)
                : 2 * trecho + reta + raio * Math.atan2(ax, ay);
          }
        } else if (ax >= ay) {
          d = ax - raio;
          if (d > limFora || d < -limDentro) continue;
          u = qx > 0 ? trecho + (y - lo) : 3 * trecho + (hi - y);
        } else {
          d = ay - raio;
          if (d > limFora || d < -limDentro) continue;
          u = qy < 0 ? x - lo : 2 * trecho + (hi - x);
        }
        const f = u / du;
        const k = Math.floor(f);
        const w = f - k;
        const k0 = ((k % M) + M) % M;
        const k1 = (k0 + 1) % M;
        const gf = fora[k0] + (fora[k1] - fora[k0]) * w;
        const gd = dentro[k0] + (dentro[k1] - dentro[k0]) * w;
        const mi = miolo[k0] + (miolo[k1] - miolo[k0]) * w;
        // a faixa, com a profundidade presa abaixo do nível do miolo, e a
        // lente, no meio da faixa, que passa dele (ver CHAMA.niveis)
        // A lente é gorda ou não é: o calor conta em dobro, com um desconto,
        // e as pontas dela saem curtas e afiadas (as amêndoas da Fire) em
        // vez de um fio amarelo comprido onde o calor mal passa de zero. E
        // ela nunca passa da meia grossura da faixa menos uma folga: onde a
        // faixa afina, a lente some.
        const fundo = Math.min(gf - d, gd + d);
        const cabe = Math.min(2 * mi - 0.5, (gf + gd) / 2 - 1.1);
        const lente = Math.min(cabe - Math.abs(d - (gf - gd) / 2), fundo - 0.7);
        v[j * n + i] = Math.max(Math.min(fundo, TETO_DA_FAIXA), MIOLO + lente);
      }
    }
  }

  // percorre as células de um retângulo do desenho
  const caixa = (x0, y0, x1, y1, fazer) => {
    const i0 = Math.max(0, Math.floor(cel(x0)));
    const i1 = Math.min(n - 1, Math.ceil(cel(x1)));
    const j0 = Math.max(0, Math.floor(cel(y0)));
    const j1 = Math.min(n - 1, Math.ceil(cel(y1)));
    for (let j = j0; j <= j1; j++) {
      const y = -25 + j * passo;
      for (let i = i0; i <= i1; i++) fazer(j * n + i, -25 + i * passo, y);
    }
  };

  // ---------- as mordidas ----------
  // Cada uma é um círculo encostado na beirada, do lado de fora da faixa
  // (ou do de dentro), entrando `funda` do raio nela. Duas vizinhas deixam
  // entre si a cúspide. Elas recortam só a faixa, ANTES das línguas: uma
  // mordida em cima de uma língua larga abria um furo redondo no meio
  // dela.
  const { ponto } = fogo.linha;
  for (const m of fogo.mordidas) {
    const p = m.idade / m.dura;
    const r = m.r * Math.sqrt(onda(p));
    if (r < 0.2) continue;
    const [x, y, nx, ny] = ponto(m.u);
    const g = m.lado > 0 ? fogo.grossuraEm(fora, m.u) : fogo.grossuraEm(dentro, m.u);
    const afasta = g + r * (1 - m.funda);
    const cx = x + nx * m.lado * afasta;
    const cy = y + ny * m.lado * afasta;
    caixa(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (o, px, py) => {
      const dd = Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy)) - r;
      if (dd < v[o]) v[o] = dd;
    });
  }

  // ---------- as línguas ----------
  for (const l of fogo.linguas) {
    const f = fogo.forma(l);
    const teto = l.bulbo ? Infinity : TETO_DA_FAIXA;
    const m = f.ra + 1.5;
    caixa(
      Math.min(f.ax, f.mx, f.tx) - m,
      Math.min(f.ay, f.my, f.ty) - m,
      Math.max(f.ax, f.mx, f.tx) + m,
      Math.max(f.ay, f.my, f.ty) + m,
      (o, x, y) => {
        const a = capsula(x, y, f.ax, f.ay, f.mx, f.my, f.ra, f.rm);
        const b = capsula(x, y, f.mx, f.my, f.tx, f.ty, f.rm, 0.04);
        // só o bulbo de baixo passa do nível do miolo (a gota amarela da
        // Fire); nas outras, a raiz gorda acendia uma conta amarela na faixa
        v[o] = smax(v[o], Math.min(-Math.min(a, b), teto), 1.8);
      }
    );
  }

  // ---------- as brasas ----------
  // Uma gota apontando para onde ela vai, menos a mordida de lado que a
  // deixa em lua: no começo a mordida é pequena e longe (a lua é gorda),
  // no fim ela é grande e está em cima da gota (a lua afina e some).
  for (const b of fogo.brasas) {
    const p = b.idade / b.dura;
    const r = b.r * (1 - 0.35 * p);
    const vel = Math.hypot(b.vx, b.vy) || 1;
    const ux = b.vx / vel;
    const uy = b.vy / vel;
    const tx = b.x + ux * r * 1.7;
    const ty = b.y + uy * r * 1.7;
    const mr = r * (0.7 + 0.45 * p);
    const afasta = r * (0.95 - 0.5 * p);
    const mx = b.x - uy * b.giro * afasta + ux * r * 0.35;
    const my = b.y + ux * b.giro * afasta + uy * r * 0.35;
    const m = r * 1.9 + 1;
    caixa(
      Math.min(b.x, tx) - m,
      Math.min(b.y, ty) - m,
      Math.max(b.x, tx) + m,
      Math.max(b.y, ty) + m,
      (o, x, y) => {
        const gota = -capsula(x, y, b.x, b.y, tx, ty, r, 0.04);
        const mordida = Math.sqrt((x - mx) * (x - mx) + (y - my) * (y - my)) - mr;
        v[o] = smax(v[o], Math.min(gota, mordida), 0.5);
      }
    );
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
  let comecou = false;

  return ({ t, ms, W, H, k }) => {
    // relidas a cada segundo, para acompanhar tema e cor escolhida
    if (ms - leuCoresEm > 1000) {
      niveis = receita.niveis.map((nivel) => ({ ...nivel, cor: rgbDe(canvas, nivel.cor, pixel) }));
      const [r, g, b] = rgbDe(canvas, receita.brilho.cor, pixel);
      corDoBrilho = `rgb(${r} ${g} ${b} / ${receita.brilho.forca})`;
      leuCoresEm = ms;
    }
    // Na primeira vez, o fogo já vem aceso: um segundo e meio andado de
    // uma vez (em passos de 0,1 s, o maior que o motor aceita), senão a
    // moldura nasceria só com a faixa lisa.
    if (!comecou) {
      comecou = true;
      for (let q = 15; q > 0; q--) fogo.avancar(t - q * 0.1);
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
    // A grade acompanha o pixel (meia unidade na tela grande, mais rala na
    // pequena), e a borda tem um pixel e pouco em qualquer tamanho.
    const pxPorUnidade = k * esc;
    const passo = Math.min(1.2, Math.max(0.5, 1.2 / pxPorUnidade));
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
// aparecem juntas) e as cores.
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
  raio: 6,
  largura: 2.8,
  irregular: 1.1,
  serpente: 3,
  // o fogo junta embaixo: os cantos de baixo são as poças amarelas
  cantos: [0.6, 1, 1, 0.6],
  calor: { cantos: [1.3, 2.6, 2.6, 1.3], bojos: 0.85, limiar: 0.6 },
  velocidade: 50,
  bojos: {
    taxa: 22,
    amplitude: [1.5, 3.2],
    largura: [3.5, 7],
    dura: [0.45, 0.85],
    onde: { cima: 0.35, baixo: 0.6, lados: 1 },
  },
  mordidas: {
    taxa: 300,
    raio: [2.2, 4.2],
    funda: [0.22, 0.5],
    dura: [0.3, 0.6],
    fora: 0.5,
    // o quanto duas vizinhas podem se sobrepor (1: só encostam)
    espaco: 0.75,
  },
  linguas: {
    taxa: 26,
    comprimento: [6, 12.5],
    dura: [0.4, 0.75],
    solta: 0.4,
    fora: 0.6,
    onde: { cima: 1, baixo: 0.45, lados: 0.75 },
  },
  brasas: {
    taxa: 1.5,
    raio: [1.4, 2.4],
    subida: [18, 30],
    dura: [0.4, 0.7],
    onde: { cima: 0.4, baixo: 1, lados: 0.1 },
  },
};

export const CHAMA = {
  campo: { ...GEOMETRIA, semente: 5 },
  // A beirada vermelho-laranja, o corpo laranja e as lentes amarelas da
  // Fire (medidas: #E44E1E, #FD6120, #FFF607). O amarelo tem uma passagem
  // curta para o laranja, como na referência, onde a lente quase brilha.
  niveis: [
    { limite: 0, cor: "oklch(from var(--gold) 0.625 0.194 calc(h - 43))" },
    { limite: 0.55, cor: "oklch(from var(--gold) 0.687 0.203 calc(h - 40))", suave: 0.35 },
    { limite: MIOLO, cor: "oklch(from var(--gold) 0.93 0.19 calc(h + 26))", suave: 0.45 },
  ],
  brilho: {
    cor: `color-mix(in oklch, oklch(from var(--gold) 0.66 0.2 calc(h - 42)) 80%, ${ACENTO})`,
    forca: 0.55,
    raio: 2.6,
  },
};

export const SOMBRA = {
  campo: { ...GEOMETRIA, semente: 7 },
  // A beirada violeta da Shadow Fire (medida: #4500A1, a mais viva) e o
  // miolo preto, que na gravação se desfaz no violeta em degradê — por
  // isso as passagens largas. Onde a faixa é fina fica só o violeta, como
  // a linha de baixo da referência.
  niveis: [
    { limite: 0, cor: "oklch(from var(--purple) 0.4 0.215 calc(h - 11))" },
    { limite: 1.05, cor: "oklch(from var(--purple) 0.25 0.14 calc(h - 5))", suave: 0.7 },
    { limite: 2, cor: "oklch(from var(--purple) 0.08 0.035 h)", suave: 0.9 },
  ],
  brilho: {
    cor: `color-mix(in oklch, oklch(from var(--purple) 0.42 0.21 calc(h - 11)) 85%, ${ACENTO})`,
    forca: 0.75,
    raio: 3,
  },
};
