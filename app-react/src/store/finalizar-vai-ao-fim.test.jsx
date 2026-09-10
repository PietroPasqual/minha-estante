import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const atualizarObra = vi.hoisted(() => vi.fn(async () => ({})));

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/feedService", () => ({
  publicarAtividades: vi.fn(async () => {}),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "./useStore";
import { lerMeta } from "../lib/meta";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  tipo: "manga",
  status: "lendo",
  chapter: 1,
  last_chapter: 357,
  pub_status: "lancamento",
  tags: [],
  ...p,
});

const montar = (obras, extra = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras,
    selecionadas: obras.map((o) => o.id),
    toast: null,
    perfil: null,
    pendentes: 0,
    meta: lerMeta(),
    ...extra,
  });

const acharObra = (id) => useStore.getState().obras.find((o) => o.id === id);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

// ---------- "terminei" e "capítulo 1" não podem ser verdade juntos ----------
// Relato do dono: quem marcava a obra como finalizada ficava "no capítulo
// 1 ou minuto 1". O `mudarStatus` gravava só `{ status }`, então a obra
// ia para Finalizados carregando o número onde a pessoa parou de clicar.
//
// E várias telas leem o NÚMERO, não o status — a soma da estante, o
// quadro "Lidos", o ranking, a prévia do link. Uma obra terminada valendo
// 1 capítulo puxava todas elas para baixo.
describe("marcar Finalizado leva o progresso até o fim", () => {
  it("pelo seletor do card", async () => {
    montar([obra("1")]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));

    expect(acharObra("1").chapter).toBe(357);
    expect(acharObra("1").status).toBe("finalizado");
  });

  it("e o número gravado é o mesmo que foi para a tela", async () => {
    montar([obra("1")]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));

    expect(atualizarObra).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ status: "finalizado", chapter: 357 })
    );
  });

  // Em filme o total é a DURAÇÃO, e era o "minuto 1" do relato.
  it("em filme, vai até a duração", async () => {
    montar([obra("1", { tipo: "filme", chapter: 1, last_chapter: 128 })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(acharObra("1").chapter).toBe(128);
  });

  // Sem isso o comportamento passaria a depender de POR ONDE a pessoa
  // marcou, que é a pior forma de inconsistência: a mesma ação, dois
  // resultados.
  it("e pela barra de seleção, em lote", async () => {
    montar([obra("1"), obra("2", { chapter: 4, last_chapter: 20 })]);
    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));

    expect(acharObra("1").chapter).toBe(357);
    expect(acharObra("2").chapter).toBe(20);
  });

  it("sem total conhecido, o número fica onde estava", async () => {
    montar([obra("1", { chapter: 12, last_chapter: null })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));

    expect(acharObra("1").chapter).toBe(12);
    expect(acharObra("1").status).toBe("finalizado");
  });

  it("e quem está acima do total não é rebaixado", async () => {
    montar([obra("1", { chapter: 210, last_chapter: 206 })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(acharObra("1").chapter).toBe(210);
  });

  // ---------- a armadilha, e é a asserção que mais importa ----------
  // Um `+` normal chama `mexerNaMeta` e `registrarNoHistorico`. Se o
  // salto de 1 para 357 passasse por ali, catalogar uma obra terminada em
  // 2019 jogaria 356 capítulos na meta DESTA semana.
  //
  // E não dá para distinguir "acabei de ler os últimos 356" de "estou
  // registrando coisa antiga". Na dúvida, o erro que infla o placar de
  // alguém é o pior dos dois — o mesmo argumento que recusou a
  // normalização por peso no item 20 do PENDENTE.md.
  it("NÃO conta na meta da semana", async () => {
    montar([obra("1")]);
    const antes = useStore.getState().meta.lidos;

    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));

    expect(acharObra("1").chapter).toBe(357);
    expect(useStore.getState().meta.lidos).toBe(antes);
    expect(lerMeta().lidos).toBe(antes);
  });

  it("nem em lote", async () => {
    montar([obra("1"), obra("2", { chapter: 4, last_chapter: 20 })]);
    const antes = useStore.getState().meta.lidos;

    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));

    expect(useStore.getState().meta.lidos).toBe(antes);
  });

  // O `eventosDe` não olha `chapter`, então o salto não vira post. Se
  // alguém ligar o capítulo no feed um dia, este teste avisa: terminar
  // uma obra publicaria "leu 356 capítulos" de uma vez.
  it("e o salto não vira evento no feed", async () => {
    const { publicarAtividades } = await import("../services/feedService");
    montar([obra("1")], { perfil: { feed_tipos: ["iniciou", "finalizado"] } });

    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));

    for (const [chamada] of publicarAtividades.mock.calls)
      for (const ev of chamada || []) expect(ev.tipo).not.toMatch(/capitul|leu/i);
  });
});

// ---------- o salto TRANCA a obra, e por isso ganhou Desfazer ----------
// `statusTravado` é `finalizado && chapter >= last_chapter`. Levar o
// capítulo ao total faz a obra cair nessa conta — e o cabeçalho do
// `statusTravado` diz, em letras, que marcar À MÃO não deveria trancar:
// "uma trava que obriga a mentir sobre o que se leu não é uma trava
// boa".
//
// Sem saída, um clique errado no <select> seria definitivo, e o jeito de
// voltar seria o Reler, que grava uma releitura FALSA. O formulário não
// resolve: ele lê o capítulo GRAVADO de propósito, justamente para
// baixar o número à mão não virar uma terceira saída da trava.
describe("o Desfazer do salto", () => {
  const desfazer = () => useStore.getState().toast && useStore.getState().toast.desfazer;

  it("aparece quando o salto acontece", async () => {
    montar([obra("1")]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(desfazer()).toBeTypeOf("function");
  });

  it("devolve o capítulo E o status ao que eram", async () => {
    montar([obra("1", { chapter: 12 })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(acharObra("1").chapter).toBe(357);

    await act(async () => desfazer()());
    expect(acharObra("1").chapter).toBe(12);
    expect(acharObra("1").status).toBe("lendo");
  });

  // A prova de que a saída existe DE VERDADE: depois de desfazer, a obra
  // não pode estar trancada. Se estiver, o Desfazer é decorativo.
  it("e depois de desfazer a obra volta a aceitar mudança de status", async () => {
    montar([obra("1", { chapter: 12 })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    await act(async () => desfazer()());

    await act(async () => useStore.getState().mudarStatus("1", "em_pausa"));
    expect(acharObra("1").status).toBe("em_pausa");
  });

  // Sem salto, nada muda: o convite de legenda continua sendo o
  // comportamento de sempre.
  it("não aparece quando não houve salto", async () => {
    montar([obra("1", { last_chapter: null })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(desfazer()).toBeFalsy();
  });

  it("e o lote também desfaz, nas obras que saltaram", async () => {
    montar([obra("1"), obra("2", { chapter: 4, last_chapter: 20 })]);
    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));
    expect(acharObra("1").chapter).toBe(357);

    await act(async () => desfazer()());
    expect(acharObra("1").chapter).toBe(1);
    expect(acharObra("1").status).toBe("lendo");
    expect(acharObra("2").chapter).toBe(4);
  });

  // O post não pode sair antes da janela fechar: uma vez no ar ele não
  // some, e o Desfazer passaria a mentir para os amigos.
  it("o post do feed espera a janela do Desfazer", async () => {
    const { publicarAtividades } = await import("../services/feedService");
    montar([obra("1")], { perfil: { feed_tipos: ["iniciou", "finalizado"] } });

    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(publicarAtividades).not.toHaveBeenCalled();
  });
});
