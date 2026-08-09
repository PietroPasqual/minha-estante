import { describe, it, expect } from "vitest";
import { titulosDisponiveis, tituloValido, tituloEmUso, TITULO_PADRAO } from "./titulos";
import { CONQUISTAS } from "./conquistas";

// ---------- o selo do cabeçalho passa a ser escolhido ----------
// Ele era a palavra "Leitor" escrita à mão. O que se pode escolher sai
// das conquistas já desbloqueadas — reaproveitando o NOME delas, que já
// funciona como título (Colecionador, Devorador, Lendário...).

// stats vazio: nada conquistado
const nada = {
  totalObras: 0,
  totalCaps: 0,
  finalizadas: 0,
  favoritos: 0,
  notasDadas: 0,
  temNota10: false,
  maxSemana: 0,
  numTags: 0,
  amigos: 0,
  grupos: 0,
};
const comObras = (n) => ({ ...nada, totalObras: n });

describe("o que se pode vestir", () => {
  it("quem não conquistou nada só tem o padrão", () => {
    expect(titulosDisponiveis(nada)).toEqual([TITULO_PADRAO]);
  });

  it("a primeira obra já libera um título", () => {
    const lista = titulosDisponiveis(comObras(1));
    expect(lista[0]).toBe(TITULO_PADRAO);
    expect(lista).toContain("Primeira página");
  });

  it("conquistas maiores acrescentam sem tirar as anteriores", () => {
    const lista = titulosDisponiveis(comObras(10));
    expect(lista).toContain("Primeira página");
    expect(lista).toContain("Colecionador");
  });

  // Sem stats (o perfil ainda carregando) a tela não pode quebrar nem
  // oferecer o que não existe.
  it("sem estatísticas, devolve só o padrão", () => {
    expect(titulosDisponiveis(null)).toEqual([TITULO_PADRAO]);
    expect(titulosDisponiveis(undefined)).toEqual([TITULO_PADRAO]);
  });

  // Cada nome sai de uma conquista de verdade: nenhum título inventado.
  it("todo título oferecido é o nome de uma conquista", () => {
    const nomes = new Set(CONQUISTAS.map((c) => c.nome));
    const oferecidos = titulosDisponiveis(comObras(1000)).filter((t) => t !== TITULO_PADRAO);
    expect(
      oferecidos.length,
      "nenhuma conquista destravou: o teste passaria vazio"
    ).toBeGreaterThan(1);
    expect(oferecidos.filter((t) => !nomes.has(t))).toEqual([]);
  });
});

// ---------- um título não sobrevive ao que o justificava ----------
// As conquistas saem das obras de AGORA, e algumas podem voltar a
// travar: apagar obras derruba "Colecionador". Sem esta conferência, o
// selo passaria a afirmar algo que não é mais verdade.
describe("o direito de usar é recalculado", () => {
  it("vale enquanto a conquista valer", () => {
    expect(tituloValido("Colecionador", comObras(10))).toBe(true);
  });

  it("deixa de valer quando a conquista destrava para trás", () => {
    expect(tituloValido("Colecionador", comObras(3))).toBe(false);
  });

  it("um título inventado nunca vale", () => {
    expect(tituloValido("Imperador do Mangá", comObras(1000))).toBe(false);
  });

  // O padrão não é um título conquistado: ele é o que sobra.
  it("o padrão não conta como escolhido", () => {
    expect(tituloValido(TITULO_PADRAO, comObras(1000))).toBe(false);
    expect(tituloValido(null, comObras(1000))).toBe(false);
    expect(tituloValido("", comObras(1000))).toBe(false);
  });
});

describe("o que o selo mostra", () => {
  it("mostra o escolhido quando ele vale", () => {
    expect(tituloEmUso("Colecionador", comObras(10))).toBe("Colecionador");
  });

  // Cair para o padrão em vez de sumir: o cabeçalho nunca fica vazio.
  it("cai para o padrão quando não vale mais", () => {
    expect(tituloEmUso("Colecionador", comObras(2))).toBe(TITULO_PADRAO);
    expect(tituloEmUso(null, comObras(10))).toBe(TITULO_PADRAO);
    expect(tituloEmUso("Coisa Nenhuma", comObras(10))).toBe(TITULO_PADRAO);
  });

  it("nunca devolve vazio", () => {
    for (const entrada of [null, undefined, "", "  ", "Inexistente"])
      expect(tituloEmUso(entrada, nada)).toBe(TITULO_PADRAO);
  });
});
