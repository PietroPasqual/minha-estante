import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A classe real mora no serviço, que está mockado aqui. `vi.hoisted`
// deixa a loja e o teste checarem o MESMO `instanceof`.
const NotaNaoSalva = vi.hoisted(
  () =>
    class NotaNaoSalva extends Error {
      constructor(obra, causa) {
        super("A obra foi salva, mas a anotação não.");
        this.name = "NotaNaoSalva";
        this.obra = obra;
        this.causa = causa;
      }
    }
);

const atualizarObra = vi.hoisted(() => vi.fn(async () => ({})));
const criarObra = vi.hoisted(() => vi.fn(async (o) => o));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: (...a) => criarObra(...a),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
  NotaNaoSalva,
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
vi.mock("../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
vi.mock("../services/capaService", () => ({ apagarCapa: vi.fn() }));

import { useStore } from "./useStore";

// ---------- a obra foi, a anotação não ----------
// São duas tabelas e duas requisições, e não uma transação: a obra pode
// gravar e a anotação não. O serviço passou a avisar (`NotaNaoSalva`), e
// a loja precisa tratar esse aviso sem mentir nem sumir com a obra.

const obraNaTela = { id: "o1", name: "Frieren", chapter: 5, status: "lendo", tags: [] };
const aviso = () => {
  const t = useStore.getState().toast;
  return String(t?.msg || t || "");
};

beforeEach(() => {
  localStorage.clear();
  atualizarObra.mockReset();
  atualizarObra.mockResolvedValue({});
  criarObra.mockReset();
  criarObra.mockImplementation(async (o) => o);
  useStore.setState({ user: { id: "u1" }, obras: [obraNaTela], toast: null, formAberto: null });
});

afterEach(() => vi.restoreAllMocks());

describe("editar uma obra cuja anotação não gravou", () => {
  beforeEach(() => {
    atualizarObra.mockRejectedValue(new NotaNaoSalva({ ...obraNaTela }, new Error("denied")));
    useStore.setState({ formAberto: { id: "o1" } });
  });

  const salvar = () =>
    useStore.getState().salvarObra({ name: "Frieren", chapter: 6, notes: "reler o 3" });

  // Era o contrário: `salvarOpcional` mostrava o aviso e o "Obra
  // atualizada." do `salvarObra` entrava por cima meio segundo depois.
  // A pessoa lia "atualizada" e ia embora sem a anotação.
  it("o aviso não é apagado por um 'Obra atualizada.'", async () => {
    await salvar();
    expect(aviso(), "o sucesso apagou o aviso da anotação").toMatch(/anotação não/i);
  });

  it("o que É coluna de obras continua na tela", async () => {
    await salvar();
    expect(useStore.getState().obras[0].chapter).toBe(6);
  });

  // A anotação não está no banco. Deixá-la na tela é mostrar como
  // guardado um texto que some no próximo carregamento.
  it("a anotação não fica na tela como se tivesse gravado", async () => {
    await salvar();
    expect(useStore.getState().obras[0].notes).toBeNull();
  });

  it("a obra NÃO é revertida: ela está no banco", async () => {
    await salvar();
    expect(useStore.getState().obras).toHaveLength(1);
    expect(useStore.getState().obras[0].name).toBe("Frieren");
  });

  it("o formulário fecha, como em qualquer salvamento", async () => {
    await salvar();
    expect(useStore.getState().formAberto).toBeNull();
  });
});

describe("criar uma obra cuja anotação não gravou", () => {
  beforeEach(() => {
    useStore.setState({ obras: [], formAberto: {} });
    criarObra.mockRejectedValue(
      new NotaNaoSalva({ id: "nova", user_id: "u1", name: "Dandadan" }, new Error("denied"))
    );
  });

  // `trocarObra` devolve a lista intacta quando não acha o id — e numa
  // criação o id nunca está lá. A obra gravava no banco e não aparecia.
  it("a obra criada aparece na estante", async () => {
    await useStore.getState().salvarObra({ name: "Dandadan", notes: "começar hoje" });
    const obras = useStore.getState().obras;
    expect(obras, "a obra gravou no banco e não apareceu na tela").toHaveLength(1);
    expect(obras[0].id).toBe("nova");
  });

  it("e aparece sem a anotação, que não gravou", async () => {
    await useStore.getState().salvarObra({ name: "Dandadan", notes: "começar hoje" });
    expect(useStore.getState().obras[0].notes).toBeNull();
  });

  it("o aviso diz o que aconteceu", async () => {
    await useStore.getState().salvarObra({ name: "Dandadan", notes: "começar hoje" });
    expect(aviso()).toMatch(/anotação não/i);
  });

  // Enfileirar aqui gravaria de novo o que já está gravado.
  it("não enfileira a obra de novo", async () => {
    await useStore.getState().salvarObra({ name: "Dandadan", notes: "x" });
    expect(useStore.getState().pendentes || 0).toBe(0);
  });
});

describe("marcar capítulo com anotação que não gravou", () => {
  // `salvarOpcional` é o caminho das mudanças pequenas (status, capítulo,
  // releitura). Aqui a obra gravou: reverter poria o status de volta na
  // frente de quem acabou de mudá-lo.
  it("não reverte a obra na tela", async () => {
    atualizarObra.mockRejectedValue(new NotaNaoSalva({ ...obraNaTela }, new Error("denied")));
    useStore.setState({ obras: [{ ...obraNaTela, status: "finalizado" }] });
    await useStore.getState().salvarOpcional("o1", { status: "finalizado" }, "status");
    expect(useStore.getState().obras[0].status).toBe("finalizado");
    expect(aviso()).toMatch(/anotação não/i);
  });
});
