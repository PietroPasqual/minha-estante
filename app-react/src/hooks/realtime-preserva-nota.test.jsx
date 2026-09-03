import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// O canal guarda o callback que o hook registra, para o teste poder
// entregar um evento como o Supabase entregaria.
const ouvinte = vi.hoisted(() => ({ atual: null }));
const canal = vi.hoisted(() => ({
  on: vi.fn((_tipo, _filtro, cb) => {
    ouvinte.atual = cb;
    return canal;
  }),
  subscribe: vi.fn(() => canal),
}));
vi.mock("../lib/supabase", () => ({
  sb: { channel: vi.fn(() => canal), removeChannel: vi.fn() },
}));

import { useStore } from "../store/useStore";
import { useRealtimeObras } from "./useRealtimeObras";

// ---------- o evento de `obras` apagava a anotação ----------
// `payload.new` é a linha da tabela `obras`, e a anotação não mora mais
// lá: ela foi para `obras_notas` quando a coluna `notes` saiu por
// vazamento de RLS. O evento chega SEM o campo, e o hook trocava o objeto
// inteiro — a anotação sumia da memória.
//
// E não parava na tela. O `ObraForm` abre com `edit?.notes || ""`, então
// o campo aparecia vazio; salvar mandava `notes: null`, e `salvarNota`
// APAGA a linha quando o texto vem vazio. Uma anotação que ninguém tocou
// sumia do banco — e bastava marcar um capítulo para o evento chegar.

function AppFalso() {
  useRealtimeObras();
  return <div>árvore</div>;
}

const obraNaTela = {
  id: "o1",
  user_id: "u1",
  name: "Frieren",
  chapter: 5,
  status: "lendo",
  notes: "reler o capítulo 3",
};

// Como o Postgres manda: só as colunas de `obras`, sem `notes`.
const linhaDoBanco = {
  id: "o1",
  user_id: "u1",
  name: "Frieren",
  chapter: 6,
  status: "lendo",
};

beforeEach(() => {
  ouvinte.atual = null;
  useStore.setState({ user: { id: "u1" }, obras: [obraNaTela] });
});

afterEach(cleanup);

const evento = (payload) => act(() => ouvinte.atual(payload));

describe("o evento de obras não pode levar a anotação junto", () => {
  it("um UPDATE preserva a anotação que só existe na memória", () => {
    render(<AppFalso />);
    evento({ eventType: "UPDATE", new: linhaDoBanco });

    const [obra] = useStore.getState().obras;
    expect(obra.chapter, "o capítulo do evento não chegou").toBe(6);
    expect(obra.notes, "a anotação foi apagada pelo evento").toBe("reler o capítulo 3");
  });

  // O evento continua mandando no que É coluna de `obras`, inclusive
  // quando o valor virou nulo — senão a fusão viraria um "nunca apaga
  // nada", que é outro defeito.
  it("mas o evento continua mandando nas colunas de obras", () => {
    render(<AppFalso />);
    evento({ eventType: "UPDATE", new: { ...linhaDoBanco, status: "finalizado", rating: null } });

    const [obra] = useStore.getState().obras;
    expect(obra.status).toBe("finalizado");
    expect(obra.rating).toBeNull();
  });

  it("obra que não está na tela não é inventada por um UPDATE", () => {
    render(<AppFalso />);
    evento({ eventType: "UPDATE", new: { ...linhaDoBanco, id: "outra" } });
    expect(useStore.getState().obras).toHaveLength(1);
  });

  it("INSERT e DELETE continuam como eram", () => {
    render(<AppFalso />);
    evento({ eventType: "INSERT", new: { id: "o2", user_id: "u1", name: "Nova" } });
    expect(useStore.getState().obras).toHaveLength(2);

    evento({ eventType: "DELETE", old: { id: "o2" } });
    expect(useStore.getState().obras).toHaveLength(1);
  });
});
