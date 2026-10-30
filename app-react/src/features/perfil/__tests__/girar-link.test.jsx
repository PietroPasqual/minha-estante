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

// O aviso do link antigo lê o `localStorage` na montagem. Sem zerar isso
// entre os testes, a ordem em que eles rodam passaria a decidir o
// resultado — e um teste que depende da ordem falha um dia sozinho.
const { _reiniciar } = await import("../../../lib/armazenamento");

let estado;
vi.mock("../../../store/useStore", () => ({ useStore: (sel) => sel(estado) }));

const { default: EstantePublicaCard } = await import("../EstantePublicaCard");

const montar = (perfil = { share_id: "token-velho", share_enabled: true }) => {
  estado = { user: { id: "u1" }, perfil, setPerfil, mostrarToast };
  return render(<EstantePublicaCard />);
};

const botaoGirar = () => screen.getByRole("button", { name: /gerar novo link|confirmar/i });

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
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
  // ---------- esta asserção era o INVERSO, e a inversão é o item ----------
  // Ela dizia "o botão só aparece com a estante ligada", e descrevia o
  // código com fidelidade. O que ninguém tinha olhado é para QUEM o botão
  // sumia: para quem está com a estante desligada — que é exatamente o
  // grupo que o `share-em-tabela-propria.sql` aponta como o de risco,
  // "quem colheu o token antes entra no DIA em que a pessoa liga o
  // compartilhamento".
  //
  // Essa pessoa tinha um único caminho: ligar, girar, desligar. Publicar
  // a estante com o token velho, ainda que por segundos, para poder
  // trocá-lo. Trocar a asserção é a decisão, e ela está escrita no
  // componente.
  it("o botão aparece mesmo com a estante desligada — é quem mais precisa dele", () => {
    montar({ share_id: "t", share_enabled: false });
    expect(screen.getByRole("button", { name: /gerar novo link/i })).toBeTruthy();
  });

  // A outra metade da mesma decisão: sem `share_id` não há o que girar, e
  // o botão continua fora. Sem esta, "aparece sempre" passaria a valer
  // para o perfil que ainda não tem token nenhum.
  it("mas não sem token, que é quando não há o que girar", () => {
    montar({ share_id: null, share_enabled: false });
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

// ---------- "o que um estranho vê agora?" ----------
// O próprio link, numa aba nova. Só com a estante ligada: desligada, o
// link não abre nada, e o atalho prometeria uma página vazia.
describe("ver como visitante", () => {
  it("abre o link público numa aba nova", () => {
    montar();
    const a = screen.getByRole("link", { name: /Ver como visitante/ });
    expect(a.getAttribute("href")).toMatch(/\?share=token-velho$/);
    expect(a.getAttribute("target")).toBe("_blank");
  });

  it("com a estante desligada, não aparece", () => {
    montar({ share_id: "token-velho", share_enabled: false });
    expect(screen.queryByRole("link", { name: /Ver como visitante/ })).toBeNull();
  });
});
