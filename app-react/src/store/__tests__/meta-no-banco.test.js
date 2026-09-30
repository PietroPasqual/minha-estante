import { describe, it, expect, beforeEach, vi } from "vitest";

const buscarMeta = vi.fn();
const salvarMeta = vi.fn(async (_id, m) => m);

vi.mock("../../services/metaService", () => ({
  buscarMeta: (...a) => buscarMeta(...a),
  salvarMeta: (...a) => salvarMeta(...a),
}));
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../useStore";
import { semanaAtual, gravarMeta } from "../../lib/meta";

const SEMANA = semanaAtual();
const ONTEM = "2020-01-06";

it("a meta recebida da conta anterior não é aplicada nem enviada pela conta nova", async () => {
  let resolver;
  buscarMeta.mockImplementation(
    () =>
      new Promise((r) => {
        resolver = r;
      })
  );
  const busca = useStore.getState().sincronizarMeta();
  useStore.getState().setUser({ id: "u2" });
  const atual = gravarMeta({ alvo: 12, semana: SEMANA, lidos: 3 });
  useStore.setState({ meta: atual });
  resolver({ alvo: 99, semana: ONTEM, lidos: 1 });
  await busca;
  expect(useStore.getState().meta).toEqual(atual);
  expect(salvarMeta).not.toHaveBeenCalled();
});

beforeEach(() => {
  localStorage.clear();
  buscarMeta.mockReset();
  salvarMeta.mockClear();
  useStore.setState({ user: { id: "u1" } });
});

// ---------- a meta some de três jeitos, e todos eram o mesmo ----------
// Ela morava só no aparelho: trocar de celular perdia por definição, um
// navegador sem depósito perdia ao recarregar, e o logout apagava as
// chaves `meta:` junto com o resto da conta.
//
// Agora a tabela é a dona e o aparelho é o cache. Estes testes guardam a
// COSTURA entre os dois, que é onde mora o risco: uma junção errada
// perde capítulo lido, e capítulo lido não volta.
describe("a meta encontra o banco ao entrar", () => {
  it("sem linha no banco, o que está no aparelho sobe", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 5 });
    buscarMeta.mockResolvedValueOnce(null);
    await useStore.getState().sincronizarMeta();
    expect(useStore.getState().meta.lidos).toBe(5);
    expect(salvarMeta).toHaveBeenCalledWith("u1", expect.objectContaining({ lidos: 5 }));
  });

  // ---------- o maior ganha, e o motivo não é estético ----------
  // O `lidos` só cresce. Quem tem o maior é quem viu mais capítulos —
  // este aparelho lendo offline, ou o outro em que a pessoa leu ontem.
  // Somar contaria duas vezes o que os dois já tinham; pegar o do banco
  // jogaria fora o que foi registrado aqui sem rede.
  it("na mesma semana, fica o maior número de capítulos", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 3 });
    buscarMeta.mockResolvedValueOnce({ alvo: 30, semana: SEMANA, lidos: 9 });
    await useStore.getState().sincronizarMeta();
    expect(useStore.getState().meta.lidos).toBe(9);
  });

  it("e o que está aqui não é jogado fora quando é ele o maior", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 12 });
    buscarMeta.mockResolvedValueOnce({ alvo: 30, semana: SEMANA, lidos: 4 });
    await useStore.getState().sincronizarMeta();
    expect(useStore.getState().meta.lidos).toBe(12);
    expect(salvarMeta, "o banco ficou com o número menor").toHaveBeenCalledWith(
      "u1",
      expect.objectContaining({ lidos: 12 })
    );
  });

  // Linha de outra semana é lixo do passado: o `lerMeta` local já zerou
  // sozinho, e trazer o número de lá encheria a barra da semana nova com
  // a leitura da anterior.
  it("linha de outra semana não contamina a semana de agora", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 2 });
    buscarMeta.mockResolvedValueOnce({ alvo: 30, semana: ONTEM, lidos: 99 });
    await useStore.getState().sincronizarMeta();
    expect(useStore.getState().meta.lidos).toBe(2);
    expect(useStore.getState().meta.semana).toBe(SEMANA);
  });

  // O alvo é configuração, não contador: vale o último que a pessoa
  // escolheu, em qualquer aparelho.
  it("o alvo vem do banco, mesmo sendo menor", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 0 });
    buscarMeta.mockResolvedValueOnce({ alvo: 7, semana: SEMANA, lidos: 0 });
    await useStore.getState().sincronizarMeta();
    expect(useStore.getState().meta.alvo).toBe(7);
  });

  // Abrir o app não pode virar uma escrita à toa: sem esta guarda, toda
  // abertura gravaria uma linha igual à que já está lá.
  it("se os dois já concordam, não grava nada", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 8 });
    buscarMeta.mockResolvedValueOnce({ alvo: 30, semana: SEMANA, lidos: 8 });
    await useStore.getState().sincronizarMeta();
    expect(salvarMeta).not.toHaveBeenCalled();
  });

  // ---------- offline é caso de uso, não erro ----------
  // Sem rede (ou com a tabela ainda não criada) o app tem de seguir
  // exatamente como seguia antes: com o aparelho.
  it("banco fora do ar não apaga nem trava nada", async () => {
    gravarMeta({ alvo: 30, semana: SEMANA, lidos: 6 });
    buscarMeta.mockRejectedValueOnce(new Error("sem rede"));
    await useStore.getState().sincronizarMeta();
    expect(useStore.getState().meta.lidos).toBe(6);
  });

  it("deslogado, não tenta nada", async () => {
    useStore.setState({ user: null });
    await useStore.getState().sincronizarMeta();
    expect(buscarMeta).not.toHaveBeenCalled();
  });
});

describe("cada capítulo marcado vai para o banco", () => {
  // `expect(...).not.toThrow()` NÃO servia aqui: a falha vem numa promessa
  // rejeitada, e um `.catch` removido passava verde. Por isso o
  // `empurrarMeta` devolve a promessa — é o que torna a engolida visível.
  it("o `empurrarMeta` não deixa a falha da rede subir", async () => {
    salvarMeta.mockRejectedValueOnce(new Error("sem rede"));
    await expect(
      useStore.getState().empurrarMeta({ alvo: 30, semana: SEMANA, lidos: 1 })
    ).resolves.toBeUndefined();
  });

  it("deslogado, não grava", () => {
    useStore.setState({ user: null });
    useStore.getState().empurrarMeta({ alvo: 30, semana: SEMANA, lidos: 1 });
    expect(salvarMeta).not.toHaveBeenCalled();
  });
});
