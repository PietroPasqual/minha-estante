import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/socialService", () => ({
  registrarVisita: vi.fn(),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import FeedPostCorpo from "../FeedPostCorpo";

const base = {
  userId: "outra",
  nome: "Duller",
  avatarUrl: null,
  quando: "2026-07-24T12:00:00Z",
  acao: "terminou",
  comObra: true,
  obra: { name: "Berserk" },
  souEu: false,
};

const montar = (p = {}) => {
  useStore.setState({
    user: { id: "eu" },
    secao: "feed",
    amigoPerfilAberto: null,
    amigoAberto: null,
    comentandoEm: null,
    miniPerfil: null,
  });
  return render(<FeedPostCorpo {...base} {...p} />);
};

const autor = (c) => c.querySelector(".feed-post-autor");

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

// Antes, o nome de quem escreveu era texto morto: dava para ver o post
// de alguém no feed e não ter como chegar ao perfil dessa pessoa.
//
// ---------- e depois ele levava DEMAIS (Etapa 9) ----------
// Tocar aqui abria o perfil inteiro, e voltar não devolvia a rolagem do
// feed. O gesto mais comum da trilha — "quem é essa pessoa?" — custava o
// lugar em que se estava. Agora abre o mini-perfil, ancorado no próprio
// cabeçalho, e o "Ver perfil" de dentro dele continua levando ao perfil.
describe("tocar em quem escreveu abre o mini-perfil dela", () => {
  it("o cabeçalho do post é um botão", () => {
    const { container } = montar();
    expect(autor(container)).toBeTruthy();
    expect(autor(container).textContent).toContain("Duller");
  });

  it("post de outra pessoa abre o mini-perfil, e NÃO navega", () => {
    const { container } = montar();
    fireEvent.click(autor(container));
    const mini = useStore.getState().miniPerfil;
    expect(mini.id).toBe("outra");
    expect(mini.nome).toBe("Duller");
    // O que a Etapa 9 promete: a tela não troca, então a rolagem do feed
    // continua onde estava.
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
  });

  // A âncora é o nó do cabeçalho: sem ela o popover do PC nasceria no
  // meio da tela em vez de colado em quem o abriu.
  it("o mini-perfil nasce ancorado no cabeçalho que o abriu", () => {
    const { container } = montar();
    fireEvent.click(autor(container));
    expect(useStore.getState().miniPerfil.ancora).toBe(autor(container));
  });

  it("post seu leva ao SEU perfil, não ao de amigo", () => {
    const { container } = montar({ userId: "eu", nome: "Você", souEu: true });
    fireEvent.click(autor(container));
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
  });

  // ---------- e a conversa NÃO fecha mais junto ----------
  // Antes ela tinha de fechar: o perfil abria embaixo dela, e a pessoa
  // continuaria vendo a conversa como se o toque não tivesse funcionado.
  // O mini-perfil é uma `Camada`, que sai por `createPortal` para o
  // `<body>` — ele nasce POR CIMA da conversa, e fechá-la deixou de ser
  // necessário. Quem queria só saber quem era não perde o fio.
  it("vindo da tela de comentários, a conversa fica aberta atrás", () => {
    const { container } = montar();
    useStore.setState({ comentandoEm: { atividadeId: "a1" } });
    fireEvent.click(autor(container));
    expect(useStore.getState().comentandoEm).toEqual({ atividadeId: "a1" });
    expect(useStore.getState().miniPerfil.id).toBe("outra");
  });

  // Post antigo, gravado antes de `userId` passar a ser enviado, não tem
  // para onde levar. Botão que não cumpre é pior que texto.
  it("sem o id de quem escreveu, volta a ser texto", () => {
    const { container } = montar({ userId: undefined });
    expect(autor(container)).toBeNull();
    expect(container.textContent).toContain("Duller");
  });
});
