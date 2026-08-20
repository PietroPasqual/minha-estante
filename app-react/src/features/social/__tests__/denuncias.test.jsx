import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const denunciar = vi.hoisted(() => vi.fn(async () => "d1"));
vi.mock("../../../services/denunciaService", () => ({
  denunciar,
  cancelar: vi.fn(),
  minhasDenuncias: vi.fn(async () => []),
  DenunciaIndisponivel: class extends Error {},
}));
vi.mock("../../../services/socialService", () => ({
  obrasDoAmigo: vi.fn(async () => []),
  curtidasDeObras: vi.fn(async () => ({})),
  alternarCurtida: vi.fn(),
}));

import MenuAcoes from "../../../components/MenuAcoes";
import { MOTIVOS } from "../../../lib/denuncias";
import { useStore } from "../../../store/useStore";
import DenunciarModal from "../DenunciarModal";

const alvo = { tipo: "perfil", alvoId: "u2", titulo: "Bia" };

beforeEach(() => {
  useStore.setState({ denunciaAberta: alvo, toast: null });
  denunciar.mockClear();
  denunciar.mockResolvedValue("d1");
});

afterEach(cleanup);

describe("o menu de ações", () => {
  it("nasce fechado e abre no toque", () => {
    render(
      <MenuAcoes rotulo="Mais ações">
        <button role="menuitem" onClick={() => {}}>
          Denunciar
        </button>
      </MenuAcoes>
    );
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  // O glifo "⋯" é texto do botão: sem o `aria-hidden` o nome acessível
  // vira "⋯", e quem usa leitor de tela ouve um caractere. Mesmo tropeço
  // que a Toolbar já tinha documentado.
  it("o botão se chama pelo rótulo, e não pelo glifo", () => {
    render(
      <MenuAcoes rotulo="Mais ações na mensagem de Bia">
        <button role="menuitem" onClick={() => {}}>
          x
        </button>
      </MenuAcoes>
    );
    expect(screen.getByRole("button", { name: "Mais ações na mensagem de Bia" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "⋯" })).toBeNull();
  });

  it("escolher um item roda a ação E fecha o menu", () => {
    const acao = vi.fn();
    render(
      <MenuAcoes rotulo="Mais ações">
        <button role="menuitem" onClick={acao}>
          Denunciar
        </button>
      </MenuAcoes>
    );
    fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Denunciar" }));
    expect(acao).toHaveBeenCalled();
    expect(screen.queryByRole("menu"), "ficou aberto atrás do modal").toBeNull();
  });

  it("fecha ao tocar fora e no Escape", () => {
    render(
      <MenuAcoes rotulo="Mais ações">
        <button role="menuitem" onClick={() => {}}>
          x
        </button>
      </MenuAcoes>
    );
    const abrir = () => fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    abrir();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
    abrir();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("o modal de denúncia", () => {
  it("mostra os oito motivos e o que está sendo denunciado", () => {
    render(<DenunciarModal />);
    expect(screen.getByRole("heading", { name: /Denunciar perfil/i })).toBeTruthy();
    expect(screen.getByText("Bia")).toBeTruthy();
    for (const m of MOTIVOS) expect(screen.getByRole("radio", { name: m.rotulo })).toBeTruthy();
  });

  // Sem motivo o banco recusaria de qualquer jeito: deixar clicável só
  // troca um controle desligado por uma viagem perdida e uma frase de
  // erro.
  it("só deixa enviar depois de escolher um motivo", () => {
    render(<DenunciarModal />);
    const enviar = screen.getByRole("button", { name: "Denunciar" });
    expect(enviar.disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    expect(enviar.disabled).toBe(false);
  });

  it("envia tipo, alvo, motivo e detalhes — e fecha", async () => {
    render(<DenunciarModal />);
    fireEvent.click(screen.getByRole("radio", { name: "Assédio" }));
    fireEvent.change(screen.getByLabelText(/Detalhes/i), { target: { value: "me xingou" } });
    fireEvent.click(screen.getByRole("button", { name: "Denunciar" }));

    await waitFor(() =>
      expect(denunciar).toHaveBeenCalledWith({
        tipo: "perfil",
        alvoId: "u2",
        motivo: "assedio",
        detalhes: "me xingou",
      })
    );
    await waitFor(() => expect(useStore.getState().denunciaAberta).toBeNull());
  });

  // O erro fica NO MODAL e não num toast que some: metade deles é coisa
  // que a pessoa corrige ali mesmo, e fechar apagaria o que ela escreveu.
  it("mostra a recusa sem fechar nem perder o texto", async () => {
    denunciar.mockRejectedValue(new Error("Você já denunciou isto."));
    render(<DenunciarModal />);
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    fireEvent.change(screen.getByLabelText(/Detalhes/i), { target: { value: "guardado" } });
    fireEvent.click(screen.getByRole("button", { name: "Denunciar" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/já denunciou/i);
    expect(useStore.getState().denunciaAberta, "fechou e engoliu o erro").toEqual(alvo);
    expect(screen.getByLabelText(/Detalhes/i).value).toBe("guardado");
  });

  // A confirmação não conta nada sobre a fila: nem o id, nem quantas
  // denúncias o alvo tem. Isso é estado da moderação, e a tela seria um
  // jeito de consultá-lo.
  it("a confirmação não devolve nada da moderação", async () => {
    render(<DenunciarModal />);
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    fireEvent.click(screen.getByRole("button", { name: "Denunciar" }));
    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    const aviso = String(useStore.getState().toast.msg || useStore.getState().toast);
    expect(aviso).not.toMatch(/d1/);
    expect(aviso).toMatch(/enviada/i);
  });

  it("sem alvo não desenha nada", () => {
    useStore.setState({ denunciaAberta: null });
    const { container } = render(<DenunciarModal />);
    expect(container.textContent).toBe("");
  });
});

// ---------- a fotografia do alvo não decide nada ----------
// O que o modal manda é tipo e id. Dono, título e visibilidade quem lê é
// o banco, do próprio alvo — nada do que vai para a tabela `denuncias`
// vem da tela. Este teste existe para o dia em que alguém quiser
// "economizar uma consulta" mandando o dono junto.
describe("a tela não escolhe o que vai ser gravado", () => {
  it("manda só tipo, alvo, motivo e detalhes", async () => {
    useStore.setState({
      denunciaAberta: { ...alvo, dono: "quem-eu-quiser", titulo: "Bia" },
    });
    render(<DenunciarModal />);
    fireEvent.click(screen.getByRole("radio", { name: "Spam" }));
    fireEvent.click(screen.getByRole("button", { name: "Denunciar" }));
    await waitFor(() => expect(denunciar).toHaveBeenCalled());
    expect(Object.keys(denunciar.mock.calls[0][0]).sort()).toEqual([
      "alvoId",
      "detalhes",
      "motivo",
      "tipo",
    ]);
  });
});
