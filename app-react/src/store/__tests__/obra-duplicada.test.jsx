import { describe, it, expect, vi, beforeEach } from "vitest";

let resolverCriacao;
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  removerObra: vi.fn(async () => {}),
  criarObra: vi.fn(
    () =>
      new Promise((res) => {
        resolverCriacao = res;
      })
  ),
}));
vi.mock("../../services/socialService", () => ({
  publicarEvento: vi.fn(async () => ({})),
  listarFeed: vi.fn(async () => []),
}));

import { useStore } from "../useStore";

// ---------- a obra que entra duas vezes ----------
// Foto do dono: adicionou UMA série e a estante ficou com dois cartões
// idênticos, lado a lado, com o mesmo progresso.
//
// A causa é uma corrida entre dois caminhos que inserem a MESMA obra:
//
//   1. `salvarForm` chama `criarObra` e espera a resposta com o id real;
//   2. o Postgres confirma e o Realtime avisa o aparelho — inclusive o
//      que acabou de gravar;
//   3. o aviso chega ANTES de a promessa resolver. O guarda do
//      `useRealtimeObras` procura o id na lista, não acha (a promessa
//      ainda não voltou) e insere;
//   4. a promessa resolve e faz `[nova, ...obras]` — e `obras` já tem a
//      cópia que o Realtime pôs.
//
// As duas cópias têm o MESMO id. Não é um problema de id temporário: é
// falta de idempotência em quem insere.
const obraNova = {
  id: "srv-1",
  name: "Como eu conheci sua mãe",
  tipo: "serie",
  chapter: 200,
  status: "lendo",
  tags: [],
  user_id: "u1",
};

const base = {
  user: { id: "u1" },
  obras: [],
  perfil: { user_id: "u1" },
  amizades: [],
  grupos: [],
};

beforeEach(() => {
  resolverCriacao = null;
  useStore.setState({ ...base, formAberto: { id: null } });
});

describe("adicionar uma obra insere uma obra", () => {
  it("o aviso do Realtime chegando antes da resposta não duplica", async () => {
    const st = useStore.getState();

    // (1) o formulário salva e fica esperando o servidor
    const salvando = st.salvarObra({
      name: obraNova.name,
      tipo: "serie",
      chapter: 200,
      status: "lendo",
      tags: [],
    });

    // (3) o Realtime avisa antes de a promessa resolver: é o que o hook
    // faz ao receber um INSERT cujo id ainda não está na lista
    const atuais = useStore.getState().obras;
    expect(
      atuais.find((o) => o.id === obraNova.id),
      "o teste precisa da corrida"
    ).toBeUndefined();
    useStore.getState().definirObras([obraNova, ...atuais]);

    // (4) agora o servidor responde
    resolverCriacao(obraNova);
    await salvando;

    const ids = useStore.getState().obras.map((o) => o.id);
    expect(
      ids.filter((id) => id === obraNova.id),
      "a obra entrou duas vezes"
    ).toHaveLength(1);
  });

  // O contrário: sem corrida nenhuma, a obra continua entrando.
  it("sem o aviso do Realtime, a obra entra normalmente", async () => {
    const salvando = useStore.getState().salvarObra({
      name: obraNova.name,
      tipo: "serie",
      chapter: 200,
      status: "lendo",
      tags: [],
    });
    resolverCriacao(obraNova);
    await salvando;
    expect(useStore.getState().obras.map((o) => o.id)).toEqual(["srv-1"]);
  });
});
