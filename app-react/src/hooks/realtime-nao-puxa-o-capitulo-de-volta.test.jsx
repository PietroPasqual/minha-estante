import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mesmo canal falso do `realtime-preserva-nota.test.jsx`: ele guarda o
// callback que o hook registra, para o teste entregar um evento como o
// Supabase entregaria.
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
import { anotarCapEmVoo, esquecerCapsEmVoo } from "../lib/capitulo-em-voo";

// ---------- o número que ia e voltava ----------
// Relato do dono: "quando fico clicando para tirar e colocar capítulo
// ele fica indo e vindo, e às vezes para alguns capítulos antes e não no
// que gostaria".
//
// O aviso do `postgres_changes` volta para o aparelho que causou a
// mudança, e volta atrasado — o `+` agrupa 450ms antes de gravar, e
// depois disso ainda há banco e websocket no caminho. Com o dedo
// clicando, o aviso chega com o número de duas gravações atrás e
// empurrava a tela de volta para lá. O clique seguinte partia do valor
// errado, e a gravação final valia menos do que a pessoa marcou.

function AppFalso() {
  useRealtimeObras();
  return <div>árvore</div>;
}

const obraNaTela = {
  id: "o1",
  user_id: "u1",
  name: "Frieren",
  chapter: 108,
  status: "lendo",
};

const linha = (extra = {}) => ({
  id: "o1",
  user_id: "u1",
  name: "Frieren",
  status: "lendo",
  ...extra,
});

beforeEach(() => {
  ouvinte.atual = null;
  esquecerCapsEmVoo();
  useStore.setState({ user: { id: "u1" }, obras: [obraNaTela] });
});

afterEach(() => {
  cleanup();
  esquecerCapsEmVoo();
});

const evento = (payload) => act(() => ouvinte.atual(payload));
const capNaTela = () => useStore.getState().obras[0].chapter;

describe("o eco do próprio aparelho não puxa o capítulo de volta", () => {
  it("o aviso com o número velho é ignorado enquanto há capítulo em voo", () => {
    render(<AppFalso />);
    anotarCapEmVoo("o1", 108); // é onde a tela está, e o que falta confirmar

    evento({ eventType: "UPDATE", new: linha({ chapter: 105 }) });

    expect(capNaTela(), "o eco de duas gravações atrás voltou para a tela").toBe(108);
  });

  // A parte que não pode ser jogada fora junto: o aviso continua sendo a
  // sincronização entre aparelhos, e tudo que não é o capítulo entra.
  it("o resto da linha continua entrando", () => {
    render(<AppFalso />);
    anotarCapEmVoo("o1", 108);

    evento({
      eventType: "UPDATE",
      new: linha({ chapter: 105, status: "finalizado", last_chapter: 206 }),
    });

    const [obra] = useStore.getState().obras;
    expect(obra.chapter).toBe(108);
    expect(obra.status).toBe("finalizado");
    expect(obra.last_chapter).toBe(206);
  });

  it("quando o eco alcança a tela, o realtime volta a mandar", () => {
    render(<AppFalso />);
    anotarCapEmVoo("o1", 108);

    // o eco que confirma o que este aparelho gravou encerra o voo…
    evento({ eventType: "UPDATE", new: linha({ chapter: 108 }) });
    expect(capNaTela()).toBe(108);

    // …e o próximo aviso — marcar no celular, ver no PC — vale de novo
    evento({ eventType: "UPDATE", new: linha({ chapter: 120 }) });
    expect(capNaTela()).toBe(120);
  });

  it("sem nada em voo, o capítulo do outro aparelho entra na hora", () => {
    render(<AppFalso />);
    evento({ eventType: "UPDATE", new: linha({ chapter: 120 }) });
    expect(capNaTela()).toBe(120);
  });
});
