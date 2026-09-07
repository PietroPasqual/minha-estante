import { describe, it, expect, beforeEach, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: [], error: null })));
vi.mock("../lib/supabase", () => ({ sb: { rpc: (...a) => rpc(...a), from: vi.fn() } }));

// ---------- "não há nada" e "não deu para perguntar" ----------
// As duas funções da descoberta engoliam TODO erro e devolviam lista
// vazia. Na tela isso virava uma frase só — "ainda sem nada em alta" —
// para duas situações opostas: ninguém mexeu em nada nesta semana
// (verdade, e não há o que fazer) e a consulta não completou (mentira, e
// há: tentar de novo).
//
// A exceção é o caso conhecido: a função ainda não existe porque o SQL
// não foi rodado. Isso É ausência de conteúdo, e continua sendo `[]`.
//
// As bandeiras `temEmAlta`/`temPopulares` são de MÓDULO — uma vez
// desligadas, ficam. Por isso cada teste importa o serviço do zero, com
// `resetModules`: sem isso, o primeiro 404 apagaria as chamadas dos
// testes seguintes e eles passariam por acidente.
const servico = async () => {
  vi.resetModules();
  return import("./feedService");
};

const semFuncao = { code: "PGRST202", message: "Could not find the function" };

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [], error: null });
});

describe("em_alta_agora", () => {
  it("devolve o que o banco mandou", async () => {
    rpc.mockResolvedValue({ data: [{ midia_id: "m1", titulo: "Berserk" }], error: null });
    const { emAltaAgora } = await servico();
    expect(await emAltaAgora()).toHaveLength(1);
  });

  it("semana sem movimento é lista vazia, e não erro", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const { emAltaAgora } = await servico();
    expect(await emAltaAgora()).toEqual([]);
  });

  // SQL ainda não rodado: ausência de conteúdo. E uma tentativa perdida
  // por sessão — insistir a cada abertura da aba seria pedir de novo o
  // que já se sabe que não existe.
  it("função inexistente é ausência: lista vazia, e não pergunta de novo", async () => {
    rpc.mockResolvedValue({ data: null, error: semFuncao });
    const { emAltaAgora } = await servico();

    expect(await emAltaAgora()).toEqual([]);
    expect(await emAltaAgora()).toEqual([]);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  // Qualquer outro erro SOBE. É o que permite a tela dizer "não foi
  // possível carregar" em vez de afirmar algo sobre a comunidade.
  it("erro de consulta vira exceção", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "caiu" } });
    const { emAltaAgora } = await servico();
    await expect(emAltaAgora()).rejects.toBeTruthy();
  });

  // E a bandeira não é desligada por uma falha comum: a próxima abertura
  // da aba (ou o "Tentar novamente") pergunta de novo.
  it("falha comum não desliga a consulta para sempre", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "caiu" } });
    rpc.mockResolvedValueOnce({ data: [{ midia_id: "m1" }], error: null });
    const { emAltaAgora } = await servico();

    await expect(emAltaAgora()).rejects.toBeTruthy();
    expect(await emAltaAgora()).toHaveLength(1);
  });
});

describe("populares_de_sempre", () => {
  it("erro de consulta vira exceção", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "caiu" } });
    const { popularesDeSempre } = await servico();
    await expect(popularesDeSempre()).rejects.toBeTruthy();
  });

  it("função inexistente continua sendo lista vazia", async () => {
    rpc.mockResolvedValue({ data: null, error: semFuncao });
    const { popularesDeSempre } = await servico();
    expect(await popularesDeSempre()).toEqual([]);
  });

  // Bandeiras separadas: são dois arquivos SQL independentes, e quem
  // rodou um e não o outro tem de continuar com a metade que funciona.
  it("a bandeira de uma não desliga a outra", async () => {
    rpc.mockResolvedValue({ data: null, error: semFuncao });
    const { emAltaAgora, popularesDeSempre } = await servico();

    await emAltaAgora();
    rpc.mockResolvedValue({ data: [{ midia_id: "p1" }], error: null });
    expect(await popularesDeSempre()).toHaveLength(1);
  });
});
