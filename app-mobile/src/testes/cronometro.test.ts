import {
  MAXIMO_MINUTOS_TIMER,
  SESSAO_ANTIGA_MS,
  SESSAO_DESCARTAVEL_MS,
  acrescentarAoTimer,
  aplicar,
  cancelarTimer,
  criarSessaoLeitura,
  criarTimer,
  ehAntiga,
  formatarDuracao,
  maquinaVazia,
  pausarTimer,
  reconciliarTimer,
  restanteDoTimer,
  retomarTimer,
  validarSessaoLeitura,
  type Acao,
  type Maquina,
  type Timer,
} from "@/nucleo/sessaoLeitura";
import vetores from "@/nucleo/vetores/cronometro.json";

// ---------- a sessão de leitura faz o que a web faz ----------
// Tudo aqui vem de vetores/cronometro.json, gerado rodando o
// `lib/sessaoLeitura.js` e DIRIGINDO o `store/sessaoLeituraSlice.js` reais
// da web com um relógio de mentira. Nenhum valor esperado foi escrito à mão.

describe("as constantes", () => {
  it("são as da web", () => {
    expect({ MAXIMO_MINUTOS_TIMER, SESSAO_ANTIGA_MS, SESSAO_DESCARTAVEL_MS }).toEqual(
      vetores.constantes
    );
  });
});

describe("a formatação", () => {
  it.each(vetores.formatacao.map((f) => [String(f.ms), f] as const))("%s ms", (_, f) => {
    expect(formatarDuracao(f.ms)).toBe(f.texto);
  });
});

describe("criar um cronômetro", () => {
  it.each(vetores.criacoes.map((c) => [String(c.minutos), c] as const))("%s min", (_, c) => {
    expect(criarTimer(c.minutos, 1_000)).toEqual(c.timer);
  });
});

describe("as linhas do tempo de um cronômetro", () => {
  const funcoes: Record<string, (t: Timer, em: number) => Timer> = {
    pausar: (t, em) => pausarTimer(t, em),
    retomar: (t, em) => retomarTimer(t, em),
    reconciliar: (t, em) => reconciliarTimer(t, em),
    cancelar: (t) => cancelarTimer(t),
    mais5: (t, em) => acrescentarAoTimer(t, 5, em),
    mais10: (t, em) => acrescentarAoTimer(t, 10, em),
  };

  it.each(vetores.linhas.map((l) => [l.nome, l] as const))("%s", (_, l) => {
    let timer = criarTimer(l.minutos, l.inicio) as Timer;
    const rastro = l.passos.map(([f, em]) => {
      timer = (funcoes[f as string] as (t: Timer, em: number) => Timer)(timer, em as number);
      return { f, em, timer, restante: restanteDoTimer(timer, em as number) };
    });
    expect(rastro).toEqual(l.rastro);
  });
});

describe("o que volta do armazenamento", () => {
  it.each(vetores.validacoes.map((v) => [v.nome, v] as const))("%s", (_, v) => {
    expect(validarSessaoLeitura(v.valor, v.agora)).toEqual(v.resultado);
  });

  it.each(vetores.idades.map((i) => [String(i.idade), i] as const))(
    "a idade %s ms decide se volta e se pergunta",
    (_, i) => {
      const sessao = validarSessaoLeitura(
        criarSessaoLeitura("obra-1", 5_000, "u1"),
        5_000 + i.idade
      );
      expect({
        restaurada: sessao !== null,
        antiga: sessao ? ehAntiga(sessao, 5_000 + i.idade) : false,
      }).toEqual({ restaurada: i.restaurada, antiga: i.antiga });
    }
  );
});

// ---------- a máquina de estados, passo a passo ----------
type PassoDoRoteiro = { em: number; acao: string; arg?: unknown };

function acaoDe(p: PassoDoRoteiro): Acao {
  switch (p.acao) {
    case "definirObraDaSessao":
    case "iniciarSessaoLeitura":
      return { tipo: p.acao, obra: p.arg as { id: string } };
    case "iniciarLimiteLeitura":
    case "iniciarCronometroPausa":
      return { tipo: p.acao, minutos: p.arg };
    case "acrescentarLimiteLeitura":
    case "acrescentarCronometroPausa":
      return { tipo: p.acao, minutos: p.arg as number };
    default:
      return { tipo: p.acao } as Acao;
  }
}

describe("a máquina de estados da sessão", () => {
  it.each(vetores.maquinas.map((r) => [r.nome, r] as const))("%s", (_, r) => {
    let m: Maquina = maquinaVazia();
    const rastro = (r.passos as PassoDoRoteiro[]).map((p) => {
      const passo = aplicar(m, acaoDe(p), p.em, "u1");
      m = passo.maquina;
      return {
        retorno: passo.retorno,
        sessao: m.sessao,
        troca: m.troca?.id ?? null,
        evento: m.evento,
        aviso: passo.aviso,
      };
    });
    expect(rastro).toEqual(r.rastro);
  });
});
