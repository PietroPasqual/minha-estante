// ---------- O motor das molduras de fogo (Sombra e Chama) ----------
// As duas são o mesmo desenho — as labaredas da "Shadow Fire" da loja de
// pontos da Steam, que o dono deu de base para as duas (ver "as
// labaredas" abaixo) —, com receitas diferentes: medidas e cores (SOMBRA
// e CHAMA, no fim deste arquivo). A geometria de cada quadro sai daqui, e
// quem pinta é o componente vivo (canvas) ou o MolduraArte (o SVG parado
// dos avatares pequenos): o mesmo fogo nos dois. Aqui fica também o que é
// comum:
//
//   contornoVivo  o contorno da foto, com canto de raio próprio
//   ruido         ruído periódico ao longo da volta, que anda no tempo
//   picoDeCanto   o engrossamento nos cantos "quentes"
//   tingir        uma cópia da máscara, engrossada e pintada de uma cor
//   corDe         resolve uma cor CSS (com var() e cor relativa) para o canvas
//
// E o laço de quadros (tamanho, ritmo, pausa fora da tela) é um hook, e
// por isso mora em hooks/useLacoDeMoldura.js: lib/ é lógica pura.
//
// ---------- as coordenadas ----------
// As mesmas do MolduraArte: a foto é o quadrado de 0 a 100, e o canvas
// cobre de -25 a 125 (por isso ele ocupa 150% da foto, como o `<svg>`).

/** Um ponto do contorno da foto, crescido `folga` para fora, com a normal. */
export function contornoVivo(s, folga, raio) {
  const r = raio + folga;
  const lado = 100 + 2 * folga - 2 * r;
  const arco = (Math.PI * r) / 2;
  const total = 4 * (lado + arco);
  let d = ((((s % 1) + 1) % 1) * total + lado / 2) % total;
  const cantos = [
    [100 + folga - r, -folga + r, -Math.PI / 2],
    [100 + folga - r, 100 + folga - r, 0],
    [-folga + r, 100 + folga - r, Math.PI / 2],
    [-folga + r, -folga + r, Math.PI],
  ];
  const retas = [
    [-folga + r, -folga, 1, 0],
    [100 + folga, -folga + r, 0, 1],
    [100 + folga - r, 100 + folga, -1, 0],
    [-folga, 100 + folga - r, 0, -1],
  ];
  for (let i = 0; i < 4; i++) {
    const [x0, y0, dx, dy] = retas[i];
    if (d <= lado) return { x: x0 + dx * d, y: y0 + dy * d, nx: dy, ny: -dx };
    d -= lado;
    if (d <= arco) {
      const [cx, cy, a0] = cantos[i];
      const a = a0 + d / r;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) };
    }
    d -= arco;
  }
  return contornoVivo(0, folga, raio);
}

/**
 * Ruído ao longo da volta (`s` de 0 a 1, periódico) que anda no tempo:
 * senos de frequências crescentes, cada um com fase e velocidade
 * sorteadas. Devolve algo entre -1 e 1 (raramente passa de 0,5).
 */
export function ruido(semente) {
  let x = semente;
  const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const ondas = [3, 5, 8, 13, 21, 34, 55].map((f, i) => ({
    f,
    a: [0.7, 0.8, 0.8, 0.7, 0.6, 0.5, 0.4][i],
    p: rnd() * Math.PI * 2,
    v: (rnd() - 0.5) * [0.4, 0.6, 0.9, 1.3, 1.9, 2.6, 3.4][i],
  }));
  const soma = ondas.reduce((t, o) => t + o.a, 0);
  return (s, t) =>
    ondas.reduce((acc, o) => acc + o.a * Math.sin(Math.PI * 2 * (o.f * s + o.v * t) + o.p), 0) /
    soma;
}

/**
 * O pico dos cantos "quentes": [posição na volta, força, largura]. As
 * posições são 0.125 (cima-direita), 0.375 (baixo-direita), 0.625
 * (baixo-esquerda) e 0.875 (cima-esquerda).
 */
export function picoDeCanto(s, cantos) {
  let r = 0;
  for (const [sc, f, larg] of cantos) {
    let d = s - sc;
    d -= Math.round(d);
    r = Math.max(r, f * Math.exp(-(d * d) / (2 * larg * larg)));
  }
  return r;
}

/**
 * Pinta de `cor` uma cópia da máscara `fonte`, engrossada `dilata`
 * unidades (desenhada deslocada em volta), numa tela de apoio. Tingir a
 * cópia INTEIRA, e não cada mancha, é o que impede a cor de uma mancha de
 * pintar por cima da vizinha.
 */
export function tingir(apoio, fonte, cor, dilata, k) {
  const tx = apoio.getContext("2d");
  tx.globalCompositeOperation = "source-over";
  tx.clearRect(0, 0, apoio.width, apoio.height);
  if (dilata) {
    const d = dilata * k;
    const e = d * 0.7;
    for (const [ox, oy] of [
      [d, 0],
      [-d, 0],
      [0, d],
      [0, -d],
      [e, e],
      [-e, e],
      [e, -e],
      [-e, -e],
    ]) {
      tx.drawImage(fonte, ox, oy);
    }
  } else {
    tx.drawImage(fonte, 0, 0);
  }
  tx.globalCompositeOperation = "source-in";
  tx.fillStyle = cor;
  tx.fillRect(0, 0, apoio.width, apoio.height);
  return apoio;
}

/**
 * O canvas não entende `var()`: a cor é resolvida pelo próprio elemento,
 * que herda as variáveis do tema e da cor escolhida pela pessoa.
 */
export function corDe(el, expressao) {
  el.style.color = expressao;
  return getComputedStyle(el).color;
}

// ~30 quadros por segundo: o ritmo da Shadow Fire, e metade do trabalho
// de desenhar a 60.
export const QUADRO_MS = 33;

/** Uma tela de apoio do mesmo tamanho da principal. */
export function apoio(W, H, tela) {
  const c = tela || document.createElement("canvas");
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
  }
  return c;
}

/** O passo de tempo de um quadro, em segundos (para as partículas). */
export const PASSO = QUADRO_MS / 1000;

// ============================================================
// As labaredas: o desenho das duas, na forma da "Shadow Fire"
// ============================================================
// Estudada de novo, ampliada cinco vezes, a "Shadow Fire" não é feita de
// manchas redondas: é uma LINHA fina e contínua (violeta) com LASCAS
// angulosas por cima — pontas afiadas, como papel rasgado ou labareda —
// que atravessam a linha, a ponta de fora mais comprida que a de dentro e
// as duas puxadas para cima, como fogo. E fiapos em gancho que se soltam
// e sobem. Tudo ferve: 21 quadros em 0,7 s. As versões anteriores eram
// manchas macias (bolinhas), e liam como fumaça ou como bolha.
//
// A Sombra e a Chama passaram a ser esse mesmo desenho, com cores
// diferentes. Aqui fica a GEOMETRIA — os polígonos de um quadro —, e
// quem pinta é o componente (no canvas, viva) ou o MolduraArte (no SVG,
// parada): o mesmo fogo nos dois.

/**
 * Prepara as labaredas e devolve `quadro(t, aleatorio)`, que dá a
 * geometria de um instante: `linha` (os pontos da linha fechada), `corpo`
 * (as manchas [x, y, raio] da faixa), `lascas`
 * (polígonos), `miolos` (as mesmas lascas, estreitas: o miolo claro do
 * fogo), `fiapos` ([polígono, opacidade]) e `brasas` ([x, y, raio,
 * opacidade]). `aleatorio` é a fervura de quadro para quadro:
 * `Math.random` na viva, um sorteio de semente fixa na parada.
 *
 * Os fiapos e as brasas são partículas — nascem, andam e morrem —, então
 * guardam estado entre as chamadas: cada moldura viva prepara as suas.
 */
export function labaredas({
  raio,
  folga,
  cantos,
  semente = 7,
  lascas = 64,
  fora = 6,
  dentro = 3,
  largura = 2.4,
  subida = 0.4,
  taxaDeFiapos = 0.4,
  taxaDeBrasas = 0,
  corpo = 1.5,
  escalaDoMiolo = 0.45,
  taxaDeLinguas = 0,
  alturaDaLingua = 12,
  bolotas = 3,
  desvio = 1.4,
  granulo = 1,
  tremido = 0.2,
  larguraDaLingua = 1.4,
  brasa = [0.5, 0.4],
}) {
  const rAlto = ruido(semente);
  const rLargo = ruido(semente + 11);
  const rTorto = ruido(semente + 23);
  const rLugar = ruido(semente + 37);
  const rTam = ruido(semente + 51);
  const rBolota = ruido(semente + 67);
  const rDesvio = ruido(semente + 79);
  const contorno = (s, f) => contornoVivo(s, f, raio);
  const fiapos = [];
  const brasas = [];
  const linguas = [];

  return (t, aleatorio = Math.random) => {
    const tremor = () => (aleatorio() - 0.5) * 0.35;
    // O centro da faixa serpenteia: um ponto do contorno, empurrado ao
    // longo da normal por duas ondas largas que andam no tempo. A linha,
    // o corpo e a base das lascas seguem o mesmo caminho.
    const ondula = (s) => {
      const p = contorno(s, folga);
      const d = desvio * (rDesvio(s * 0.6, t * 0.4) + 0.55 * rDesvio(s * 1.9 + 0.3, t * 0.7));
      return { ...p, x: p.x + p.nx * d, y: p.y + p.ny * d };
    };

    // ---------- a linha ----------
    const linha = [];
    for (let i = 0; i < 160; i++) {
      const p = ondula(i / 160);
      linha.push([p.x, p.y]);
    }

    // ---------- o corpo ----------
    // Manchas redondas ao longo da faixa, finas, que engordam em bolotas
    // alongadas (`s * 0.8`) e nos cantos quentes: é a espessura que ferve
    // da referência, e o que as lascas sozinhas não davam — sem o corpo,
    // a faixa lia como cristal. O `granulo` abaixa a frequência dos
    // ruídos da grossura e o `tremido` sorteia cada mancha a cada quadro:
    // na Sombra, altos, ela ferve; na Chama, baixos, a faixa é uma fita
    // lisa (com os dois altos, saía um colar de contas).
    const manchas = [];
    for (let i = 0; i < 220; i++) {
      const s = i / 220;
      const p = ondula(s);
      const bolota = Math.max(0, rBolota(s * 0.8 * granulo, t * 0.9));
      const r =
        corpo * (0.6 + 0.5 * rTam(s * granulo, t * 0.5)) +
        bolotas * bolota ** 1.4 +
        picoDeCanto(s, cantos) * 1.5;
      manchas.push([p.x, p.y, Math.max(0.35, r * (1 + (aleatorio() - 0.5) * tremido))]);
    }

    // ---------- as lascas ----------
    // Largas e sobrepostas, elas se fundem numa faixa contínua de
    // espessura irregular — é a faixa da referência; estreitas, saíam em
    // fila como uma coroa de espinhos. Cada uma é um polígono de beirada
    // dentada (os entalhes sorteados a cada quadro) com uma ponta para
    // fora e outra para dentro. A maioria é baixa e só umas poucas crescem
    // (a altura vai ao QUADRADO do ruído): a labareda alta é a exceção.
    // A ponta é o vetor da normal MAIS um puxão para cima (`subida`): em
    // cima a ponta de fora cresce e a de dentro encolhe; embaixo é o
    // contrário — e a de dentro sobe para o quadro, como na referência.
    const lista = [];
    const estreitas = [];
    for (let i = 0; i < lascas; i++) {
      const s = (i + 0.5 + 0.45 * rLugar(i / lascas, t * 0.35)) / lascas;
      const p = ondula(s);
      const [nx, ny, tx, ty] = [p.nx, p.ny, -p.ny, p.nx];
      const quente = picoDeCanto(s, cantos);
      const alto = Math.max(0, rAlto(s * 1.7, t * 0.9) + 0.35);
      const altoDentro = Math.max(0, rAlto(s * 2.3 + 0.5, t * 1.1) + 0.3);
      const fo = (0.2 + 1.5 * alto ** 2) * fora * (1 + quente * 0.8) * (0.85 + aleatorio() * 0.3);
      const de = (0.35 + 1.2 * altoDentro ** 2) * dentro * (1 + quente * 0.5);
      const w = largura * (0.6 + 0.8 * Math.abs(rLargo(s * 2, t * 0.7))) * (1 + quente * 0.4);
      const torto = rTorto(s * 3, t * 1.4) * 1.6;
      const entalhes = [0, 1, 2, 3].map(() => (aleatorio() - 0.5) * 0.5);
      const lasca = (esc) => {
        const [a, b, c] = [fo * esc, de * esc, w * Math.min(1, esc * 1.4)];
        // [ao longo da normal, ao longo da linha, para cima]
        const P = (d, l, cima) => [
          p.x + nx * d + tx * l + tremor(),
          p.y + ny * d + ty * l - cima + tremor(),
        ];
        return [
          P(-b * 0.35, -c, 0),
          P(a * 0.3, -c * (0.85 + entalhes[0]), a * subida * 0.3),
          P(a * 0.6, -c * 0.4 + torto * 0.3, a * subida * 0.6),
          P(a, torto, a * subida),
          P(a * 0.55, c * 0.35 + torto * 0.4, a * subida * 0.5),
          P(a * 0.25, c * (0.9 + entalhes[1]), a * subida * 0.25),
          P(-b * 0.3, c, 0),
          P(-b * 0.7, c * (0.4 + entalhes[2]), b * subida * 0.6),
          P(-b, -torto * 0.4, b * subida),
          P(-b * 0.6, -c * (0.5 + entalhes[3]), b * subida * 0.5),
        ];
      };
      lista.push(lasca(1));
      estreitas.push(lasca(escalaDoMiolo));
    }

    // ---------- os fiapos ----------
    // Gotas de ponta fina que se soltam da linha e sobem, a ponta
    // balançando como um gancho, encolhendo e sumindo no fim.
    if (aleatorio() < taxaDeFiapos) {
      const p = contorno(aleatorio(), folga);
      fiapos.push({
        x: p.x + p.nx * 1.5,
        y: p.y + p.ny * 1.5,
        vx: p.nx * 3 + (aleatorio() - 0.5) * 3,
        vy: -(8 + aleatorio() * 8),
        h: 2.5 + aleatorio() * 2.5,
        w: 0.8 + aleatorio() * 0.6,
        vida: 0,
        dura: 0.35 + aleatorio() * 0.4,
        fase: aleatorio() * Math.PI * 2,
      });
    }
    const soltos = [];
    for (let i = fiapos.length - 1; i >= 0; i--) {
      const f = fiapos[i];
      f.vida += PASSO;
      if (f.vida > f.dura) {
        fiapos.splice(i, 1);
        continue;
      }
      f.x += f.vx * PASSO;
      f.y += f.vy * PASSO;
      const u = f.vida / f.dura;
      const h = f.h * (1 - u * 0.5);
      const ponta = f.x + Math.sin(f.fase + f.vida * 9) * h * 0.4;
      soltos.push([
        [
          [f.x - f.w, f.y],
          [f.x - f.w * 0.6, f.y - h * 0.5],
          [ponta, f.y - h],
          [f.x + f.w * 0.7, f.y - h * 0.45],
          [f.x + f.w, f.y],
          [f.x, f.y + f.w * 0.8],
        ],
        u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3,
      ]);
    }

    // ---------- as línguas ----------
    // Labaredas grandes PRESAS na faixa: nascem num ponto dela, crescem
    // subindo e balançando, e encolhem de volta. Medida na referência, a
    // faixa chega a subir um quinto do lado para dentro do quadro — são
    // estas, saindo da borda de baixo. A base anda com a faixa.
    if (aleatorio() < taxaDeLinguas) {
      linguas.push({
        s: aleatorio(),
        vida: 0,
        dura: 0.5 + aleatorio() * 0.5,
        h: alturaDaLingua * (0.5 + aleatorio() * 0.6),
        w: larguraDaLingua * (1 + aleatorio() * 0.85),
        fase: aleatorio() * Math.PI * 2,
      });
    }
    for (let i = linguas.length - 1; i >= 0; i--) {
      const l = linguas[i];
      l.vida += PASSO;
      if (l.vida > l.dura) {
        linguas.splice(i, 1);
        continue;
      }
      const h = l.h * Math.sin(Math.PI * (l.vida / l.dura)) ** 0.7;
      const p = ondula(l.s);
      const balanco = Math.sin(l.fase + l.vida * 10) * h * 0.25;
      const lingua = (esc) => {
        const [a, b] = [h * esc, l.w * Math.min(1, esc * 1.3)];
        return [
          [p.x - b, p.y + tremor()],
          [p.x - b * 0.8 + balanco * 0.3, p.y - a * 0.4],
          [p.x + balanco + tremor(), p.y - a],
          [p.x + b * 0.7 + balanco * 0.4, p.y - a * 0.45],
          [p.x + b, p.y + tremor()],
        ];
      };
      lista.push(lingua(1));
      estreitas.push(lingua(escalaDoMiolo));
    }

    // ---------- as brasas ----------
    if (aleatorio() < taxaDeBrasas) {
      const p = contorno(aleatorio(), folga + 2);
      brasas.push({
        x: p.x,
        y: p.y,
        vx: (aleatorio() - 0.5) * 4,
        vy: -(10 + aleatorio() * 8),
        r: brasa[0] + aleatorio() * brasa[1],
        vida: 0,
        dura: 0.8 + aleatorio() * 0.6,
      });
    }
    const pontos = [];
    for (let i = brasas.length - 1; i >= 0; i--) {
      const b = brasas[i];
      b.vida += PASSO;
      if (b.vida > b.dura) {
        brasas.splice(i, 1);
        continue;
      }
      b.x += b.vx * PASSO;
      b.y += b.vy * PASSO;
      const u = b.vida / b.dura;
      // encolhe subindo, e some no fim
      pontos.push([b.x, b.y, b.r * (1 - 0.45 * u), u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1]);
    }

    return {
      linha,
      corpo: manchas,
      lascas: lista,
      miolos: estreitas,
      fiapos: soltos,
      brasas: pontos,
    };
  };
}

/** Um polígono fechado no canvas, em coordenadas do desenho. */
function poligono(ctx, pts, X, Y) {
  ctx.beginPath();
  ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]));
  ctx.closePath();
  ctx.fill();
}

/**
 * Pinta a geometria de um quadro numa máscara (em preto): a `linha` com
 * a grossura dada (0 não pinta), o corpo e as lascas (estreitos, com
 * `estreitas`: o miolo do fogo), as línguas, os fiapos e as brasas.
 */
export function pintarLabaredas(
  ctx,
  geo,
  { X, Y, k, linha = 0, estreitas = false, lascas = true, fiapos = true, brasas = true, corpo = {} }
) {
  // o corpo pode sair mais estreito (`escala`) ou só onde engorda
  // (`menos`: tira um tanto do raio de cada mancha — as finas somem)
  const { escala = estreitas ? 0.45 : 1, menos = 0 } = corpo;
  ctx.fillStyle = "#000";
  ctx.strokeStyle = "#000";
  if (linha > 0) {
    ctx.lineWidth = linha * k;
    ctx.lineJoin = "round";
    ctx.beginPath();
    geo.linha.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
    ctx.closePath();
    ctx.stroke();
  }
  for (const [x, y, r] of geo.corpo) {
    const raio = r * escala - menos;
    if (raio <= 0) continue;
    ctx.beginPath();
    ctx.arc(X(x), Y(y), raio * k, 0, Math.PI * 2);
    ctx.fill();
  }
  if (lascas) for (const pts of estreitas ? geo.miolos : geo.lascas) poligono(ctx, pts, X, Y);
  if (fiapos)
    for (const [pts, alfa] of geo.fiapos) {
      ctx.globalAlpha = alfa;
      poligono(ctx, pts, X, Y);
    }
  ctx.globalAlpha = 1;
  if (brasas)
    for (const [x, y, r, alfa] of geo.brasas) {
      ctx.globalAlpha = alfa;
      ctx.beginPath();
      ctx.arc(X(x), Y(y), r * k, 0, Math.PI * 2);
      ctx.fill();
    }
  ctx.globalAlpha = 1;
}

// ---------- as receitas: as medidas e as cores de cada uma ----------
// Aqui, e não no componente, porque o SVG parado do MolduraArte desenha o
// mesmo fogo: as duas pontas leem a mesma receita. As medidas foram lidas
// na referência na mesma escala (a foto de 0 a 100).
//
// As cores são RELATIVAS às do app, sem nada escrito à mão. Na Sombra, o
// violeta vem do matiz do roxo do app, com claridade e croma fixos (o
// mesmo violeta nos dois temas), e a cor da pessoa entra de leve no
// brilho; as lascas são quase pretas, puxadas para o roxo. Na Chama, a
// beirada é o acento da pessoa com claridade e croma fixos (o matiz um
// pouco girado para o laranja), o corpo é a mistura dela com o ouro e o
// miolo é o ouro: com o vermelho padrão, os tons medidos na "Fire" da
// Steam. O croma acompanha o do acento (`min(c * 3, ...)`): no Preto e
// no Branco, quase cinza, o fogo sai dourado.
const ACENTO = "var(--acento-moldura, var(--acento))";
const VIOLETA = "oklch(from var(--purple) 0.32 0.17 calc(h - 8))";

export const SOMBRA = {
  receita: {
    raio: 2,
    folga: 1.2,
    // os cantos engrossam — mais os de baixo, como na referência
    cantos: [
      [0.375, 1, 0.03],
      [0.625, 1.15, 0.035],
      [0.125, 0.55, 0.025],
      [0.875, 0.75, 0.028],
    ],
    semente: 7,
    lascas: 40,
    fora: 2.6,
    dentro: 2,
    largura: 2.6,
    subida: 0.3,
    taxaDeFiapos: 0.45,
    corpo: 2.3,
    bolotas: 7,
    desvio: 1.8,
    escalaDoMiolo: 0.65,
    taxaDeLinguas: 0.07,
    alturaDaLingua: 14,
    larguraDaLingua: 2.6,
    // A grossura muda devagar: com o ruído fino, a faixa saía um colar de
    // contas pretas, e a referência são manchas longas que se fundem.
    granulo: 0.5,
    tremido: 0.05,
  },
  linha: 1.3,
  // Medidas na referência: os pixels da faixa vão do preto ao violeta
  // claro quase por igual — um quinto em cada faixa de claridade —, e o
  // mais claro não passa de rgb(76, 0, 169), no fio da beirada. Então a
  // faixa é pintada em degradê: o fio claro (`violeta`), o corpo, o
  // violeta fundo por dentro e o quase preto só nos calombos. A primeira
  // versão pintava tudo num violeta só, mais claro que o mais claro da
  // referência, e lia como neon.
  cores: {
    // o fio mais claro, só na beirada de fora (4% da faixa na referência)
    fio: "oklch(from var(--purple) 0.43 0.22 calc(h - 8))",
    violeta: VIOLETA,
    brilho: `color-mix(in oklch, ${VIOLETA} 88%, ${ACENTO})`,
    corpo: "oklch(from var(--purple) 0.26 0.14 calc(h - 8))",
    fundo: "oklch(from var(--purple) 0.16 0.08 calc(h - 8))",
    lasca: "oklch(from var(--purple) 0.08 0.03 h)",
  },
  // as máscaras de cada camada do degradê (a viva e a parada leem as
  // mesmas): o corpo mais fino por dentro e só os calombos para o preto
  mascaras: {
    meio: { corpo: { menos: 0.8 }, brasas: false },
    calombos: { corpo: { escala: 1, menos: 1.3 }, estreitas: true, fiapos: false, brasas: false },
  },
};

export const CHAMA = {
  // A Chama é a "Fire" da Steam, e não a "Shadow Fire": o dono separou as
  // duas ("faz a chama baseado nesse e a sombra no shadow fire"). Medida
  // na mesma régua, a Fire é quase o dobro da grossura da Shadow Fire (a
  // faixa tem de 8 a 14,5% do lado, mediana 11), ondula forte — sai até
  // ~9% para fora e para dentro — e é de desenho animado: borda
  // arredondada, sem lasca afiada nenhuma. No alto, línguas curtas sobem
  // para fora; embaixo, sobem para dentro do quadro, e soltam-se bolinhas
  // de fogo. O motor é o mesmo das labaredas, sem as lascas.
  receita: {
    raio: 3,
    folga: 0.8,
    // os cantos esquentam — mais os de baixo, onde o fogo junta
    cantos: [
      [0.375, 1.2, 0.04],
      [0.625, 1.3, 0.045],
      [0.875, 0.8, 0.03],
      [0.125, 0.7, 0.025],
    ],
    semente: 5,
    lascas: 0,
    subida: 0.6,
    taxaDeFiapos: 0.35,
    taxaDeBrasas: 0.3,
    corpo: 7,
    bolotas: 2,
    desvio: 3.2,
    escalaDoMiolo: 0.6,
    // a fita lisa: a grossura muda devagar ao longo da volta
    granulo: 0.4,
    tremido: 0,
    // línguas largas e de ponta redonda, não espinhos
    taxaDeLinguas: 0.45,
    alturaDaLingua: 10,
    larguraDaLingua: 2.2,
    // as bolinhas de fogo que sobem — embaixo, para dentro do quadro
    brasa: [1, 0.8],
  },
  linha: 1.5,
  // As três faixas concêntricas da referência, com as cores medidas nela
  // (ver o começo das receitas): coral por fora (40% da faixa), laranja
  // (28%) e o amarelo por dentro (32%). As máscaras de cada faixa — o
  // corpo cada vez mais fino — moram aqui, e não no componente, porque o
  // SVG parado desenha as mesmas.
  cores: {
    borda: `oklch(from ${ACENTO} 0.69 min(c * 3, 0.19) calc(h + 10))`,
    corpo: `color-mix(in oklch, oklch(from ${ACENTO} 0.7 min(c * 3, 0.19) calc(h + 10)) 70%, oklch(from var(--gold) 0.84 0.16 h))`,
    miolo: `color-mix(in oklch, oklch(from var(--gold) 0.88 0.17 calc(h + 5)) 92%, oklch(from ${ACENTO} 0.72 0.2 h))`,
  },
  mascaras: {
    meio: { corpo: { escala: 1, menos: 1.5 }, estreitas: true },
    nucleo: { corpo: { menos: 2.7 }, lascas: false, fiapos: false, brasas: false },
  },
};
