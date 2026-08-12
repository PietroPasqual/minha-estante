import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasRecentes: vi.fn(async () => []),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { diaLocal, somarDias } from "../lib/datas";

// ---------- a sequência tem de subir NA HORA ----------
// Relatado pelo usuário: "li um capítulo e não atualizou a streak, tive
// que atualizar a página para poder aumentar o número".
//
// A causa: `mudarCap` fazia um `definirObras` otimista, então o CAPÍTULO
// subia na hora. A leitura não tinha esse gêmeo — ia para o banco (ou
// para a fila) e só voltava para a tela no `leiturasRecentes()` da
// abertura seguinte. A sequência sai de `calcularStreak(leituras)`, e
// esse array ficava intacto.

const obra = (id, extra = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  tipo: "manga",
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
  ...extra,
});

const zerar = (leituras = []) => {
  localStorage.clear();
  useStore.setState({
    obras: [obra("o1")],
    user: { id: "u1" },
    leituras,
    streak: { atual: 0, hojeLido: false },
    melhor: 0,
    meta: { alvo: 30, lidos: 0, semana: "2026-01-05" },
    novidades: {},
  });
};

// uma leitura em cada um dos últimos N dias, sem incluir hoje
const diasAnteriores = (n) =>
  Array.from({ length: n }, (_, i) => ({
    obra_id: "o1",
    delta: 1,
    created_at: new Date(somarDias(diaLocal(), -(i + 1)) + "T12:00:00").toISOString(),
  }));

// ---------- o + agrupa antes de gravar ----------
// `mudarCap` não registra a leitura na hora: ele agenda, e 450ms depois
// o `gravarCapPendente` chama a porta única (`registrarNoHistorico`).
// É o que faz 10 cliques no + virarem uma gravação só.
//
// A primeira versão destes testes não avançava esse relógio e via
// sequência 0 em tudo — eu quase mudei o CÓDIGO por causa disso. O
// atraso é de propósito, e 450ms não é o que a queixa descreve: ela
// falava em recarregar a página.
const lerCapitulo = (id, delta = 1) => {
  useStore.getState().mudarCap(id, delta);
  vi.advanceTimersByTime(500);
};

beforeEach(() => {
  vi.useFakeTimers();
  zerar();
});
afterEach(() => vi.useRealTimers());

describe("ler um capítulo mexe na sequência sem recarregar", () => {
  it("o primeiro capítulo do dia acende a sequência", () => {
    expect(useStore.getState().streak).toEqual({ atual: 0, hojeLido: false });
    lerCapitulo("o1");
    expect(useStore.getState().streak).toEqual({ atual: 1, hojeLido: true });
  });

  // O caso da foto: já havia sequência, e o número não subia até
  // recarregar.
  it("com dias anteriores, o número sobe na hora", () => {
    zerar(diasAnteriores(6));
    // ontem contou, hoje ainda não: a sequência está viva mas sem hoje
    expect(useStore.getState().streak.hojeLido).toBe(false);

    lerCapitulo("o1");

    expect(useStore.getState().streak.atual).toBe(7);
    expect(useStore.getState().streak.hojeLido).toBe(true);
  });

  it("a leitura entra na lista com delta e carimbo de agora", () => {
    lerCapitulo("o1", 3);
    const [nova] = useStore.getState().leituras;
    expect(nova.obra_id).toBe("o1");
    expect(nova.delta).toBe(3);
    // `created_at` é o que o mapa de calor e a sequência leem. Conferir
    // só `diaLocal(nova.created_at) === diaLocal()` NÃO basta: o
    // `diaLocal` tem `new Date()` como padrão, então uma leitura SEM
    // carimbo também dá hoje — e o mutante que apagava o campo passava.
    // O que prova o carimbo é ele existir e ser uma data legível.
    expect(typeof nova.created_at, "a leitura foi gravada sem carimbo").toBe("string");
    expect(Number.isNaN(Date.parse(nova.created_at))).toBe(false);
    expect(diaLocal(nova.created_at)).toBe(diaLocal());
  });

  // Ler duas vezes no mesmo dia não é dois dias.
  it("dois capítulos no mesmo dia contam um dia só", () => {
    lerCapitulo("o1");
    lerCapitulo("o1");
    expect(useStore.getState().streak.atual).toBe(1);
    expect(useStore.getState().leituras).toHaveLength(2);
  });

  // O `−` não é leitura: corrigir um engano não pode inventar um dia na
  // sequência.
  it("diminuir o capítulo não mexe na sequência", () => {
    useStore.setState({ obras: [obra("o1", { chapter: 5 })] });
    lerCapitulo("o1", -1);
    expect(useStore.getState().leituras).toEqual([]);
    expect(useStore.getState().streak).toEqual({ atual: 0, hojeLido: false });
  });

  // O "−" no capítulo 0 é travado (não existe capítulo negativo) — mas
  // o grupo de cliques pendente ainda contava esse clique como se
  // tivesse mudado algo. Um "+" logo depois fechava o grupo em delta 0
  // mesmo o capítulo tendo avançado de verdade (0 → 1), e a leitura
  // sumia da sequência (o número ficava em 0 apesar do capítulo salvo
  // certo).
  it("decrementar travado no zero, depois incrementar, ainda conta a leitura", () => {
    useStore.setState({ obras: [obra("o1", { chapter: 0 })] });
    useStore.getState().mudarCap("o1", -1);
    useStore.getState().mudarCap("o1", +1);
    vi.advanceTimersByTime(500);

    expect(useStore.getState().obras[0].chapter).toBe(1);
    expect(useStore.getState().leituras).toHaveLength(1);
    expect(useStore.getState().leituras[0].delta).toBe(1);
    expect(useStore.getState().streak).toEqual({ atual: 1, hojeLido: true });
  });

  // Digitar direto no card enquanto um clique de +/− ainda está dentro
  // dos 450ms precisa medir o delta contra o INÍCIO do grupo pendente,
  // não contra o valor já otimista da tela — senão a conta dava errado.
  it("digitar um valor novo enquanto um clique está pendente conta certo", async () => {
    useStore.setState({ obras: [obra("o1", { chapter: 5 })] });
    useStore.getState().mudarCap("o1", +1); // pendente: 5 -> 6, ainda dentro dos 450ms
    await useStore.getState().definirCap("o1", 10); // sobrescreve digitando
    vi.advanceTimersByTime(500);

    expect(useStore.getState().obras[0].chapter).toBe(10);
    expect(useStore.getState().leituras).toHaveLength(1);
    expect(useStore.getState().leituras[0].delta).toBe(5);
  });

  // Offline é justamente quando esperar seria pior: a leitura vai para a
  // fila, e a sequência não pode ficar esperando a rede voltar.
  it("sem rede, a sequência sobe do mesmo jeito", () => {
    const online = Object.getOwnPropertyDescriptor(navigator, "onLine");
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    try {
      lerCapitulo("o1");
      expect(useStore.getState().streak).toEqual({ atual: 1, hojeLido: true });
      expect(useStore.getState().pendentes).toBeGreaterThan(0);
    } finally {
      if (online) Object.defineProperty(navigator, "onLine", online);
    }
  });

  // Sem isto, recarregar a página antes da próxima busca real devolveria
  // a sequência antiga — que é a queixa original, só que ao contrário.
  it("o cache guarda a leitura para sobreviver a um recarregamento", () => {
    lerCapitulo("o1");
    const bruto = localStorage.getItem("cache:leituras:u1");
    expect(bruto, "a leitura não foi para o cache").toBeTruthy();
    const { dados } = JSON.parse(bruto);
    expect(dados).toHaveLength(1);
    expect(dados[0].delta).toBe(1);
  });
});
