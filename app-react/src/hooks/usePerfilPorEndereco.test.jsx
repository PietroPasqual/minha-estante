import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

vi.mock("../services/socialService", async (original) => ({
  ...(await original()),
  buscarPorNick: vi.fn(),
  registrarVisita: vi.fn(),
}));

import { buscarPorNick } from "../services/socialService";
import { usePerfilPorEndereco } from "./usePerfilPorEndereco";
import { useRota } from "./useRota";
import { useStore } from "../store/useStore";

// ---------- a porta e a rota juntas, como no App.jsx ----------
// O que importa testar é a CONVIVÊNCIA: o perfil abre por cima da rota,
// o endereço fica o de sempre, e o Voltar fecha o perfil em vez de
// voltar para o `/pietro` (que o reabriria).
function Bancada({ ativo = true, meuId = "eu" }) {
  useRota(ativo);
  usePerfilPorEndereco(ativo, meuId);
  return <p>ok</p>;
}

const assentar = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 5));
  });
const esperarPopstate = () =>
  new Promise((pronto) => window.addEventListener("popstate", pronto, { once: true }));
const irPara = (endereco) => history.pushState(null, "", endereco);
const endereco = () => `${location.pathname}${location.search}`;

let toast;
beforeEach(() => {
  irPara("/");
  toast = vi.fn();
  useStore.setState({
    secao: "lib",
    abaSocial: "amigos",
    abaPerfil: "perfil",
    painelConfig: null,
    guiaAberto: false,
    statsAberto: false,
    amigoAberto: null,
    amigoPerfilAberto: null,
    comentandoEm: null,
    mostrarToast: toast,
  });
  buscarPorNick.mockReset();
});
afterEach(cleanup);

describe("estanty.com.br/<nick>", () => {
  it("abre o perfil de outra pessoa, e o endereço volta a ser o do app", async () => {
    buscarPorNick.mockResolvedValue({ user_id: "u2", display_name: "Pietro", username: "pietro" });
    irPara("/pietro");
    render(<Bancada />);
    await assentar();

    expect(buscarPorNick).toHaveBeenCalledWith("pietro");
    expect(useStore.getState().amigoPerfilAberto).toEqual({ id: "u2", nome: "Pietro" });
    expect(endereco()).toBe("/?modal=amigo-perfil");
  });

  // O Voltar do celular é o teste de verdade: voltando para `/pietro`, o
  // perfil reabriria — e o botão nunca sairia do lugar.
  it("o Voltar fecha o perfil e cai na raiz, não no /pietro", async () => {
    buscarPorNick.mockResolvedValue({ user_id: "u2", display_name: "Pietro", username: "pietro" });
    irPara("/pietro");
    render(<Bancada />);
    await assentar();

    const voltou = esperarPopstate();
    history.back();
    await voltou;
    await assentar();
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
    expect(endereco()).toBe("/");
    expect(buscarPorNick).toHaveBeenCalledTimes(1);
  });

  it("o próprio @nick abre o SEU perfil, e não o de visitante", async () => {
    buscarPorNick.mockResolvedValue({ user_id: "eu", display_name: "Eu", username: "pietro" });
    irPara("/@Pietro");
    render(<Bancada />);
    await assentar();

    expect(buscarPorNick).toHaveBeenCalledWith("pietro");
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
    expect(useStore.getState().secao).toBe("perfil");
    expect(endereco()).toBe("/?secao=perfil");
  });

  it("o resto do endereço passa intacto", async () => {
    buscarPorNick.mockResolvedValue({ user_id: "u2", display_name: "Pietro", username: "pietro" });
    irPara("/pietro?utm_source=bio");
    render(<Bancada />);
    await assentar();
    expect(endereco()).toBe("/?utm_source=bio&modal=amigo-perfil");
  });

  // Ninguém com o @, ou bloqueio entre as contas: a função do banco
  // responde igual nos dois casos, e a tela também — o bloqueio não se
  // revela por uma mensagem diferente.
  it("@nick que não existe avisa e fica na estante", async () => {
    buscarPorNick.mockResolvedValue(null);
    irPara("/ninguem_aqui");
    render(<Bancada />);
    await assentar();

    expect(toast).toHaveBeenCalledWith("Ninguém encontrado com o @ninguem_aqui.");
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
    expect(endereco()).toBe("/");
  });

  it("falha de rede não diz que a pessoa não existe", async () => {
    buscarPorNick.mockRejectedValue(new Error("rede"));
    irPara("/pietro");
    render(<Bancada />);
    await assentar();

    expect(toast).toHaveBeenCalledWith(
      "Não consegui abrir o perfil de @pietro agora. Tente de novo em instantes."
    );
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
  });

  // Sem sessão a tela é o perfil aberto a todos (PerfilPublico.jsx) ou a
  // porta de entrada, e o caminho espera na barra pelo login (que é na
  // mesma página e não troca o endereço).
  it("sem sessão não pergunta nada e não mexe no endereço", async () => {
    irPara("/pietro");
    render(<Bancada ativo={false} meuId={null} />);
    await assentar();
    expect(buscarPorNick).not.toHaveBeenCalled();
    expect(endereco()).toBe("/pietro");
  });

  it("e, quando a sessão chega, abre", async () => {
    buscarPorNick.mockResolvedValue({ user_id: "u2", display_name: "Pietro", username: "pietro" });
    irPara("/pietro");
    const { rerender } = render(<Bancada ativo={false} meuId={null} />);
    await assentar();
    rerender(<Bancada ativo meuId="eu" />);
    await assentar();
    expect(useStore.getState().amigoPerfilAberto).toEqual({ id: "u2", nome: "Pietro" });
  });

  it("endereço reservado do site não vira busca", async () => {
    irPara("/ajuda");
    render(<Bancada />);
    await assentar();
    expect(buscarPorNick).not.toHaveBeenCalled();
  });
});
