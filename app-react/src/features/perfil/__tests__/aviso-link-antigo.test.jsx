import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  girarLinkPublico: async () => ({}),
  alternarEstantePublica: async () => ({}),
}));
vi.mock("../../../lib/navegador", () => ({ compartilhar: async () => "copiado" }));

let estado;
vi.mock("../../../store/useStore", () => ({ useStore: (sel) => sel(estado) }));

const { default: EstantePublicaCard } = await import("../EstantePublicaCard");
const { _reiniciar } = await import("../../../lib/armazenamento");

const montar = (perfil = { share_id: "token-velho", share_enabled: true }, userId = "u1") => {
  estado = { user: { id: userId }, perfil, setPerfil: vi.fn(), mostrarToast: vi.fn() };
  return render(<EstantePublicaCard />);
};

const aviso = () => screen.queryByText(/podia ser visto por outras pessoas/i);

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
});
afterEach(cleanup);

// ---------- o link de quem tem conta antiga nunca foi girado ----------
// `perfis.share_id` era legível por qualquer pessoa logada, para qualquer
// perfil público, e `visibilidade` nasce `publico`. A migração fechou
// isso e MANTEVE o token de todo mundo de propósito, para não quebrar
// link já enviado — a escolha certa.
//
// O que sobrou: token colhido antes da migração continua valendo, e
// girar era opt-in silencioso. Ninguém foi avisado de que podia, nem de
// que havia motivo.
describe("o aviso do link antigo", () => {
  it("aparece para quem ainda não dispensou", () => {
    montar();
    expect(aviso()).toBeTruthy();
  });

  // ---------- não dá para avisar só quem precisa ----------
  // `perfis_share` tem `user_id`, `share_id` e `share_enabled`, e nenhuma
  // data; `perfis` também não. A única data de criação de conta está em
  // `auth.users`, fora do alcance do app. Então o desenho é "todo mundo,
  // uma vez" — inclusive quem está com a estante desligada, que é
  // justamente quem ainda pode girar ANTES de publicar.
  it("aparece também com a estante desligada", () => {
    montar({ share_id: "t", share_enabled: false });
    expect(aviso()).toBeTruthy();
  });

  it("não aparece para perfil sem token: não há o que avisar", () => {
    montar({ share_id: null, share_enabled: false });
    expect(aviso()).toBeNull();
  });

  it("some ao dispensar", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /entendi/i }));
    expect(aviso()).toBeNull();
  });

  // De uma vez quer dizer de uma vez: se voltasse a cada abertura de
  // Configurações, viraria ruído e ensinaria a ignorar o próximo aviso —
  // que pode ser mais grave que este.
  it("não volta na montagem seguinte", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /entendi/i }));
    cleanup();
    montar();
    expect(aviso()).toBeNull();
  });

  // Mesma razão do `descoberta:` do `lib/gostos.js`: duas contas no mesmo
  // aparelho são duas gavetas. Dispensar pela pessoa que nem entrou ainda
  // seria decidir por ela sobre o link DELA.
  it("é por conta, e não por aparelho", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /entendi/i }));
    cleanup();
    montar({ share_id: "outro", share_enabled: true }, "u2");
    expect(aviso()).toBeTruthy();
  });

  // ---------- o aviso avisa, e não age ----------
  // Girar o token de alguém automaticamente quebraria em silêncio um link
  // que a pessoa mandou para os amigos dela, para consertar um risco que
  // ela não escolheu correr. É trocar um problema pelo mais visível dos
  // dois. O aviso não pode ter efeito colateral nenhum.
  it("não gira nada por conta própria", async () => {
    const perfilService = await import("../../../services/perfilService");
    const espiao = vi.spyOn(perfilService, "girarLinkPublico");
    montar();
    fireEvent.click(screen.getByRole("button", { name: /entendi/i }));
    expect(espiao).not.toHaveBeenCalled();
  });

  // ---------- e ele precisa ser verdade ----------
  // O texto diz "gerar um link novo resolve". Se o botão não estiver na
  // tela junto do aviso, a frase é falsa — e era exatamente o que
  // acontecia com a estante desligada, antes deste item.
  it("o botão que ele promete está na mesma tela, ligada ou desligada", () => {
    montar({ share_id: "t", share_enabled: false });
    expect(aviso()).toBeTruthy();
    expect(screen.getByRole("button", { name: /gerar novo link/i })).toBeTruthy();
  });
});
