import { describe, it, expect } from "vitest";
import { outroLado } from "./socialService";

// ---------- Teste da regra de "quem é o outro lado da amizade" ----------
// Era fácil errar isso no app antigo, onde a mesma linha serve para
// convites enviados e recebidos.
describe("outroLado", () => {
  it("devolve quem recebeu, quando eu enviei", () => {
    expect(outroLado({ de: "eu", para: "amigo" }, "eu")).toBe("amigo");
  });
  it("devolve quem enviou, quando eu recebi", () => {
    expect(outroLado({ de: "amigo", para: "eu" }, "eu")).toBe("amigo");
  });
});
