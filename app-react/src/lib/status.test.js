import { describe, it, expect } from "vitest";
import {
  LIMITE_TEXTO,
  PRAZOS,
  emojiValido,
  grafemas,
  prazoPorId,
  statusEmUso,
  statusVale,
  sugestaoDaObra,
  textoValido,
} from "./status";

const calcular = (id, agora) => new Date(prazoPorId(id).calcular(agora));

describe("os cinco prazos", () => {
  it("são cinco, com id e nome", () => {
    expect(PRAZOS.map((p) => p.id)).toEqual(["hoje", "4h", "3d", "1s", "sempre"]);
    for (const p of PRAZOS) expect(p.nome).toBeTruthy();
  });

  // ---------- "hoje" acaba às 23:59 DE QUEM ESCREVE ----------
  // E não 24 horas a partir de agora: quem põe um status às 22h quer que
  // ele valha até o fim do dia, não até as 22h de amanhã.
  it("hoje termina às 23:59 no relógio local", () => {
    const agora = new Date(2026, 2, 10, 22, 0, 0);
    const fim = calcular("hoje", agora);
    expect(fim.getFullYear()).toBe(2026);
    expect(fim.getMonth()).toBe(2);
    expect(fim.getDate()).toBe(10);
    expect(fim.getHours()).toBe(23);
    expect(fim.getMinutes()).toBe(59);
  });

  // No milissegundo da virada, 23:59:59.999 já passou — e um prazo no
  // passado seria gravado como status já vencido.
  it("hoje nunca cai no passado", () => {
    const agora = new Date(2026, 2, 10, 23, 59, 59, 999);
    expect(calcular("hoje", agora).getTime()).toBeGreaterThan(agora.getTime());
  });

  it("4 horas são quatro horas", () => {
    const agora = new Date("2026-03-10T12:00:00Z");
    expect(calcular("4h", agora).toISOString()).toBe("2026-03-10T16:00:00.000Z");
  });

  it("3 dias são três dias", () => {
    const agora = new Date("2026-03-10T12:00:00Z");
    expect(calcular("3d", agora).toISOString()).toBe("2026-03-13T12:00:00.000Z");
  });

  // ---------- o CHECK do banco é o motivo desta margem ----------
  // `status_expira_em <= now() + interval '7 days'`, com o `now()` do
  // SERVIDOR. Um telefone cinco minutos adiantado pediria 7 dias e um
  // minuto na conta de lá, e a gravação falharia numa tela que não
  // menciona SQL.
  it("1 semana fica DENTRO dos 7 dias, com folga", () => {
    const agora = new Date("2026-03-10T12:00:00Z");
    const fim = calcular("1s", agora);
    const seteDias = agora.getTime() + 7 * 864e5;
    expect(fim.getTime()).toBeLessThan(seteDias);
    // E a folga é de uma hora: relógio de celular erra em minutos.
    expect(seteDias - fim.getTime()).toBe(3600e3);
  });

  it("todo prazo com data cai no futuro", () => {
    const agora = new Date("2026-03-10T12:00:00Z");
    for (const p of PRAZOS.filter((x) => x.id !== "sempre")) {
      expect(new Date(p.calcular(agora)).getTime(), p.id).toBeGreaterThan(agora.getTime());
    }
  });

  // Nulo, e não uma data em 2099: uma data distante seria um prazo de
  // verdade, que o CHECK de sete dias do banco recusaria.
  it("'para sempre' não calcula data nenhuma", () => {
    expect(prazoPorId("sempre").calcular(new Date())).toBeNull();
  });

  it("id desconhecido devolve nulo", () => {
    expect(prazoPorId("nao-existe")).toBeNull();
  });
});

// ---------- o app confere, e o banco também ----------
// Os dois respondem perguntas diferentes: o banco decide quem PODE ver,
// na consulta; o app decide quando deixa de valer NA TELA, sem consulta
// nenhuma. Quem deixou a aba aberta desde as 17h veria, às 19h, um
// status que venceu às 18h.
describe("o status vence sem esperar recarregar", () => {
  const agora = new Date("2026-03-10T12:00:00Z");

  it("no futuro, vale", () => {
    expect(statusVale("2026-03-10T13:00:00Z", agora)).toBe(true);
  });

  it("no passado, não vale", () => {
    expect(statusVale("2026-03-10T11:00:00Z", agora)).toBe(false);
  });

  it("no instante exato, não vale", () => {
    expect(statusVale("2026-03-10T12:00:00Z", agora)).toBe(false);
  });

  it("sem prazo ou com lixo, não vale", () => {
    for (const v of [null, undefined, "", "ontem"]) expect(statusVale(v, agora)).toBe(false);
  });
});

describe("o que a tela desenha", () => {
  const agora = new Date("2026-03-10T12:00:00Z");

  it("emoji e texto, quando vale", () => {
    expect(
      statusEmUso(
        { statusEmoji: "📖", statusTexto: "lendo Berserk", statusExpiraEm: "2026-03-11T00:00:00Z" },
        agora
      )
    ).toEqual({ emoji: "📖", texto: "lendo Berserk" });
  });

  it("nada, quando venceu", () => {
    expect(
      statusEmUso(
        { statusEmoji: "📖", statusTexto: "x", statusExpiraEm: "2026-03-09T00:00:00Z" },
        agora
      )
    ).toBeNull();
  });

  it("só emoji também é status", () => {
    expect(
      statusEmUso({ statusEmoji: "🔥", statusExpiraEm: "2026-03-11T00:00:00Z" }, agora)
    ).toEqual({ emoji: "🔥", texto: null });
  });

  it("prazo presente e vazio não vira status", () => {
    expect(statusEmUso({ statusExpiraEm: "2026-03-11T00:00:00Z" }, agora)).toBeNull();
  });

  // ---------- da leitura pública o prazo NÃO vem ----------
  // A `aparencia_publica` já corta o vencido dentro da consulta e devolve
  // emoji e texto sem `status_expira_em`. Tratar a ausência como "não
  // vale" apagaria um status que o banco acabou de aprovar; tratá-la
  // como "vale para sempre" é o certo AQUI, e só aqui, porque o corte já
  // aconteceu.
  it("sem a chave do prazo, confia no banco", () => {
    expect(statusEmUso({ statusEmoji: "📖", statusTexto: "oi" }, agora)).toEqual({
      emoji: "📖",
      texto: "oi",
    });
  });

  it("nulo vira nulo", () => {
    expect(statusEmUso(null, agora)).toBeNull();
  });
});

// ---------- "um grafema" não existe em SQL, e existe aqui ----------
describe("o emoji", () => {
  it.each([["📖"], ["🔥"], ["👍🏾"], ["🇧🇷"], ["🏳️‍🌈"], ["👨‍👩‍👧"], ["👨‍👩‍👧‍👦"]])(
    "%s é um grafema e passa",
    (e) => {
      expect(grafemas(e)).toBe(1);
      expect(emojiValido(e)).toBe(true);
    }
  );

  it("dois emoji não passam", () => {
    expect(grafemas("📖🔥")).toBe(2);
    expect(emojiValido("📖🔥")).toBe(false);
  });

  it("letra, número e espaço não passam", () => {
    for (const v of ["A", "7", " ", "a📖"]) expect(emojiValido(v)).toBe(false);
  });

  it("vazio não passa", () => {
    for (const v of ["", "   ", null, undefined]) expect(emojiValido(v)).toBe(false);
  });

  // O pior caso comum tem 35 bytes; o teto do banco é 48.
  it("o casal com tom de pele cabe", () => {
    expect(emojiValido("👩🏻‍❤️‍💋‍👨🏿")).toBe(true);
  });
});

describe("o texto", () => {
  it("até 60 passa", () => {
    expect(textoValido("a".repeat(LIMITE_TEXTO))).toBe(true);
  });

  it("61 não passa", () => {
    expect(textoValido("a".repeat(LIMITE_TEXTO + 1))).toBe(false);
  });

  // Uma linha só: o status fica ao lado do nome, e um `\n` no meio dele
  // empurra o layout de toda tela que o mostrar.
  it("quebra de linha não passa", () => {
    expect(textoValido("oi\nola")).toBe(false);
    expect(textoValido("oi\rola")).toBe(false);
  });

  it("só espaço não passa", () => {
    expect(textoValido("   ")).toBe(false);
  });
});

describe("a sugestão da obra em Lendo agora", () => {
  it("vira 'lendo NOME'", () => {
    expect(sugestaoDaObra({ name: "Berserk" })).toEqual({ emoji: "📖", texto: "lendo Berserk" });
  });

  // Corta em vez de recusar: um nome longo não pode impedir a sugestão
  // de existir.
  it("nome comprido é cortado no limite", () => {
    const s = sugestaoDaObra({ name: "x".repeat(200) });
    expect(s.texto).toHaveLength(LIMITE_TEXTO);
    expect(s.texto.endsWith("…")).toBe(true);
    expect(textoValido(s.texto)).toBe(true);
  });

  it("sem obra não há sugestão", () => {
    for (const o of [null, undefined, {}, { name: "  " }]) expect(sugestaoDaObra(o)).toBeNull();
  });
});

// ---------- "para sempre" ----------
// O CHECK que exigia prazo caiu (ver a seção 5 do perfil-fase-2.sql), e
// prazo nulo passou a querer dizer "não expira". O que estes casos
// guardam é a fronteira: nulo é escolha, e não ausência de dado.
describe("status para sempre", () => {
  const agora = new Date("2026-03-10T12:00:00Z");

  it("prazo nulo continua valendo", () => {
    expect(
      statusEmUso({ statusEmoji: "📖", statusTexto: "lendo", statusExpiraEm: null }, agora)
    ).toEqual({ emoji: "📖", texto: "lendo" });
  });

  it("e continua valendo muito depois", () => {
    const daqui10anos = new Date("2036-03-10T12:00:00Z");
    expect(
      statusEmUso({ statusEmoji: null, statusTexto: "para sempre" }, daqui10anos)
    ).toBeTruthy();
  });

  // A regra que "para sempre" NÃO pode quebrar: um status com data no
  // passado continua vencido. Se as duas coisas se confundissem, todo
  // status expirado voltaria à tela.
  it("data no passado continua vencendo", () => {
    expect(
      statusEmUso(
        { statusEmoji: "📖", statusTexto: "lendo", statusExpiraEm: "2026-03-09T12:00:00Z" },
        agora
      )
    ).toBeNull();
  });

  // Sem emoji e sem texto não há status, com ou sem prazo — é o que o
  // botão "Limpar" grava.
  it("vazio com prazo nulo não é status", () => {
    expect(
      statusEmUso({ statusEmoji: null, statusTexto: null, statusExpiraEm: null }, agora)
    ).toBeNull();
  });
});
