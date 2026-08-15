import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

const girarLinkPublico = vi.fn(async () => ({
  share_id: "novo-token",
  share_enabled: true,
}));
const alternarEstantePublica = vi.fn(async () => ({}));
const setPerfil = vi.fn();
const mostrarToast = vi.fn();

vi.mock("../../../services/perfilService", () => ({
  girarLinkPublico: (...a) => girarLinkPublico(...a),
  alternarEstantePublica: (...a) => alternarEstantePublica(...a),
}));
vi.mock("../../../lib/navegador", () => ({ compartilhar: async () => "copiado" }));

let estado;
vi.mock("../../../store/useStore", () => ({ useStore: (sel) => sel(estado) }));

const { default: EstantePublicaCard } = await import("../EstantePublicaCard");

const montar = (perfil = { share_id: "token-velho", share_enabled: true }) => {
  estado = { user: { id: "u1" }, perfil, setPerfil, mostrarToast };
  return render(<EstantePublicaCard />);
};

const botaoGirar = () => screen.getByRole("button", { name: /gerar novo link|confirmar/i });

beforeEach(() => {
  girarLinkPublico.mockClear();
  setPerfil.mockClear();
  mostrarToast.mockClear();
});
afterEach(cleanup);

// ---------- desligar não era revogar ----------
// O interruptor "Ativada/Desativada" só mexia no `share_enabled`: religar
// devolvia o MESMO endereço. Quem tivesse o link de antes voltava a
// entrar. "Revogar" existia só na forma de deixar desligado para sempre —
// e quem não tem o painel do banco não tinha saída nenhuma.
describe("gerar um link novo", () => {
  it("o botão só aparece com a estante ligada", () => {
    montar({ share_id: "t", share_enabled: false });
    expect(screen.queryByRole("button", { name: /gerar novo link/i })).toBeNull();
  });

  // ---------- duas etapas, e não um confirm() ----------
  // A ação é irreversível: o endereço antigo morre na hora. E em alguns
  // navegadores dentro de apps o `confirm()` é bloqueado — o mesmo motivo
  // que tirou o `prompt()` da meta semanal.
  it("o primeiro toque não gira nada, só pergunta", () => {
    montar();
    fireEvent.click(botaoGirar());
    expect(girarLinkPublico).not.toHaveBeenCalled();
    expect(botaoGirar().textContent).toMatch(/confirmar/i);
  });

  it("o aviso diz o que se perde", () => {
    montar();
    fireEvent.click(botaoGirar());
    expect(botaoGirar().textContent).toMatch(/para de funcionar/i);
  });

  it("o segundo toque gira", async () => {
    montar();
    fireEvent.click(botaoGirar());
    fireEvent.click(botaoGirar());
    await waitFor(() => expect(girarLinkPublico).toHaveBeenCalledWith("u1"));
    expect(setPerfil).toHaveBeenCalledWith(expect.objectContaining({ share_id: "novo-token" }));
  });

  it("avisa que o anterior morreu", async () => {
    montar();
    fireEvent.click(botaoGirar());
    fireEvent.click(botaoGirar());
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/parou de funcionar/i))
    );
  });

  it("dá para desistir no meio", () => {
    montar();
    fireEvent.click(botaoGirar());
    fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));
    expect(girarLinkPublico).not.toHaveBeenCalled();
    expect(botaoGirar().textContent).toMatch(/gerar novo link/i);
  });

  it("falhando, não mente que trocou", async () => {
    girarLinkPublico.mockRejectedValueOnce(new Error("sem rede"));
    montar();
    fireEvent.click(botaoGirar());
    fireEvent.click(botaoGirar());
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/não consegui/i))
    );
    expect(setPerfil).not.toHaveBeenCalled();
  });
});
