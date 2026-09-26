import { describe, it, expect } from "vitest";
import {
  camadasParadas,
  campoDeFogo,
  capsula,
  CHAMA,
  contornos,
  distanciaAoQuadro,
  grade,
  linhaDoQuadro,
  pintarNiveis,
  SOMBRA,
} from "./molduraViva";

// Um sorteio de semente fixa, para o fogo sair igual a cada execução.
const sorteio = (semente) => () => (semente = (semente * 16807) % 2147483647) / 2147483647;

/** O fogo andado `segundos` segundos, em quadros de 33 ms. */
const aceso = (receita, segundos = 1.5, semente = 11) => {
  const fogo = campoDeFogo(receita.campo);
  const rnd = sorteio(semente);
  for (let t = 0; t <= segundos; t += 0.033) fogo.avancar(t, rnd);
  return { fogo, rnd };
};

// A profundidade da grade no ponto (x, y) do desenho, na célula mais perto.
const naGrade = ({ v, n, passo }, x, y) =>
  v[Math.round((y + 25) / passo) * n + Math.round((x + 25) / passo)];

// ---------- a volta do quadro ----------
// Tudo o que mora na faixa — bojo, mordida, língua — tem endereço na
// volta, e a grade lê a grossura pelo caminho contrário (de um ponto do
// desenho para a posição na volta). Se as duas contas discordarem, a
// grossura de um lugar aparece em outro.
describe("a volta do quadro", () => {
  const linha = linhaDoQuadro(CHAMA.campo.folga, CHAMA.campo.raio);

  it("todo ponto da volta está na linha, com a normal de tamanho 1", () => {
    for (let u = 0; u < linha.volta; u += 0.7) {
      const [x, y, nx, ny] = linha.ponto(u);
      expect(Math.abs(distanciaAoQuadro(x, y, linha.meio, linha.raio))).toBeLessThan(1e-6);
      expect(Math.hypot(nx, ny)).toBeCloseTo(1, 6);
    }
  });

  it("fecha sem emenda: o fim da volta é o começo", () => {
    const [x0, y0] = linha.ponto(0);
    const [x1, y1] = linha.ponto(linha.volta - 1e-9);
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1e-6);
  });

  it("anda no sentido do relógio, com a normal para fora", () => {
    // o meio de cada lado: cima, direita, baixo, esquerda
    const meio = (k) => linha.ponto(k * linha.trecho + linha.reta / 2);
    expect(meio(0).slice(2)).toEqual([0, -1]);
    expect(meio(1).slice(2)).toEqual([1, 0]);
    expect(meio(2).slice(2)).toEqual([0, 1]);
    expect(meio(3).slice(2)).toEqual([-1, 0]);
  });

  // A grade acha a grossura de cada ponto pela posição dele na volta: com a
  // tabela da grossura trocada por uma onda curta ao longo da volta, a
  // profundidade em cima da linha tem de seguir a onda — nos lados e nos
  // cantos. Uma posição errada em poucas unidades já cai noutra fase dela.
  it("a grade lê a grossura do lugar certo da volta", () => {
    const fogo = campoDeFogo(CHAMA.campo);
    const M = fogo.fora.length;
    const onda = (u) => 1.4 + Math.sin((u / linha.volta) * Math.PI * 2 * 17);
    for (let i = 0; i < M; i++) {
      fogo.fora[i] = fogo.dentro[i] = onda(i * fogo.du);
      fogo.miolo[i] = -9;
    }
    fogo.maxFora = fogo.maxDentro = 2.4;
    const g = grade(fogo, 0.25);
    for (let u = 1; u < linha.volta; u += 3.7) {
      const [x, y] = linha.ponto(u);
      // a célula mais perto fica a até 0,18 da linha, e isso desconta
      expect(Math.abs(naGrade(g, x, y) - onda(u))).toBeLessThan(0.25);
    }
  });
});

// ---------- as formas ----------
describe("a gota", () => {
  it("é o círculo grande de um lado e a ponta do outro", () => {
    // de (0, 0) com raio 2 até (0, -10) com raio quase zero
    expect(capsula(0, 0, 0, 0, 0, -10, 2, 0.01)).toBeCloseTo(-2, 5);
    expect(capsula(3, 0, 0, 0, 0, -10, 2, 0.01)).toBeCloseTo(1, 5);
    expect(capsula(0, -10, 0, 0, 0, -10, 2, 0.01)).toBeLessThan(0);
    expect(capsula(0, -11, 0, 0, 0, -10, 2, 0.01)).toBeGreaterThan(0.9);
    // no meio, mais fina que na base
    expect(capsula(1.5, -5, 0, 0, 0, -10, 2, 0.01)).toBeGreaterThan(0);
  });
});

// ---------- o fogo sobe ----------
// É o que as duas referências mostram, medido na gravação: nos lados tudo
// escorre para cima, a meia foto por segundo; no alto e embaixo, fica no
// lugar e cresce.
describe("o fogo sobe pela faixa", () => {
  const passo = (fogo, bojo) => {
    fogo.bojos.push({ idade: 0, dura: 10, amp: 0, largura: 3, lado: 0, calor: 0, ...bojo });
    const b = fogo.bojos[fogo.bojos.length - 1];
    const antes = fogo.linha.ponto(b.u);
    fogo.avancar(0, () => 0.99);
    fogo.avancar(0.1, () => 0.99);
    return [antes, fogo.linha.ponto(b.u)];
  };

  it("pelo lado esquerdo e pelo direito, para cima", () => {
    const { linha } = campoDeFogo(CHAMA.campo);
    for (const lado of [1, 3]) {
      const fogo = campoDeFogo(CHAMA.campo);
      const [antes, depois] = passo(fogo, { u: lado * linha.trecho + linha.reta / 2 });
      expect(depois[1]).toBeLessThan(antes[1] - 3);
      expect(depois[0]).toBeCloseTo(antes[0], 5);
    }
  });

  it("no alto e embaixo, parado", () => {
    const { linha } = campoDeFogo(CHAMA.campo);
    for (const lado of [0, 2]) {
      const fogo = campoDeFogo(CHAMA.campo);
      const [antes, depois] = passo(fogo, { u: lado * linha.trecho + linha.reta / 2 });
      expect(depois[0]).toBeCloseTo(antes[0], 5);
      expect(depois[1]).toBeCloseTo(antes[1], 5);
    }
  });

  // A língua de baixo sobe, estrangula e solta a brasa — a lua que sobe.
  it("a língua que se solta vira uma brasa que sobe", () => {
    const fogo = campoDeFogo(CHAMA.campo);
    const { linha } = fogo;
    fogo.linguas.push({
      u: 2 * linha.trecho + linha.reta / 2,
      lado: -1,
      dx: 0,
      dy: -1,
      comprimento: 9,
      curva: 0.5,
      fase: 0,
      solta: true,
      soltou: false,
      bulbo: true,
      idade: 0,
      dura: 0.6,
    });
    const rnd = sorteio(3);
    // sem nada nascendo sozinho, para contar só a que se solta
    const quieto = () => 0.999999;
    for (let t = 0; t < 0.4; t += 0.033) fogo.avancar(t, quieto);
    expect(fogo.brasas.length).toBe(1);
    const [brasa] = fogo.brasas;
    const y = brasa.y;
    expect(brasa.vy).toBeLessThan(0);
    // ela nasce acima da linha de baixo, dentro do quadro
    expect(y).toBeLessThan(100);
    fogo.avancar(0.5, rnd);
    expect(brasa.y).toBeLessThan(y);
  });
});

// ---------- o desenho ----------
describe("a grade do fogo", () => {
  it.each([
    ["Chama", CHAMA],
    ["Sombra", SOMBRA],
  ])("%s: há fogo em volta da foto, e nada no meio dela", (_, receita) => {
    const { fogo } = aceso(receita);
    const g = grade(fogo, 0.5);
    // o meio da foto e o canto de fora do canvas: vazios
    expect(naGrade(g, 50, 50)).toBeLessThan(0);
    expect(naGrade(g, -24, -24)).toBeLessThan(0);
    // os quatro lados, em cima da linha: fogo (as mordidas comem a
    // beirada, não o meio da faixa)
    const f = receita.campo.folga;
    for (const [x, y] of [
      [50, -f],
      [100 + f, 50],
      [50, 100 + f],
      [-f, 50],
    ]) {
      expect(naGrade(g, x, y)).toBeGreaterThan(0);
    }
  });

  // O fogo parado é o que o feed mostra: tem de ser o MESMO em todo avatar
  // e a cada visita.
  it("com o mesmo sorteio, o mesmo desenho", () => {
    const um = contornos(grade(aceso(CHAMA).fogo, 1), 0);
    const outro = contornos(grade(aceso(CHAMA).fogo, 1), 0);
    expect(um).toBe(outro);
    expect(um.length).toBeGreaterThan(500);
  });

  it("o miolo existe, mas é lente: bem menos área que o fogo", () => {
    const { fogo } = aceso(CHAMA, 2);
    const { v } = grade(fogo, 0.5);
    const miolo = CHAMA.niveis[CHAMA.niveis.length - 1].limite;
    const naFaixa = v.filter((x) => x > 0).length;
    const noMiolo = v.filter((x) => x > miolo).length;
    expect(noMiolo).toBeGreaterThan(0);
    expect(noMiolo / naFaixa).toBeLessThan(0.35);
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
    return pintarNiveis(img, { v, n, passo: 50 }, 8 / 150, niveis, 0.2).data.slice(
      12 * 4,
      12 * 4 + 4
    );
  };

  it("fora do fogo, nada", () => {
    expect([...pintar(-5)]).toEqual([0, 0, 0, 0]);
  });

  it("perto da borda, a beirada; mais para dentro, o corpo; no fundo, o miolo", () => {
    expect([...pintar(0.3)]).toEqual([200, 0, 0, 255]);
    expect([...pintar(2)]).toEqual([0, 200, 0, 255]);
    expect([...pintar(9)]).toEqual([0, 0, 200, 255]);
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
    for (const { cor } of receita.niveis)
      expect(cor).toMatch(/^oklch\(from var\(--(gold|purple)\)/);
    // a cor da pessoa entra no brilho
    expect(receita.brilho.cor).toMatch(/var\(--acento/);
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
