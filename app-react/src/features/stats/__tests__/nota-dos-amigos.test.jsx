import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

import NotasCard from "../NotasCard";
import { useStore } from "../../../store/useStore";

const obra = (rating) => ({
  id: String(Math.random()),
  name: "Obra",
  tipo: "manga",
  status: "finalizado",
  chapter: 10,
  tags: [],
  rating,
});

afterEach(cleanup);
beforeEach(() => useStore.setState({ obrasAmigos: null }));

// ---------- a comparação de notas nunca aparecia ----------
// O `NotasCard` faz `mediaEDesvio(obrasAmigos)`, que lê `o.rating`. E o
// `obrasDeVarios` — a consulta que enche `obrasAmigos` — não pedia a
// coluna. Resultado: média `null`, `contraAmigos` devolvendo `null`, e a
// linha simplesmente não desenhada.
//
// Não era número errado na tela. Era uma comparação que não existia, e
// que ninguém percebeu faltar porque a ausência é silenciosa: não há
// espaço vazio, não há erro, não há nada.
const minhas = [obra(9), obra(9), obra(10), obra(8), obra(9)];

describe("a média dos amigos aparece quando as notas descem", () => {
  it("com as notas dos amigos, a linha de comparação é desenhada", () => {
    useStore.setState({ obrasAmigos: [obra(5), obra(6), obra(5), obra(6), obra(5)] });
    render(<NotasCard obras={minhas} />);
    expect(screen.getByText(/média dos seus amigos/i)).toBeTruthy();
  });

  // A regressão exata: obras de amigo SEM o campo `rating` é o que a
  // consulta devolvia antes. Se alguém tirar a coluna de volta, a linha
  // some de novo — e é isso que este teste tranca.
  it("sem o campo `rating` nas obras dos amigos, nada é desenhado", () => {
    const semNota = minhas.map(({ rating, ...resto }) => resto);
    useStore.setState({ obrasAmigos: semNota });
    render(<NotasCard obras={minhas} />);
    expect(screen.queryByText(/média dos seus amigos/i)).toBeNull();
  });

  // `null` é "ainda não busquei", e é diferente de "não tenho amigos".
  // Nos dois casos a linha some, e é o certo: inventar comparação com
  // dado que não chegou seria pior do que não mostrar.
  it("enquanto a busca não voltou, também não desenha", () => {
    useStore.setState({ obrasAmigos: null });
    render(<NotasCard obras={minhas} />);
    expect(screen.queryByText(/média dos seus amigos/i)).toBeNull();
  });
});
