import { describe, it, expect, vi, beforeEach } from "vitest";

const criarObra = vi.fn();
vi.mock("./estanteService", () => ({
  criarObra: (...a) => criarObra(...a),
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../lib/navegador", () => ({ baixarArquivo: vi.fn(() => true) }));

import { importarObras } from "./backupService";

const arquivo = (obras) => ({ text: async () => JSON.stringify({ obras }) });

describe("importar backup", () => {
  beforeEach(() => {
    criarObra.mockReset();
    criarObra.mockImplementation(async (o) => ({ ...o, id: "id-" + o.name }));
  });

  it("importa as obras do arquivo", async () => {
    const r = await importarObras(arquivo([{ name: "A" }, { name: "B" }]), [], "u1");
    expect(r).toHaveLength(2);
  });

  it("não duplica o que já existe na estante", async () => {
    const r = await importarObras(
      arquivo([{ name: "A" }, { name: "Nova" }]),
      [{ name: "a" }],
      "u1"
    ); // compara sem diferenciar maiúsculas
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe("Nova");
  });

  it("um backup grande não trava: vai em blocos", async () => {
    const muitas = Array.from({ length: 45 }, (_, i) => ({ name: "Obra " + i }));
    const r = await importarObras(arquivo(muitas), [], "u1");
    expect(r).toHaveLength(45);
    expect(criarObra).toHaveBeenCalledTimes(45);
  });

  it("uma obra com erro não derruba a importação inteira", async () => {
    criarObra.mockImplementationOnce(async () => {
      throw new Error("falhou");
    });
    const r = await importarObras(arquivo([{ name: "Ruim" }, { name: "Boa" }]), [], "u1");
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe("Boa");
  });

  it("arquivo sem obras avisa em vez de quebrar", async () => {
    await expect(importarObras(arquivo([]), [], "u1")).rejects.toThrow("sem obras");
  });
});
