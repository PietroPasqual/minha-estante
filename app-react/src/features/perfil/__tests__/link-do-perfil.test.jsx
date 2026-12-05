import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/socialService", () => ({
  estatisticasDe: vi.fn(async () => null),
  obrasDoAmigo: vi.fn(async () => []),
  aparenciaDe: vi.fn(async () => null),
  nomesDe: vi.fn(async () => ({})),
  curtidasDe: vi.fn(async () => ({})),
  alternarCurtida: vi.fn(async () => {}),
  registrarVisita: vi.fn(),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));
vi.mock("../../../services/colecaoService", () => ({
  listaPublica: vi.fn(async () => []),
  listasDoPerfil: vi.fn(async () => []),
  listaDoPerfil: vi.fn(async () => []),
}));

import { useStore } from "../../../store/useStore";
import HeroCard from "../HeroCard";
import PerfilAmigo from "../../social/PerfilAmigo";

// ---------- o link curto do perfil: estanty.com.br/<nick> ----------
// O botão só existe quando o link abre o perfil de verdade: sem @nick, ou
// com um @nick reservado (ver lib/perfilPorEndereco.js), ele não aparece —
// um link que leva à estante de quem clicou seria pior que nenhum.

let toast;
let copiado;
beforeEach(() => {
  toast = vi.fn();
  copiado = null;
  // Sem a folha do sistema (é o PC): o compartilhar cai no copiar.
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: vi.fn(async (t) => void (copiado = t)) },
    configurable: true,
  });
});
afterEach(cleanup);

const meuPerfil = (username) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username, bio: "" },
    obras: [],
    leituras: [],
    mostrarToast: toast,
  });

describe("no meu perfil", () => {
  it("“Compartilhar perfil” copia estanty…/<nick>", async () => {
    meuPerfil("pietro");
    render(<HeroCard amigosCount={0} obrasCount={0} />);
    fireEvent.click(screen.getByRole("button", { name: "Compartilhar perfil" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Link do perfil copiado!"));
    expect(copiado).toBe(`${location.origin}/pietro`);
  });

  it.each([
    [null, "sem @nick"],
    ["suporte", "@nick reservado"],
  ])("não aparece %s (%s)", (username) => {
    meuPerfil(username);
    render(<HeroCard amigosCount={0} obrasCount={0} />);
    expect(screen.queryByRole("button", { name: "Compartilhar perfil" })).toBeNull();
  });
});

const perfilDe = (nick) =>
  useStore.setState({
    user: { id: "visitante" },
    perfil: { user_id: "visitante", cor_destaque: null, destaques: null, titulo: null },
    obras: [],
    amigoPerfilAberto: { id: "A", nome: "Ana" },
    amizades: [{ de: "visitante", para: "A", status: "aceita" }],
    seguindo: new Set(),
    bloqueados: new Set(),
    nomes: { A: { nome: "Ana", nick, estanteVisivel: "amigos" } },
    aparencias: {},
    abaPerfil: "perfil",
    mostrarToast: toast,
  });

describe("no perfil de outra pessoa", () => {
  it("o menu ⋯ tem “Compartilhar perfil”, e ele copia o link dela", async () => {
    perfilDe("ana");
    render(<PerfilAmigo />);
    fireEvent.click(screen.getByRole("button", { name: "Mais ações neste perfil" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Compartilhar perfil" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Link do perfil copiado!"));
    expect(copiado).toBe(`${location.origin}/ana`);
  });

  it("sem o @nick à vista, o item não existe", () => {
    perfilDe(undefined);
    render(<PerfilAmigo />);
    fireEvent.click(screen.getByRole("button", { name: "Mais ações neste perfil" }));
    expect(screen.queryByRole("menuitem", { name: "Compartilhar perfil" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Denunciar perfil" })).toBeTruthy();
  });
});
