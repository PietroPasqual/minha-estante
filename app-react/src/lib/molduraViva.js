// ---------- O motor das molduras vivas (Sombra e Chama) ----------
// As duas imitam molduras animadas da loja de pontos da Steam — a
// "Shadow Fire" e a "Fire" —, e as duas são o mesmo tipo de desenho:
// manchas macias ao longo da borda da foto, recalculadas a cada quadro
// por ruído, mais partículas que nascem na linha e sobem. O que muda é a
// receita de cada uma (medidas, partículas, cores), que mora no próprio
// componente. Aqui fica o que é comum:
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
