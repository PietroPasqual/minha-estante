import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("../services/socialService", () => ({
  registrarVisita: vi.fn(),
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
  listarAmizades: vi.fn(async () => []),
  listarGrupos: vi.fn(async () => ({ grupos: [], membros: {} })),
  nomesDe: vi.fn(async () => ({})),
  obrasDeVarios: vi.fn(async () => []),
  totalVisitas: vi.fn(async () => 0),
}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

// O perfil (e a estante) de um amigo são desenhados POR CIMA da seção:
// enquanto amigoPerfilAberto existe, é ele que aparece, não importa a
// seção. Por isso ir para o SEU perfil precisa fechar o do outro — sem
// isso, tocar em "Perfil" com o perfil de alguém aberto continuava
// mostrando a pessoa, como se você tivesse entrado no perfil dela.
describe("ir para o meu perfil fecha o do outro", () => {
  beforeEach(() =>
    useStore.setState({
      user: { id: "u1" },
      secao: "social",
      amigoAberto: null,
      amigoPerfilAberto: null,
    })
  );

  it("com o perfil de um amigo aberto", () => {
    useStore.getState().abrirPerfilAmigo("u2", "Duller");
    expect(useStore.getState().amigoPerfilAberto).toBeTruthy();

    useStore.getState().abrirPerfil();
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
  });

  it("com a estante de um amigo aberta", () => {
    useStore.getState().abrirEstanteAmigo("u2", "Duller");
    useStore.getState().abrirPerfil();
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().amigoAberto).toBeNull();
  });

  it("sem nada de amigo aberto, só troca de seção", () => {
    useStore.getState().abrirPerfil();
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
    expect(useStore.getState().amigoAberto).toBeNull();
  });
});
