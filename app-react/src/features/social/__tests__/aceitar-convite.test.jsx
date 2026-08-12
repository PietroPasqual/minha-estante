import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act } from "@testing-library/react";

// ---------- O defeito que este arquivo existe para não deixar voltar ----------
// Aceitar um convite gravava no banco e mandava `carregarSocial(true)`,
// contando com a RELEITURA para a tela mudar. Só que `carregarSocial`
// começa devolvendo o cache — o estado de ANTES do aceite. Com a rede
// caindo entre a gravação e a releitura (celular, o tempo todo), o
// convite VOLTAVA para a tela já aceito no banco: a pessoa clicava de
// novo e só aí recebia erro.
//
// Agora quem muda a lista é `responderAmizade`, no store, logo depois da
// gravação. A releitura virou conferência.

let linhas = [];

vi.mock("../../../services/socialService", async (real) => ({
  ...(await real()),
  listarAmizades: vi.fn(async () => linhas.map((l) => ({ ...l }))),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({ amigo: { nome: "Isa", nick: "isa" } })),
  obrasDeVarios: vi.fn(async () => []),
  totalVisitas: vi.fn(async () => 0),
  quemEuSigo: vi.fn(async () => new Set()),
  listarIdsPublicos: vi.fn(async () => []),
  aceitarAmizade: vi.fn(async (id) => {
    linhas = linhas.map((l) => (l.id === id ? { ...l, status: "aceita" } : l));
  }),
  removerAmizade: vi.fn(async (id) => {
    linhas = linhas.filter((l) => l.id !== id);
  }),
}));
vi.mock("../../chat/Conversa", () => ({ default: () => <div>CONVERSA</div> }));

import { useStore } from "../../../store/useStore";
import * as servico from "../../../services/socialService";
import { gravarCache, lerCache } from "../../../lib/cache";
import Conversas from "../../chat/Conversas";

const PENDENTE = { id: "a1", de: "amigo", para: "eu", status: "pendente" };

beforeEach(() => {
  linhas = [{ ...PENDENTE }];
  localStorage.clear();
  servico.listarAmizades.mockImplementation(async () => linhas.map((l) => ({ ...l })));
  useStore.setState({
    user: { id: "eu" },
    amizades: [{ ...PENDENTE }],
    nomes: { amigo: { nome: "Isa" } },
    grupos: [],
    membrosGrupo: {},
    naoLidas: [],
    atividade: {},
    chatAberto: null,
    toast: null,
  });
});
afterEach(cleanup);

const clicar = async (texto) => {
  await act(async () => {
    fireEvent.click(screen.getByText(texto));
  });
};

const status = () => useStore.getState().amizades.map((a) => a.status);

describe("responder a um convite", () => {
  it("aceitar põe o amigo na lista sem sair da tela", async () => {
    render(<Conversas />);
    await clicar("Aceitar");

    expect(status()).toEqual(["aceita"]);
    // e a coluna da esquerda passa a ter a pessoa
    expect(screen.getByText("Isa")).toBeTruthy();
    expect(screen.queryByText("Aceitar")).toBeNull();
  });

  // O caso que quebrava: a gravação FOI para o banco, e só a releitura
  // falhou. O convite não pode ressuscitar.
  it("rede caiu depois de gravar: o convite não volta", async () => {
    // o cache guarda o estado de antes — era ele que voltava à tela
    gravarCache("social", "eu", {
      amizades: [{ ...PENDENTE }],
      nomes: { amigo: { nome: "Isa" } },
      grupos: [],
      membrosGrupo: {},
    });
    servico.listarAmizades.mockImplementation(async () => {
      throw new Error("sem rede");
    });

    render(<Conversas />);
    await clicar("Aceitar");

    expect(status()).toEqual(["aceita"]);
  });

  // ---------- o defeito adiado ----------
  // Mudar só a memória não bastava. Quem grava o cache é uma releitura
  // BEM-SUCEDIDA — então, com a releitura falhando, a tela ficava certa
  // nesta sessão e o convite ressuscitava na PRÓXIMA abertura do app,
  // quando `carregarSocial` pinta o cache antes de buscar.
  it("rede caiu: o cache também aprende, para o convite não voltar amanhã", async () => {
    gravarCache("social", "eu", {
      amizades: [{ ...PENDENTE }],
      nomes: { amigo: { nome: "Isa" } },
      grupos: [],
      membrosGrupo: {},
    });
    servico.listarAmizades.mockImplementation(async () => {
      throw new Error("sem rede");
    });

    render(<Conversas />);
    await clicar("Aceitar");

    // é isto que a próxima abertura do app vai pintar na tela
    expect(lerCache("social", "eu").amizades[0].status).toBe("aceita");
  });

  it("recusar tira o convite da lista", async () => {
    render(<Conversas />);
    await clicar("Recusar");

    expect(useStore.getState().amizades).toEqual([]);
  });

  // A gravação falhando é diferente da releitura falhando: aí a lista
  // TEM de ficar como estava, senão a tela mente ao contrário.
  it("a gravação falhando não mexe na lista", async () => {
    servico.aceitarAmizade.mockImplementationOnce(async () => {
      throw new Error("sem rede");
    });

    render(<Conversas />);
    await clicar("Aceitar");

    expect(status()).toEqual(["pendente"]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível/i);
  });
});
