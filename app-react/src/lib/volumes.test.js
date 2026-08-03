import { describe, it, expect } from "vitest";
import {
  deTexto, paraTexto, normalizar, volumeDe, faixaDe,
  totalDeVolumes, ultimoCapitulo, problemas,
} from "./volumes";

// O caso que motivou a funcionalidade: volumes de tamanhos diferentes.
// Dividir o total pelo número de volumes acertaria na média e erraria em
// todos os limites.
const IRREGULAR = [
  { v: 1, de: 1, ate: 4 },
  { v: 2, de: 5, ate: 10 },
  { v: 3, de: 11, ate: 18 },
];

describe("deTexto: ler o mapa do jeito que se digita", () => {
  it("lê a forma normal", () => {
    expect(deTexto("1:1-4, 2:5-10, 3:11-18")).toEqual(IRREGULAR);
  });

  it("aceita ponto e vírgula e quebra de linha", () => {
    expect(deTexto("1:1-4; 2:5-10\n3:11-18")).toEqual(IRREGULAR);
  });

  it("aguenta espaço sobrando em qualquer lugar", () => {
    expect(deTexto("  1 : 1 - 4 ,   2:5-10  ")).toEqual(IRREGULAR.slice(0, 2));
  });

  // volume de um capítulo só, comum em extras e one-shots
  it("volume sem intervalo vira faixa de um capítulo", () => {
    expect(deTexto("4:19")).toEqual([{ v: 4, de: 19, ate: 19 }]);
  });

  it("aceita capítulo com decimal", () => {
    expect(deTexto("1:1-4.5")).toEqual([{ v: 1, de: 1, ate: 4.5 }]);
  });

  it("descarta o que não dá para entender, sem derrubar o resto", () => {
    expect(deTexto("1:1-4, bagunça, 2:5-10")).toEqual(IRREGULAR.slice(0, 2));
  });

  it("vazio, nulo ou lixo devolvem lista vazia", () => {
    expect(deTexto("")).toEqual([]);
    expect(deTexto(null)).toEqual([]);
    expect(deTexto(undefined)).toEqual([]);
    expect(deTexto("sem nada aproveitável")).toEqual([]);
  });
});

describe("paraTexto: escrever de volta", () => {
  it("ida e volta não perde nada", () => {
    expect(deTexto(paraTexto(IRREGULAR))).toEqual(IRREGULAR);
  });

  it("faixa de um capítulo só sai sem o hífen", () => {
    expect(paraTexto([{ v: 4, de: 19, ate: 19 }])).toBe("4:19");
  });

  it("mapa vazio vira texto vazio", () => {
    expect(paraTexto([])).toBe("");
    expect(paraTexto(null)).toBe("");
  });
});

describe("normalizar", () => {
  it("ordena pelo capítulo inicial, não pela ordem digitada", () => {
    const bagunçado = [IRREGULAR[2], IRREGULAR[0], IRREGULAR[1]];
    expect(normalizar(bagunçado)).toEqual(IRREGULAR);
  });

  it("joga fora faixa invertida e valores não numéricos", () => {
    expect(normalizar([
      { v: 1, de: 10, ate: 5 },        // fim antes do começo
      { v: 2, de: "x", ate: 3 },
      { v: 3, de: 1, ate: 4 },
    ])).toEqual([{ v: 3, de: 1, ate: 4 }]);
  });
});

describe("volumeDe: em que volume está o capítulo", () => {
  it("acha no meio e nas bordas da faixa", () => {
    expect(volumeDe(IRREGULAR, 7)).toBe(2);
    expect(volumeDe(IRREGULAR, 5)).toBe(2);    // primeiro do volume
    expect(volumeDe(IRREGULAR, 10)).toBe(2);   // último do volume
    expect(volumeDe(IRREGULAR, 11)).toBe(3);
  });

  it("capítulo fora do mapa não inventa volume", () => {
    expect(volumeDe(IRREGULAR, 99)).toBeNull();
    expect(volumeDe(IRREGULAR, 0)).toBeNull();
  });

  // manhwa não tem volume: mapa vazio precisa dizer "não sei", não "1"
  it("sem mapa, devolve null", () => {
    expect(volumeDe([], 7)).toBeNull();
    expect(volumeDe(null, 7)).toBeNull();
  });

  it("capítulo inválido devolve null", () => {
    expect(volumeDe(IRREGULAR, null)).toBeNull();
    expect(volumeDe(IRREGULAR, "abc")).toBeNull();
  });

  // buraco proposital: quem mapeou só parte da coleção
  it("capítulo num buraco entre volumes devolve null", () => {
    expect(volumeDe([{ v: 1, de: 1, ate: 4 }, { v: 3, de: 11, ate: 18 }], 7)).toBeNull();
  });
});

describe("faixaDe: o que o volume cobre", () => {
  it("devolve começo e fim", () => {
    expect(faixaDe(IRREGULAR, 2)).toEqual({ v: 2, de: 5, ate: 10 });
  });

  it("volume inexistente devolve null", () => {
    expect(faixaDe(IRREGULAR, 9)).toBeNull();
    expect(faixaDe([], 1)).toBeNull();
  });
});

describe("contagens", () => {
  it("conta volumes e acha o último capítulo coberto", () => {
    expect(totalDeVolumes(IRREGULAR)).toBe(3);
    expect(ultimoCapitulo(IRREGULAR)).toBe(18);
  });

  it("mapa vazio não tem último capítulo", () => {
    expect(totalDeVolumes([])).toBe(0);
    expect(ultimoCapitulo([])).toBeNull();
  });
});

describe("problemas: o que merece aviso na tela", () => {
  it("mapa correto não gera aviso", () => {
    expect(problemas(IRREGULAR)).toEqual([]);
  });

  it("avisa sobreposição", () => {
    const r = problemas([{ v: 1, de: 1, ate: 6 }, { v: 2, de: 5, ate: 10 }]);
    expect(r[0]).toMatch(/sobrep/i);
  });

  it("avisa volume repetido", () => {
    const r = problemas([{ v: 2, de: 1, ate: 4 }, { v: 2, de: 5, ate: 10 }]);
    expect(r[0]).toMatch(/mais de uma vez/i);
  });

  // ter só parte da coleção mapeada é uso legítimo, não erro
  it("buraco entre volumes NÃO é problema", () => {
    expect(problemas([{ v: 1, de: 1, ate: 4 }, { v: 3, de: 11, ate: 18 }])).toEqual([]);
  });
});
