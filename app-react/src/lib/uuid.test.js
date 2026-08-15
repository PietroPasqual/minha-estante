import { describe, it, expect, vi, afterEach } from "vitest";
import { uuid } from "./uuid";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Roda o caminho de RESERVA, escondendo o `crypto.randomUUID`. É ele que
// precisa de teste: o outro é uma chamada só, e é o que NÃO existe em
// navegador mais antigo.
const semRandomUUID = (fn) => {
  const original = crypto.randomUUID;
  crypto.randomUUID = undefined;
  try {
    return fn();
  } finally {
    crypto.randomUUID = original;
  }
};

afterEach(() => vi.restoreAllMocks());

// ---------- este valor precisa ser IMPREVISÍVEL ----------
// Ele é o token do link da estante pública: quem adivinhar abre a estante
// de alguém sem pedir licença. Por isso os dois caminhos usam a fonte
// criptográfica do navegador, e nenhum usa `Math.random()`.
describe("o uuid do link", () => {
  it("tem o formato de um v4", () => {
    expect(uuid()).toMatch(V4);
  });

  it("o caminho de reserva também tem", () => {
    expect(semRandomUUID(() => uuid())).toMatch(V4);
  });

  // A versão e a variante são o que fazem dele um v4, e ficam em posições
  // fixas: sem os dois carimbos, o valor é aleatório mas não é UUID.
  it("a reserva carimba versão e variante", () => {
    const v = semRandomUUID(() => uuid());
    expect(v[14], "o dígito da versão").toBe("4");
    expect("89ab", "os bits da variante").toContain(v[19]);
  });

  it("não repete", () => {
    const muitos = new Set(Array.from({ length: 500 }, () => semRandomUUID(() => uuid())));
    expect(muitos.size).toBe(500);
  });

  // ---------- a fonte é a criptográfica, e isso não é detalhe ----------
  // `Math.random()` não é imprevisível: dá para reconstruir a sequência a
  // partir de saídas observadas. Num token de acesso isso é o defeito
  // inteiro.
  it("a reserva usa getRandomValues, e não Math.random", () => {
    const espiao = vi.spyOn(crypto, "getRandomValues");
    const aleatorio = vi.spyOn(Math, "random");
    semRandomUUID(() => uuid());
    expect(espiao).toHaveBeenCalled();
    expect(aleatorio).not.toHaveBeenCalled();
  });

  it("usa o `randomUUID` quando ele existe", () => {
    const espiao = vi.spyOn(crypto, "randomUUID");
    uuid();
    expect(espiao).toHaveBeenCalled();
  });
});
