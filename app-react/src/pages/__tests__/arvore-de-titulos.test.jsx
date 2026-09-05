import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

vi.mock("../../components/RailNav", () => ({ default: () => null }));
vi.mock("../../components/BottomNav", () => ({ default: () => null }));
vi.mock("../../components/Masthead", () => ({
  // O `h1` da página é do cabeçalho, e ele é o topo da árvore. Um dublê
  // magro basta: o que este arquivo mede é o DEGRAU entre os níveis, e
  // sem o `h1` os degraus seriam medidos a partir do nada.
  default: () => <h1>Estanty</h1>,
}));
vi.mock("../../components/Tagbar", () => ({ default: () => null }));
vi.mock("../../components/Tipbar", () => ({ default: () => null }));
vi.mock("../../features/estante/Toolbar", () => ({ default: () => null }));
vi.mock("../../features/estante/MetaBar", () => ({ default: () => null }));
vi.mock("../../features/estante/BarraSelecao", () => ({ default: () => null }));
vi.mock("../../features/estante/Estante", () => ({
  default: () => <h3 className="card-title">Berserk</h3>,
}));

beforeEach(() => cleanup());

// ---------- por que a árvore de títulos é testável e vale ----------
// Quem usa leitor de tela navega por CABEÇALHO: uma tecla salta de
// título em título, e os níveis dizem o que está dentro do quê. Medida
// no navegador, a árvore do app tinha dois buracos:
//
//   estante   h1 "Estanty" → h3 (cada card)        um nível pulado
//   social    h1 "Estanty" → h4 "Amigos"           dois níveis pulados
//
// E na Social o bloco "Convites recebidos" nem era título: era um `<p>`
// com cara de título. Para quem navega por cabeçalho, ele não existia.
//
// Nenhum dos 4.400 testes via isso, porque nível de cabeçalho não muda
// comportamento nenhum: a tela desenha igual, os cliques funcionam, e o
// defeito só aparece para quem não olha a tela.
//
// O teste mede o DEGRAU, não os níveis exatos: exigir "o segundo título
// é h2" engessaria a estrutura de cada seção. O que não pode é pular —
// h1 seguido de h3 é um sumário com um item faltando.
const niveis = () =>
  [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map((h) => ({
    nivel: Number(h.tagName[1]),
    texto: h.textContent.trim().slice(0, 30),
  }));

const saltosDe = (lista) => {
  const fora = [];
  for (let i = 1; i < lista.length; i++)
    if (lista[i].nivel - lista[i - 1].nivel > 1)
      fora.push(
        `h${lista[i - 1].nivel} "${lista[i - 1].texto}" → h${lista[i].nivel} "${lista[i].texto}"`
      );
  return fora;
};

const abrir = (secao) => {
  useStore.setState({
    secao,
    obras: [],
    selecionadas: [],
    amigoAberto: null,
    amigoPerfilAberto: null,
    chatAberto: null,
  });
  render(<HomePage />);
};

describe("a árvore de títulos não pula degrau", () => {
  // A estante é a tela principal e o dublê dela é honesto: o `h3` é o
  // título de card que o `Card.jsx` desenha de verdade (`h3.card-title`),
  // e é ele que estava pendurado direto no `h1`.
  it("na estante", async () => {
    abrir("lib");
    await waitFor(() => expect(niveis().length).toBeGreaterThan(1));
    expect(saltosDe(niveis())).toEqual([]);
  });

  // ---------- e a estante precisa do dela mesmo sem mostrá-lo ----------
  // O nome da seção saiu da tela a pedido do dono: o rail e a barra de
  // baixo já marcam o destino aberto, o tempo todo. Esse argumento é
  // sobre o OLHO — para quem navega por títulos, a marca do rail não é
  // ponto de parada nenhum. O `sr-only` serve os dois públicos sem
  // custar um pixel, e esta asserção é o que impede alguém de "limpar"
  // um título que não aparece em foto nenhuma.
  it("a estante tem um h2, e ele não ocupa espaço", () => {
    abrir("lib");
    const h2 = [...document.querySelectorAll("h2")];
    expect(h2.length, "a estante ficou sem nível 2").toBeGreaterThan(0);
    expect(
      h2.some((h) => h.className.includes("sr-only")),
      "o h2 da estante deixou de ser sr-only — ele voltaria a ocupar a faixa que o dono mandou tirar"
    ).toBe(true);
  });
});

// ---------- os dois componentes que estavam errados, de verdade ----------
// Aqui não há dublê nenhum: são o `Conversas` e o `Convites` que a tela
// Social monta. O primeiro escrevia `h4` logo abaixo do `h1` da página;
// o segundo escrevia os títulos dos blocos como `<p>`, e para quem
// navega por cabeçalho eles não existiam.
describe("os títulos da Social são títulos de verdade", () => {
  beforeEach(() =>
    useStore.setState({
      user: { id: "u1" },
      chatAberto: null,
      nomes: { u2: { nome: "Ana" } },
      toast: null,
      amizades: [
        { id: "a1", de: "u1", para: "u2", status: "aceita" },
        { id: "a2", de: "u3", para: "u1", status: "pendente" },
      ],
      grupos: [],
      naoLidas: [],
      obras: [],
    })
  );

  it("a lista da esquerda usa nível 2, e não 4", async () => {
    const { default: Conversas } = await import("../../features/chat/Conversas");
    render(<Conversas />);
    await waitFor(() => expect(document.querySelector(".social-side-titulo")).toBeTruthy());
    for (const t of document.querySelectorAll(".social-side-titulo"))
      expect(t.tagName, `"${t.textContent}" voltou a ser ${t.tagName}`).toBe("H2");
  });

  it("os blocos de convite são cabeçalho, e não parágrafo", async () => {
    const { default: Conversas } = await import("../../features/chat/Conversas");
    render(<Conversas />);
    await waitFor(() => expect(document.querySelector(".con-sec")).toBeTruthy());
    for (const t of document.querySelectorAll(".con-sec"))
      expect(t.tagName, `"${t.textContent}" voltou a ser ${t.tagName}`).toBe("H2");
  });
});
