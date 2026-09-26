import { describe, it, expect } from "vitest";
import {
  bulbos,
  camadasParadas,
  campoDeFogo,
  CHAMA,
  contornos,
  distanciaAoQuadro,
  grade,
  pintarNiveis,
  ruido,
  SOMBRA,
} from "./molduraViva";

/** O fogo de uma receita no instante `t`. */
const noInstante = (receita, t) => {
  const fogo = campoDeFogo(receita.campo);
  fogo.avancar(t);
  return fogo;
};

// O valor da grade no ponto (x, y) do desenho, na célula mais perto.
const naGrade = ({ v, n, passo }, x, y) =>
  v[Math.round((y + 25) / passo) * n + Math.round((x + 25) / passo)];

// ---------- o ruído ----------
describe("o ruído", () => {
  const r = ruido(42);

  it("é o mesmo para a mesma posição e semente, e outro com outra semente", () => {
    expect(r(3.7, -1.2)).toBe(ruido(42)(3.7, -1.2));
    expect(r(3.7, -1.2)).not.toBe(ruido(43)(3.7, -1.2));
  });

  it("fica em volta de 0,5 e é contínuo", () => {
    let min = Infinity;
    let max = -Infinity;
    let salto = 0;
    for (let u = 0; u < 40; u += 0.05) {
      const a = r(u, u * 0.37);
      min = Math.min(min, a);
      max = Math.max(max, a);
      salto = Math.max(salto, Math.abs(r(u + 0.01, u * 0.37) - a));
    }
    expect(min).toBeGreaterThan(-0.2);
    expect(max).toBeLessThan(1.2);
    expect(max - min).toBeGreaterThan(0.5);
    expect(salto).toBeLessThan(0.05);
  });
});

// ---------- tudo sobe ----------
// É a regra da animação original, estudada quadro a quadro, e o que a
// versão anterior quebrava: ali as peças nasciam, inchavam e murchavam no
// lugar, e o dono viu gelatina. Aqui, o fogo dos lados um instante depois
// tem de ser o de antes deslocado PARA CIMA, na velocidade medida na
// gravação (~50 unidades por segundo) — e não o de antes inchado.
describe("o fogo sobe", () => {
  // o fogo (sim ou não) na faixa do lado esquerdo, linha por linha
  const faixaEsquerda = (t) => {
    const g = grade(noInstante(SOMBRA, t), 0.5);
    const linhas = [];
    for (let y = 5; y <= 95; y += 0.5) {
      const linha = [];
      for (let x = -12; x <= 12; x += 0.5) linha.push(naGrade(g, x, y) > 0 ? 1 : 0);
      linhas.push(linha);
    }
    return linhas;
  };
  // quantas células diferem entre `b` e `a` deslocado `s` linhas
  const diferenca = (a, b, s) => {
    let d = 0;
    for (let j = 20; j < a.length - 20; j++) {
      for (let i = 0; i < a[j].length; i++) d += a[j + s][i] !== b[j][i] ? 1 : 0;
    }
    return d;
  };

  it.each([2, 7.3, 11.1])(
    "pelo lado, a %s s, o desenho de 0,1 s depois é o de antes mais para cima",
    (t) => {
      const antes = faixaEsquerda(t);
      const depois = faixaEsquerda(t + 0.1);
      let melhor = 0;
      for (let s = -16; s <= 16; s++) {
        if (diferenca(antes, depois, s) < diferenca(antes, depois, melhor)) melhor = s;
      }
      // `depois[j]` ~ `antes[j + s]`: s positivo é o que estava embaixo
      // chegando, ou seja, tudo subiu. Em linhas de meia unidade, 50 u/s
      // em 0,1 s são 10 linhas.
      expect(melhor).toBeGreaterThanOrEqual(7);
      expect(melhor).toBeLessThanOrEqual(13);
      // e o deslocamento explica o quadro novo muito melhor que ficar parado
      expect(diferenca(antes, depois, melhor)).toBeLessThan(diferenca(antes, depois, 0) * 0.6);
    }
  );

  // Os bulbos de baixo nascem na linha, sobem, encolhem e viram lua: a
  // mordida cresce enquanto a gota diminui.
  it("o bulbo de baixo nasce na linha, sobe, encolhe e vira lua", () => {
    const fogo = campoDeFogo(CHAMA.campo);
    let nascido = null;
    let t = 1;
    for (; t < 20 && !nascido; t += 0.01) {
      fogo.avancar(t);
      nascido = bulbos(fogo).find((b) => b.y > 99 && b.r < 1.5);
    }
    expect(nascido).toBeTruthy();
    const mesmo = (q) => bulbos(noInstante(CHAMA, q)).find((b) => Math.abs(b.x - nascido.x) < 1e-9);
    const meio = mesmo(t + 0.15);
    const fim = mesmo(t + 0.4);
    expect(meio.y).toBeLessThan(nascido.y - 4);
    expect(fim.y).toBeLessThan(meio.y);
    expect(fim.r).toBeLessThan(meio.r);
    expect(fim.mr / fim.r).toBeGreaterThan(meio.mr / meio.r);
  });
});

// ---------- o desenho ----------
describe("a grade do fogo", () => {
  it.each([
    ["Chama", CHAMA],
    ["Sombra", SOMBRA],
  ])("%s: a faixa dá a volta inteira, e o meio da foto fica vazio", (_, receita) => {
    for (const t of [1, 4.4, 9.9]) {
      const g = grade(noInstante(receita, t), 0.5);
      expect(naGrade(g, 50, 50)).toBeLessThan(0);
      // em cada ponto da volta, há fogo em algum lugar da normal
      const { folga } = receita.campo;
      const pontos = [];
      for (let a = 8; a <= 92; a += 4) {
        pontos.push(
          [a, -folga, 0, 1],
          [a, 100 + folga, 0, 1],
          [-folga, a, 1, 0],
          [100 + folga, a, 1, 0]
        );
      }
      for (const [x, y, nx, ny] of pontos) {
        let tem = false;
        for (let s = -8; s <= 8 && !tem; s += 0.5) tem = naGrade(g, x + nx * s, y + ny * s) > 0;
        expect(tem, `sem fogo perto de (${x}, ${y}) a ${t} s`).toBe(true);
      }
    }
  });

  it("nada passa do alcance: a grade longe da linha é vazia", () => {
    const fogo = noInstante(CHAMA, 3);
    const g = grade(fogo, 1);
    const { alcanceFora, raio } = CHAMA.campo;
    for (let j = 0; j < g.n; j++) {
      for (let i = 0; i < g.n; i++) {
        const d = distanciaAoQuadro(-25 + i, -25 + j, fogo.meio, raio);
        // os bulbos de cima sobem um pouco além
        if (d > alcanceFora + 8) expect(g.v[j * g.n + i]).toBeLessThan(0);
      }
    }
  });

  // O fogo parado é o que o feed mostra: tem de ser o MESMO em todo avatar
  // e a cada visita. O fogo não guarda estado, então o mesmo instante dá
  // o mesmo desenho, venha ele de onde vier.
  it("o mesmo instante, o mesmo desenho", () => {
    const um = contornos(grade(noInstante(CHAMA, CHAMA.instanteParado), 1), 0);
    const fogo = campoDeFogo(CHAMA.campo);
    fogo.avancar(99);
    fogo.avancar(CHAMA.instanteParado);
    const outro = contornos(grade(fogo, 1), 0);
    expect(um).toBe(outro);
    expect(um.length).toBeGreaterThan(500);
  });

  it("o miolo existe, mas é lente: bem menos área que o fogo", () => {
    const miolo = CHAMA.niveis[CHAMA.niveis.length - 1].limite;
    for (const t of [2, 6.5]) {
      const { v } = grade(noInstante(CHAMA, t), 0.5);
      const naFaixa = v.filter((x) => x > 0).length;
      const noMiolo = v.filter((x) => x > miolo).length;
      expect(noMiolo).toBeGreaterThan(0);
      expect(noMiolo / naFaixa).toBeLessThan(0.3);
    }
  });

  // A beirada é o que faz o traço de desenho: da mesma largura em volta de
  // tudo. Com o valor bruto, ela engrossava onde o fogo era raso e sumia
  // onde era fundo; como distância, logo depois da borda o valor cresce
  // perto de uma unidade por unidade andada para dentro.
  it("perto da borda, o valor é a distância até ela", () => {
    const { v, n } = grade(noInstante(SOMBRA, 5), 0.5);
    let perto = 0;
    let certo = 0;
    for (let j = 1; j < n - 1; j++) {
      for (let i = 1; i < n - 1; i++) {
        const o = j * n + i;
        if (v[o] < 0.3 || v[o] > 0.8) continue;
        // diferença centrada em células de meia unidade
        const inclinacao = Math.hypot(v[o + 1] - v[o - 1], v[o + n] - v[o - n]);
        perto++;
        if (inclinacao > 0.6 && inclinacao < 1.6) certo++;
      }
    }
    expect(perto).toBeGreaterThan(200);
    expect(certo / perto).toBeGreaterThan(0.8);
  });
});

describe("a pintura", () => {
  const cores = [
    [200, 0, 0],
    [0, 200, 0],
    [0, 0, 200],
  ];
  const niveis = CHAMA.niveis.map((nivel, i) => ({ ...nivel, cor: cores[i] }));
  const pintar = (valor) => {
    const n = 4;
    const v = new Float32Array(n * n).fill(valor);
    const img = { data: new Uint8ClampedArray(8 * 8 * 4), width: 8, height: 8 };
    const { data } = pintarNiveis(img, { v, n, passo: 50 }, 8 / 150, niveis, 0.2);
    return [...data.slice(12 * 4, 12 * 4 + 4)];
  };

  it("fora do fogo, nada", () => {
    expect(pintar(-5)).toEqual([0, 0, 0, 0]);
  });

  it("perto da borda, a beirada; mais para dentro, o corpo; no fundo, o miolo", () => {
    expect(pintar(0.2)).toEqual([200, 0, 0, 255]);
    expect(pintar(2)).toEqual([0, 200, 0, 255]);
    expect(pintar(9)).toEqual([0, 0, 200, 255]);
  });
});

// ---------- as receitas ----------
describe("as receitas", () => {
  // Na loja, a Fire e a Shadow Fire são o mesmo desenho em duas cores.
  it("a Chama e a Sombra têm o mesmo fogo, só a semente e as cores mudam", () => {
    const { semente: a, ...chama } = CHAMA.campo;
    const { semente: b, ...sombra } = SOMBRA.campo;
    expect(chama).toEqual(sombra);
    expect(a).not.toBe(b);
  });

  it.each([
    ["Chama", CHAMA],
    ["Sombra", SOMBRA],
  ])("%s: os níveis vão de fora para dentro, e as cores saem do app", (_, receita) => {
    const limites = receita.niveis.map((n) => n.limite);
    expect([...limites].sort((x, y) => x - y)).toEqual(limites);
    for (const { cor } of receita.niveis) {
      expect(cor).toMatch(/^oklch\(from var\(--(gold|purple)\)/);
    }
    // a cor da pessoa entra no brilho
    expect(receita.brilho.cor).toMatch(/var\(--acento/);
    expect(typeof receita.instanteParado).toBe("number");
  });

  // No SVG a passagem macia vira degraus: na Sombra o preto se desfaz no
  // violeta em mais de uma camada, e a última é o preto puro.
  it("o degradê da Sombra vira degraus no desenho parado", () => {
    const camadas = camadasParadas(SOMBRA.niveis);
    expect(camadas.length).toBeGreaterThan(SOMBRA.niveis.length);
    expect(camadas[camadas.length - 1].cor).toBe(SOMBRA.niveis[SOMBRA.niveis.length - 1].cor);
    const limites = camadas.map((c) => c.limite);
    expect([...limites].sort((x, y) => x - y)).toEqual(limites);
  });
});
