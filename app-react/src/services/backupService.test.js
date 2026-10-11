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

  it("para antes de gravar se a sessão mudou durante a leitura do arquivo", async () => {
    let ativa = true;
    const file = arquivo([{ name: "A" }]);
    file.text = async () => {
      ativa = false;
      return JSON.stringify({ versao: 1, obras: [{ name: "A" }] });
    };
    await expect(importarObras(file, [], "u1", undefined, () => ativa)).rejects.toThrow(
      /sessão mudou/i
    );
    expect(criarObra).not.toHaveBeenCalled();
  });

  it("não inicia outro bloco após a troca de sessão", async () => {
    let ativa = true;
    let feitas = 0;
    criarObra.mockImplementation(async (o) => {
      if (++feitas === 10) ativa = false;
      return { ...o, id: "id-" + o.name };
    });
    const file = arquivo(Array.from({ length: 25 }, (_, i) => ({ name: "Obra " + i })));
    await expect(importarObras(file, [], "u1", undefined, () => ativa)).rejects.toThrow(
      /sessão mudou/i
    );
    expect(criarObra).toHaveBeenCalledTimes(10);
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

  // ---------- o motivo tem de sobreviver até o relatório ----------
  // Cada falha virava `null`, e a única informação que restava era
  // "não entrou". Sem o motivo, o relatório não teria o que dizer.
  it.each([
    [{ code: "23505" }, /já existe/i],
    [{ code: "42501" }, /recusou/i],
    [{ code: "23514" }, /fora do que o banco aceita/i],
    [{ code: "22P02" }, /fora do que o banco aceita/i],
    [{ code: "PGRST204" }, /campo que o banco não conhece/i],
    [{ code: "42703" }, /campo que o banco não conhece/i],
    [new Error("Failed to fetch"), /conexão caiu/i],
    [{ code: "XX000" }, /XX000/],
    [new Error("estranho"), /recusada pelo servidor/i],
  ])("o erro %o vira um motivo em português", async (erro, esperado) => {
    criarObra.mockRejectedValue(erro);
    const r = await importarObras(arquivo([{ name: "X" }]), [], "u1");
    expect(r.falhas).toHaveLength(1);
    expect(r.falhas[0].motivo).toMatch(esperado);
  });

  it("o progresso anda sobre o que foi TENTADO", async () => {
    const passos = [];
    const muitas = Array.from({ length: 25 }, (_, i) => ({ name: "Obra " + i }));
    await importarObras(arquivo(muitas), [], "u1", (p) => passos.push(p));
    expect(passos.map((p) => p.feitas)).toEqual([10, 20, 25]);
    expect(passos.at(-1).total).toBe(25);
  });

  it("arquivo grande demais é recusado ANTES de ser lido", async () => {
    let leu = false;
    const gigante = {
      size: 50 * 1024 * 1024,
      text: async () => {
        leu = true;
        return "{}";
      },
    };
    await expect(importarObras(gigante, [], "u1")).rejects.toThrow(/grande demais/i);
    expect(leu, "o arquivo foi lido inteiro antes de ser recusado").toBe(false);
  });

  it("JSON quebrado diz que é o JSON", async () => {
    const ruim = { size: 5, text: async () => "{{{" };
    await expect(importarObras(ruim, [], "u1")).rejects.toThrow(/JSON/i);
  });

  // Deixou de ser exceção: arquivo vazio não é erro de arquivo, é uma
  // importação de zero obras — e o `resumo` tem frase própria para ela.
  // Exceção fica para o que impede de ler.
  it("arquivo sem obras devolve tudo zerado, sem quebrar", async () => {
    const r = await importarObras(arquivo([]), [], "u1");
    expect(r).toEqual({ criadas: [], duplicadas: 0, invalidas: [], falhas: [] });
  });
});
