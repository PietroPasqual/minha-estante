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

// `size` porque a importação confere o tamanho ANTES de ler o texto.
const arquivo = (obras) => {
  const texto = JSON.stringify({ versao: 1, obras });
  return { size: texto.length, text: async () => texto };
};

describe("importar backup", () => {
  beforeEach(() => {
    criarObra.mockReset();
    criarObra.mockImplementation(async (o) => ({ ...o, id: "id-" + o.name }));
  });

  it("importa as obras do arquivo", async () => {
    const r = await importarObras(arquivo([{ name: "A" }, { name: "B" }]), [], "u1");
    expect(r.criadas).toHaveLength(2);
  });

  it("não duplica o que já existe na estante", async () => {
    const r = await importarObras(
      arquivo([{ name: "A" }, { name: "Nova" }]),
      [{ name: "a" }],
      "u1"
    ); // compara sem diferenciar maiúsculas
    expect(r.criadas).toHaveLength(1);
    expect(r.criadas[0].name).toBe("Nova");
    expect(r.duplicadas, "a duplicata precisa APARECER, e não só sumir").toBe(1);
  });

  it("um backup grande não trava: vai em blocos", async () => {
    const muitas = Array.from({ length: 45 }, (_, i) => ({ name: "Obra " + i }));
    const r = await importarObras(arquivo(muitas), [], "u1");
    expect(r.criadas).toHaveLength(45);
    expect(criarObra).toHaveBeenCalledTimes(45);
  });

  it("uma obra com erro não derruba a importação inteira", async () => {
    criarObra.mockImplementationOnce(async () => {
      throw new Error("falhou");
    });
    const r = await importarObras(arquivo([{ name: "Ruim" }, { name: "Boa" }]), [], "u1");
    expect(r.criadas).toHaveLength(1);
    expect(r.criadas[0].name).toBe("Boa");
    // O que falhou não pode virar ausência: era isso que fazia a tela
    // dizer "todas já estavam aqui" com a importação inteira quebrada.
    expect(r.falhas).toHaveLength(1);
    expect(r.falhas[0].nome).toBe("Ruim");
  });

  // Deixou de ser exceção: arquivo vazio não é erro de arquivo, é uma
  // importação de zero obras — e o `resumo` tem frase própria para ela.
  // Exceção fica para o que impede de ler.
  it("arquivo sem obras devolve tudo zerado, sem quebrar", async () => {
    const r = await importarObras(arquivo([]), [], "u1");
    expect(r).toEqual({ criadas: [], duplicadas: 0, invalidas: [], falhas: [] });
  });
});
