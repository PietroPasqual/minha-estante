import { Profiler } from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

vi.mock("../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../useStore";
import FeedCard from "../../features/social/FeedCard";
import StreakCard from "../../features/perfil/StreakCard";

afterEach(cleanup);

// Conta os desenhos DO PRÓPRIO componente, e não de um invólucro em
// volta: o invólucro não assina a loja, então ele nunca redesenharia e
// o teste passaria à toa. O `Profiler` do React chama `onRender` a cada
// commit da subárvore — é o componente medido de verdade.
function desenhosDe(Componente) {
  const contagem = { n: 0 };
  const Medido = (props) => (
    <Profiler id="medido" onRender={() => contagem.n++}>
      <Componente {...props} />
    </Profiler>
  );
  return [Medido, contagem];
}

// ---------- por que este arquivo existe ----------
// `useStore()` sem seletor assina a loja INTEIRA: qualquer mudança em
// qualquer canto do app (um toast, um capítulo marcado noutra obra, o
// contador de mensagens não lidas) redesenhava a tela toda, mesmo sem
// nada do que ela mostra ter mudado. A tela do feed e os cartões do
// perfil faziam isso — as telas que mais ficam abertas.
//
// A troca por `useCampos(...)` (ver store/useCampos.js) prende cada
// componente só aos campos que ele usa. Estes testes seguram isso: se
// alguém voltar a assinar a loja inteira, o contador de desenhos sobe e
// o teste quebra.
describe("mudança de campo alheio não redesenha a tela", () => {
  it("FeedCard não redesenha quando só o toast muda", async () => {
    useStore.setState({
      user: { id: "eu" },
      perfil: { avatar_url: null },
      feed: [],
      feedFim: true,
      feedBuscando: false,
      amizades: [],
      seguindo: new Set(),
      nomes: {},
      toast: null,
    });

    const [Medido, contagem] = desenhosDe(FeedCard);
    render(<Medido />);
    // deixa o efeito de montagem (carregarFeed) terminar ANTES de medir:
    // senão a promessa dele resolveria dentro do act() de baixo e o
    // desenho legítimo dela seria contado como se fosse do campo alheio
    await act(async () => {});
    const depoisDeMontar = contagem.n;

    // um toast é o exemplo mais comum: aparece por qualquer ação do app
    await act(async () => {
      useStore.setState({ toast: { msg: "qualquer coisa" } });
    });

    expect(contagem.n).toBe(depoisDeMontar);
  });

  it("FeedCard não redesenha quando só a estante muda", async () => {
    useStore.setState({
      user: { id: "eu" },
      perfil: { avatar_url: null },
      feed: [],
      feedFim: true,
      feedBuscando: false,
      amizades: [],
      seguindo: new Set(),
      nomes: {},
      obras: [],
    });

    const [Medido, contagem] = desenhosDe(FeedCard);
    render(<Medido />);
    // deixa o efeito de montagem (carregarFeed) terminar ANTES de medir:
    // senão a promessa dele resolveria dentro do act() de baixo e o
    // desenho legítimo dela seria contado como se fosse do campo alheio
    await act(async () => {});
    const depoisDeMontar = contagem.n;

    // marcar um capítulo noutra tela não tem nada a ver com o feed
    await act(async () => {
      useStore.setState({ obras: [{ id: "o1", name: "Berserk", chapter: 5, tags: [] }] });
    });

    expect(contagem.n).toBe(depoisDeMontar);
  });

  it("StreakCard não redesenha quando só o toast muda", async () => {
    useStore.setState({
      streak: { atual: 3, hojeLido: true },
      melhor: 9,
      leituras: [],
      toast: null,
    });

    const [Medido, contagem] = desenhosDe(StreakCard);
    render(<Medido />);
    // deixa o efeito de montagem (carregarFeed) terminar ANTES de medir:
    // senão a promessa dele resolveria dentro do act() de baixo e o
    // desenho legítimo dela seria contado como se fosse do campo alheio
    await act(async () => {});
    const depoisDeMontar = contagem.n;

    await act(async () => {
      useStore.setState({ toast: { msg: "qualquer coisa" } });
    });

    expect(contagem.n).toBe(depoisDeMontar);
  });

  // A outra metade da garantia: prender-se a poucos campos não pode
  // deixar de reagir ao que a tela REALMENTE mostra.
  it("mas ainda redesenha quando um campo dela muda", async () => {
    useStore.setState({
      streak: { atual: 3, hojeLido: true },
      melhor: 9,
      leituras: [],
    });

    const [Medido, contagem] = desenhosDe(StreakCard);
    render(<Medido />);
    // deixa o efeito de montagem (carregarFeed) terminar ANTES de medir:
    // senão a promessa dele resolveria dentro do act() de baixo e o
    // desenho legítimo dela seria contado como se fosse do campo alheio
    await act(async () => {});
    const depoisDeMontar = contagem.n;

    await act(async () => {
      useStore.setState({ streak: { atual: 4, hojeLido: true } });
    });

    expect(contagem.n).toBeGreaterThan(depoisDeMontar);
  });
});
