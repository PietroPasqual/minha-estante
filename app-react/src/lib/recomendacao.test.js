import { describe, it, expect } from "vitest";
import { textoDaRecomendacao, lerRecomendacao } from "./recomendacao";

describe("a recomendação no chat", () => {
  it("vai e volta: nome, tipo, nota, link e recado", () => {
    const texto = textoDaRecomendacao(
      { name: "Frieren", tipo: "anime", rating: 10, link: "https://x.test/f" },
      "  Assiste esse fim de semana!  "
    );
    expect(texto).toBe(
      "📚 Recomendo: Frieren · Anime (dei 10/10)\nhttps://x.test/f\n💬 Assiste esse fim de semana!"
    );
    expect(lerRecomendacao(texto)).toEqual({
      name: "Frieren",
      tipo: "anime",
      nota: 10,
      link: "https://x.test/f",
      recado: "Assiste esse fim de semana!",
    });
  });

  it("lê também o formato antigo, sem tipo", () => {
    expect(lerRecomendacao("📚 Recomendo: Berserk (dei 9/10)")).toMatchObject({
      name: "Berserk",
      tipo: null,
      nota: 9,
      recado: null,
    });
  });

  it("um nome com “·” no meio não vira tipo", () => {
    expect(lerRecomendacao("📚 Recomendo: A · B").name).toBe("A · B");
  });

  it("mensagem comum não é recomendação", () => {
    expect(lerRecomendacao("oi, tudo bem?")).toBeNull();
  });
});
