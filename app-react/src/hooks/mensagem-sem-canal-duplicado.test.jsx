import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

// O canal do Supabase é gravado para podermos contar QUANTOS são abertos
// e em qual tabela — que é o número que este arquivo existe para prender.
const canais = vi.hoisted(() => []);
const removidos = vi.hoisted(() => []);
const sb = vi.hoisted(() => ({
  channel(nome) {
    const c = {
      nome,
      filtros: [],
      on(_ev, f, cb) {
        this.filtros.push(f);
        this.cb = cb;
        return this;
      },
      subscribe() {
        return this;
      },
    };
    canais.push(c);
    return c;
  },
  removeChannel(c) {
    removidos.push(c.nome);
  },
  from: () => ({ select: () => ({}) }),
}));
vi.mock("../lib/supabase", () => ({ sb }));

import { useStore } from "../store/useStore";
import { useMensagens } from "./useMensagens";
import { assinarChat } from "../services/chatService";
import { limparOuvintes } from "../lib/mensagensRecebidas";

function Casca() {
  useMensagens();
  return null;
}

// Dispara o que o Realtime entregaria no canal sempre-ligado.
const chegou = (msg) => {
  const canal = canais.find((c) => c.nome.startsWith("msgs-"));
  canal.cb({ new: msg });
};

beforeEach(() => {
  canais.length = 0;
  removidos.length = 0;
  limparOuvintes();
  useStore.setState({
    user: { id: "eu" },
    chatAberto: null,
    naoLidas: [],
    nomes: { amigo: { nome: "Amigo" } },
    toast: null,
  });
});
afterEach(cleanup);

// ---------- uma assinatura remota, dois interessados ----------
// O app tinha DUAS assinaturas de Realtime na mesma tabela com o mesmo
// filtro (`mensagens`, `para=eq.<eu>`): a de sempre, no App, e a que o
// chat abria ao ser montado. Dois canais com o mesmo filtro recebem duas
// ENTREGAS do mesmo INSERT, e a cota conta as duas — com uma conversa
// aberta, toda mensagem custava o dobro.
describe("o chat 1:1 não abre um segundo canal", () => {
  it("com a conversa aberta, existe UM canal de mensagens", () => {
    render(<Casca />);
    assinarChat({ tipo: "amigo", alvoId: "amigo" }, () => {});

    const deMensagens = canais.filter((c) => c.filtros.some((f) => f.table === "mensagens"));
    expect(
      deMensagens.length,
      "voltaram dois canais no mesmo filtro: cada mensagem custa em dobro"
    ).toBe(1);
  });

  it("e o que sobrou é o do App, sempre ligado", () => {
    render(<Casca />);
    assinarChat({ tipo: "amigo", alvoId: "amigo" }, () => {});
    expect(canais.map((c) => c.nome)).toEqual(["msgs-eu"]);
  });

  // ---------- o caso que quebraria tudo ----------
  // O `useMensagens` tem um `return` cedo quando a conversa com aquela
  // pessoa já está aberta — ele existe para não mostrar toast do que já
  // está na tela. Publicar DEPOIS dele entregaria mensagem só de quem
  // NÃO está com a conversa aberta: exatamente o contrário de quem
  // precisa receber.
  it("a conversa aberta recebe a mensagem de quem está nela", () => {
    render(<Casca />);
    const recebidas = [];
    assinarChat({ tipo: "amigo", alvoId: "amigo" }, (m) => recebidas.push(m));
    useStore.setState({ chatAberto: { tipo: "amigo", id: "amigo" } });

    chegou({ id: "m1", de: "amigo", para: "eu", texto: "oi" });

    expect(
      recebidas.map((m) => m.id),
      "o `return` cedo comeu a mensagem"
    ).toEqual(["m1"]);
  });

  it("e continua recebendo com a conversa fechada, sem duplicar", () => {
    render(<Casca />);
    const recebidas = [];
    assinarChat({ tipo: "amigo", alvoId: "amigo" }, (m) => recebidas.push(m));

    chegou({ id: "m1", de: "amigo", para: "eu", texto: "oi" });

    expect(recebidas).toHaveLength(1);
  });

  it("mensagem de OUTRA pessoa não entra na conversa aberta", () => {
    render(<Casca />);
    const recebidas = [];
    assinarChat({ tipo: "amigo", alvoId: "amigo" }, (m) => recebidas.push(m));

    chegou({ id: "m1", de: "outro", para: "eu", texto: "oi" });

    expect(recebidas).toEqual([]);
  });

  // O aviso de não lida é o outro interessado, e não pode ter sido
  // atropelado pela publicação nova.
  it("o aviso de não lida continua funcionando", () => {
    render(<Casca />);
    chegou({ id: "m1", de: "amigo", para: "eu", texto: "oi" });

    expect(useStore.getState().naoLidas).toContain("amigo");
    expect(useStore.getState().toast.msg).toContain("Amigo");
  });

  it("com a conversa daquela pessoa aberta, não há toast", () => {
    render(<Casca />);
    useStore.setState({ chatAberto: { tipo: "amigo", id: "amigo" } });
    chegou({ id: "m1", de: "amigo", para: "eu", texto: "oi" });

    expect(useStore.getState().toast).toBe(null);
    expect(useStore.getState().naoLidas).toEqual([]);
  });

  // ---------- cancelar continua cancelando ----------
  // O contrato de quem chama não mudou: o retorno é a função que
  // desliga. Sem isso, trocar de conversa deixaria ouvintes acumulados e
  // a mensagem entraria na conversa errada.
  it("fechar a conversa desliga o ouvinte", () => {
    render(<Casca />);
    const recebidas = [];
    const parar = assinarChat({ tipo: "amigo", alvoId: "amigo" }, (m) => recebidas.push(m));
    parar();

    chegou({ id: "m1", de: "amigo", para: "eu", texto: "oi" });

    expect(recebidas, "o ouvinte ficou pendurado depois de fechar").toEqual([]);
  });

  it("trocar de conversa não deixa a anterior escutando", () => {
    render(<Casca />);
    const daPrimeira = [];
    const daSegunda = [];
    const parar = assinarChat({ tipo: "amigo", alvoId: "amigo1" }, (m) => daPrimeira.push(m));
    parar();
    assinarChat({ tipo: "amigo", alvoId: "amigo2" }, (m) => daSegunda.push(m));

    chegou({ id: "m1", de: "amigo1", para: "eu", texto: "oi" });

    expect(daPrimeira).toEqual([]);
    expect(daSegunda).toEqual([]);
  });
});

// ---------- o grupo nunca teve duplicata ----------
// Ele lê `grupo_mensagens`, outra tabela, com filtro por `grupo_id`, e
// ninguém mais a assina. Continua com canal próprio.
describe("o chat de grupo mantém o canal dele", () => {
  it("abre canal, e na tabela de grupo", () => {
    render(<Casca />);
    assinarChat({ tipo: "grupo", alvoId: "g1" }, () => {});

    const doGrupo = canais.find((c) => c.nome === "gchat-g1");
    expect(doGrupo, "o grupo perdeu o canal e ficaria mudo").toBeTruthy();
    expect(doGrupo.filtros[0].table).toBe("grupo_mensagens");
  });

  it("e cancelar remove o canal de verdade", () => {
    render(<Casca />);
    const parar = assinarChat({ tipo: "grupo", alvoId: "g1" }, () => {});
    parar();
    expect(removidos).toContain("gchat-g1");
  });

  // Uma mensagem de 1:1 não pode chegar por engano ao ouvinte do grupo.
  it("o grupo não escuta o carteiro do 1:1", () => {
    render(<Casca />);
    const recebidas = [];
    assinarChat({ tipo: "grupo", alvoId: "g1" }, (m) => recebidas.push(m));

    chegou({ id: "m1", de: "amigo", para: "eu", texto: "oi" });

    expect(recebidas).toEqual([]);
  });
});
