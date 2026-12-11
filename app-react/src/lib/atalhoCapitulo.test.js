import { describe, expect, it } from "vitest";
import { candidatasDoAtalho, lerAtalho, lerTituloDaAba, semAtalho } from "./atalhoCapitulo";

// ---------- o título da aba vira obra e capítulo ----------
// Títulos reais de sites de leitura e de streaming, do jeito que a aba
// os mostra. A extensão manda o texto cru; quem entende é esta regra.
describe("lerTituloDaAba", () => {
  it.each([
    ["Vinland Saga Chapter 187 - MangaDex", "Vinland Saga", 187],
    ["Read One Piece Chapter 1100 Online", "One Piece", 1100],
    ["Jujutsu Kaisen Capítulo 236 | Leitor", "Jujutsu Kaisen", 236],
    ["Chainsaw Man - Cap. 53", "Chainsaw Man", 53],
    ["Berserk Ch.375", "Berserk", 375],
    ["Frieren - Episode 12 - Crunchyroll", "Frieren", 12],
    ["Assistir Frieren Episódio 12", "Frieren", 12],
    ["Solo Leveling capítulo 10,5", "Solo Leveling", 10.5],
    ["Kaiju No. 8 Chapter 39", "Kaiju No. 8", 39],
    ["Spy x Family Season 2 Episode 3", "Spy x Family", 3],
    // o capítulo antes do nome
    ["Ch. 187 - Vinland Saga - MangaDex", "Vinland Saga", 187],
    ["Vol. 26 Ch. 187 - Vinland Saga - MangaDex", "Vinland Saga", 187],
    ["Episódio 12 - Frieren - Crunchyroll", "Frieren", 12],
    ["Chapter 5 | One Punch Man", "One Punch Man", 5],
    // o volume entre o nome e o capítulo
    ["Vinland Saga Vol. 3 Ch. 25", "Vinland Saga", 25],
    ["Haikyuu!!, Volume 4, Chapter 30", "Haikyuu!!", 30],
  ])("%s", (aba, titulo, cap) => {
    expect(lerTituloDaAba(aba)).toEqual({ titulo, cap });
  });

  it("sem número, o título vem e o capítulo fica para a pessoa", () => {
    expect(lerTituloDaAba("Vinland Saga - MangaDex")).toEqual({
      titulo: "Vinland Saga",
      cap: null,
    });
  });

  it("só o capítulo, sem nome nenhum, não inventa obra", () => {
    expect(lerTituloDaAba("Chapter 187")).toEqual({ titulo: "", cap: 187 });
    expect(lerAtalho("?atualizar=Chapter%20187")).toBeNull();
  });

  it("vazio não inventa nada", () => {
    expect(lerTituloDaAba("   ")).toEqual({ titulo: "", cap: null });
    expect(lerTituloDaAba(null)).toEqual({ titulo: "", cap: null });
  });

  it("título gigante é cortado antes de qualquer conta", () => {
    expect(lerTituloDaAba("a".repeat(5000)).titulo.length).toBeLessThanOrEqual(200);
  });
});

describe("lerAtalho", () => {
  it("sem ?atualizar não há atalho", () => {
    expect(lerAtalho("?secao=perfil")).toBeNull();
    expect(lerAtalho("")).toBeNull();
  });

  it("lê o título da aba que a extensão mandou", () => {
    expect(lerAtalho("?atualizar=Vinland%20Saga%20Chapter%20187%20-%20MangaDex")).toEqual({
      titulo: "Vinland Saga",
      cap: 187,
    });
  });

  it("o &cap= explícito vence o número do título", () => {
    expect(lerAtalho("?atualizar=Jujutsu+Kaisen&cap=137")).toEqual({
      titulo: "Jujutsu Kaisen",
      cap: 137,
    });
  });

  it("&cap= que não é número é ignorado, e não vira zero", () => {
    expect(lerAtalho("?atualizar=Berserk&cap=abc")).toEqual({ titulo: "Berserk", cap: null });
    expect(lerAtalho("?atualizar=Berserk&cap=-3")).toEqual({ titulo: "Berserk", cap: null });
  });

  it("título vazio não abre nada", () => {
    expect(lerAtalho("?atualizar=")).toBeNull();
  });
});

describe("semAtalho", () => {
  it("tira só o atalho e mantém o resto do endereço", () => {
    expect(semAtalho("?secao=perfil&atualizar=Berserk&cap=3")).toBe("?secao=perfil");
    expect(semAtalho("?atualizar=Berserk")).toBe("");
  });
});

describe("candidatasDoAtalho", () => {
  const obra = (id, name, tags = []) => ({ id, name, tags });
  const estante = [
    obra("1", "Vinland Saga"),
    obra("2", "Vinland Saga (Deluxe)"),
    obra("3", "Jujutsu Kaisen"),
    obra("4", "Kaiju No. 8"),
    obra("5", "Chainsaw Man", ["_arquivada"]),
    obra("6", "One Punch Man"),
  ];

  it("nome igual vem primeiro, sem acento nem pontuação no caminho", () => {
    expect(candidatasDoAtalho(estante, "vinland saga").map((o) => o.id)).toEqual(["1", "2"]);
    expect(candidatasDoAtalho(estante, "Kaiju No 8")[0].id).toBe("4");
  });

  it("uma palavra só em comum não é palpite", () => {
    expect(candidatasDoAtalho(estante, "Kaisen")).toEqual([]);
    expect(candidatasDoAtalho(estante, "Man")).toEqual([]);
  });

  it("arquivada não aparece", () => {
    expect(candidatasDoAtalho(estante, "Chainsaw Man")).toEqual([]);
  });

  it("título que não está na estante não acha ninguém", () => {
    expect(candidatasDoAtalho(estante, "Frieren")).toEqual([]);
  });
});
