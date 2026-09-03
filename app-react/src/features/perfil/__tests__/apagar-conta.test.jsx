import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, act } from "@testing-library/react";

const reunirTodosOsDados = vi.hoisted(() => vi.fn());
const conferirSenha = vi.hoisted(() => vi.fn());
const apagarConta = vi.hoisted(() => vi.fn());
const logout = vi.hoisted(() => vi.fn(async () => {}));
const filaLimpar = vi.hoisted(() => vi.fn());

vi.mock("../../../services/backupService", () => ({
  reunirTodosOsDados: (...a) => reunirTodosOsDados(...a),
  exportarTodosOsDados: vi.fn(async () => ({})),
}));
vi.mock("../../../services/perfilService", () => ({
  conferirSenha: (...a) => conferirSenha(...a),
}));
vi.mock("../../../services/contaService", () => ({
  apagarConta: (...a) => apagarConta(...a),
  EXCLUSAO_NAO_PUBLICADA: "exclusao-nao-publicada",
}));
vi.mock("../../../services/authService", () => ({ logout: (...a) => logout(...a) }));
// Só o `filaLimpar` é dublado: o `useStore` importa `filaTamanho` do
// mesmo módulo, e trocar a fila inteira derruba a criação do store.
vi.mock("../../../lib/fila", async (real) => ({
  ...(await real()),
  filaLimpar: (...a) => filaLimpar(...a),
}));

import { useStore } from "../../../store/useStore";
import ApagarContaCard from "../ApagarContaCard";

// ---------- a tela mais cara de errar do app ----------
// O fluxo dos passos 1 a 6 do `supabase/EXCLUSAO-DE-CONTA.md`. Cada
// portão aqui existe porque tirar um deles deixa alguém apagar uma conta
// sem querer — ou apagar a conta de outra pessoa num computador
// emprestado.
const UID = "u1";

const montar = () => {
  useStore.setState({
    user: { id: UID, email: "eu@x.com" },
    perfil: { username: "fulano" },
    mostrarToast: vi.fn(),
  });
  render(<ApagarContaCard />);
};

const clicar = async (nome) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: nome }));
  });

const digitar = async (rotulo, valor) =>
  act(async () => {
    fireEvent.change(screen.getByLabelText(rotulo, { exact: false }), { target: { value: valor } });
  });

beforeEach(() => {
  vi.clearAllMocks();
  reunirTodosOsDados.mockResolvedValue({ obras: [1, 2, 3], mensagens: [1] });
  conferirSenha.mockResolvedValue(true);
  apagarConta.mockResolvedValue({ apagado: ["auth"], faltou: [] });
});
afterEach(cleanup);

// Leva o fluxo até o campo do @nick.
const ateONick = async () => {
  montar();
  await clicar(/quero apagar minha conta/i);
  await waitFor(() => expect(screen.getByText(/3 obras|obras/i)).toBeTruthy());
  await clicar(/^continuar$/i);
  await clicar(/já baixei/i);
  await digitar(/digite sua senha/i, "certa");
  await clicar(/^continuar$/i);
  await waitFor(() => expect(screen.getByLabelText(/para confirmar/i)).toBeTruthy());
};

describe("o relatório vem antes de tudo", () => {
  it("mostra o que será apagado, contado", async () => {
    montar();
    await clicar(/quero apagar minha conta/i);
    await waitFor(() => expect(screen.getByText("3")).toBeTruthy());
    expect(screen.getByText(/obras/)).toBeTruthy();
    expect(reunirTodosOsDados).toHaveBeenCalledWith(UID);
  });

  // Seção 4.3: as mensagens cascateiam e somem dos DOIS lados. Quem
  // ficou perde metade da conversa, e esconder isso seria a pior omissão
  // possível nesta tela.
  it("avisa que as mensagens somem para o outro lado também", async () => {
    montar();
    await clicar(/quero apagar minha conta/i);
    await waitFor(() =>
      expect(screen.getByText(/somem também para quem conversou com você/i)).toBeTruthy()
    );
  });
});

describe("os portões, um a um", () => {
  it("senha errada não passa do passo da senha", async () => {
    conferirSenha.mockResolvedValue(false);
    montar();
    await clicar(/quero apagar minha conta/i);
    await waitFor(() => expect(screen.getByText(/obras/)).toBeTruthy());
    await clicar(/^continuar$/i);
    await clicar(/já baixei/i);
    await digitar(/digite sua senha/i, "errada");
    await clicar(/^continuar$/i);

    await waitFor(() => expect(screen.getByText(/senha incorreta/i)).toBeTruthy());
    expect(screen.queryByLabelText(/para confirmar/i), "passou com a senha errada").toBeNull();
  });

  // O botão que apaga fica DESLIGADO até o nick bater. Um segundo clique
  // é reflexo; escrever o próprio nome é uma frase que a pessoa lê.
  it("o botão de apagar nasce desligado, e só o @nick certo o liga", async () => {
    await ateONick();
    const botao = () => screen.getByRole("button", { name: /apagar para sempre/i });

    expect(botao().disabled, "nasceu ligado").toBe(true);
    await digitar(/para confirmar/i, "fulan");
    expect(botao().disabled, "ligou com o nick errado").toBe(true);
    await digitar(/para confirmar/i, "@fulano");
    expect(botao().disabled, "não ligou com o nick certo").toBe(false);
  });

  it("nada é apagado enquanto o nick não confere", async () => {
    await ateONick();
    await digitar(/para confirmar/i, "outro");
    expect(apagarConta).not.toHaveBeenCalled();
  });
});

describe("apagar de verdade", () => {
  // Passo 6, e ANTES da chamada: se a fila esvaziar depois, ela tenta
  // gravar em nome de um usuário que já não existe.
  it("descarta a fila offline ANTES de chamar, e com a conta nomeada", async () => {
    const ordem = [];
    filaLimpar.mockImplementation(() => ordem.push("fila"));
    apagarConta.mockImplementation(async () => {
      ordem.push("apagar");
      return { apagado: ["auth"], faltou: [] };
    });

    await ateONick();
    await digitar(/para confirmar/i, "fulano");
    await clicar(/apagar para sempre/i);

    await waitFor(() => expect(ordem).toEqual(["fila", "apagar"]));
    expect(filaLimpar).toHaveBeenCalledWith(UID);
  });

  it("no fim, sai da sessão", async () => {
    await ateONick();
    await digitar(/para confirmar/i, "fulano");
    await clicar(/apagar para sempre/i);
    await waitFor(() => expect(logout).toHaveBeenCalled());
  });

  // Seção 5: mostrar o que faltou em vez de dizer "conta apagada". Dizer
  // que apagou quando sobrou coisa é a mentira mais cara desta tela.
  it("se algo faltou, NÃO diz que apagou e não desloga", async () => {
    apagarConta.mockResolvedValue({ apagado: ["storage"], faltou: ["denuncias_anonimizadas"] });
    await ateONick();
    await digitar(/para confirmar/i, "fulano");
    await clicar(/apagar para sempre/i);

    await waitFor(() => expect(screen.getByText(/não foi apagada por inteiro/i)).toBeTruthy());
    expect(screen.getByText(/denuncias_anonimizadas/)).toBeTruthy();
    expect(logout, "deslogou com a conta pela metade").not.toHaveBeenCalled();
  });

  // Hoje é o caso REAL: a Edge Function ainda não foi publicada. A tela
  // tem de dizer isso, e não "algo deu errado".
  it("função não publicada: diz o que é, e nada foi apagado", async () => {
    const e = new Error(
      "A exclusão de conta ainda não foi publicada neste projeto. Nada foi apagado."
    );
    e.code = "exclusao-nao-publicada";
    apagarConta.mockRejectedValue(e);

    await ateONick();
    await digitar(/para confirmar/i, "fulano");
    await clicar(/apagar para sempre/i);

    await waitFor(() => expect(screen.getByText(/ainda não foi publicada/i)).toBeTruthy());
    expect(logout).not.toHaveBeenCalled();
  });
});

describe("dá para desistir", () => {
  it("cancelar fecha e não apaga nada", async () => {
    montar();
    await clicar(/quero apagar minha conta/i);
    await waitFor(() => expect(screen.getByText(/obras/)).toBeTruthy());
    await clicar(/cancelar/i);

    expect(screen.getByRole("button", { name: /quero apagar minha conta/i })).toBeTruthy();
    expect(apagarConta).not.toHaveBeenCalled();
  });
});
