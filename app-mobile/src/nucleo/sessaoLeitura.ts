// ---------- a sessão de leitura: tempo derivado de instantes ----------
// Porte de `app-react/src/lib/sessaoLeitura.js` (as funções de tempo) e de
// `app-react/src/store/sessaoLeituraSlice.js` (a máquina de estados),
// conferido contra a web passo a passo em vetores/cronometro.json, que o
// gerador produz dirigindo o slice REAL com um relógio de mentira (ADR 0007).
//
// Nada é decrementado. Guardam-se INSTANTES — `startedAt`, `pausedAt`,
// `endsAt` — e o restante é sempre uma subtração feita na hora de mostrar.
// É o que mantém o número certo com a tela bloqueada, depois de o sistema
// matar o app e depois de reiniciar o aparelho: não há timer JS que precise
// ter rodado. O tique de 1 s da tela existe só para redesenhar.
//
// Toda função recebe `agora`: é o que as deixa puras e o que deixa o teste
// pular seis horas sem esperar seis horas.

export const MAXIMO_MINUTOS_TIMER = 12 * 60;
export const SESSAO_ANTIGA_MS = 24 * 60 * 60 * 1000;
export const SESSAO_DESCARTAVEL_MS = 7 * 24 * 60 * 60 * 1000;

export const ESTADOS_TIMER = [
  "inativo",
  "em_andamento",
  "pausado",
  "finalizado",
  "cancelado",
] as const;
export type EstadoDoTimer = (typeof ESTADOS_TIMER)[number];

export type Timer = {
  estado: EstadoDoTimer;
  duracaoMs: number;
  startedAt: number | null;
  pausedAt: number | null;
  endsAt: number | null;
  restantePausadoMs: number | null;
};

export type EstadoDaSessao = "lendo" | "pausado" | "intervalo";

export type Sessao = {
  versao: 1;
  obraId: string | null;
  usuarioId: string | null;
  estado: EstadoDaSessao;
  criadaEm: number;
  atualizadaEm: number;
  limiteLeitura: Timer;
  cronometroPausa: Timer;
};

const numeroFinito = (valor: unknown): boolean => Number.isFinite(Number(valor));
const n = (valor: unknown): number => Number(valor) || 0;

export const timerInativo = (): Timer => ({
  estado: "inativo",
  duracaoMs: 0,
  startedAt: null,
  pausedAt: null,
  endsAt: null,
  restantePausadoMs: null,
});

export function criarTimer(minutos: unknown, agora: number): Timer | null {
  const quantidade = Number(minutos);
  if (!numeroFinito(quantidade) || quantidade <= 0 || quantidade > MAXIMO_MINUTOS_TIMER) {
    return null;
  }
  const duracaoMs = Math.round(quantidade * 60 * 1000);
  return {
    estado: "em_andamento",
    duracaoMs,
    startedAt: agora,
    pausedAt: null,
    endsAt: agora + duracaoMs,
    restantePausadoMs: null,
  };
}

export function restanteDoTimer(timer: Timer | null, agora: number): number {
  if (!timer || !ESTADOS_TIMER.includes(timer.estado)) return 0;
  if (timer.estado === "pausado") return Math.max(0, n(timer.restantePausadoMs));
  if (timer.estado !== "em_andamento") return 0;
  return Math.max(0, n(timer.endsAt) - agora);
}

// O fim não é detectado, é CALCULADO: um cronômetro que venceu com o app
// fechado volta "finalizado" na primeira leitura.
export function reconciliarTimer(timer: Timer, agora: number): Timer {
  if (!timer || timer.estado !== "em_andamento" || restanteDoTimer(timer, agora) > 0) return timer;
  return { ...timer, estado: "finalizado", pausedAt: null, endsAt: agora, restantePausadoMs: 0 };
}

export function pausarTimer(timer: Timer, agora: number): Timer {
  if (!timer || timer.estado !== "em_andamento") return timer;
  return {
    ...timer,
    estado: "pausado",
    pausedAt: agora,
    restantePausadoMs: restanteDoTimer(timer, agora),
    endsAt: null,
  };
}

export function retomarTimer(timer: Timer, agora: number): Timer {
  if (!timer || timer.estado !== "pausado") return timer;
  const restante = Math.max(0, n(timer.restantePausadoMs));
  if (!restante) return { ...timer, estado: "finalizado", endsAt: agora };
  return {
    ...timer,
    estado: "em_andamento",
    startedAt: agora,
    pausedAt: null,
    endsAt: agora + restante,
    restantePausadoMs: null,
  };
}

export function acrescentarAoTimer(timer: Timer, minutos: number, agora: number): Timer {
  const acrescimo = Number(minutos) * 60 * 1000;
  if (!timer || !numeroFinito(acrescimo) || acrescimo <= 0) return timer;
  if (n(timer.duracaoMs) + acrescimo > MAXIMO_MINUTOS_TIMER * 60 * 1000) return timer;
  if (timer.estado === "em_andamento") {
    return {
      ...timer,
      duracaoMs: n(timer.duracaoMs) + acrescimo,
      endsAt: Math.max(agora, Number(timer.endsAt) || agora) + acrescimo,
    };
  }
  if (timer.estado === "pausado") {
    return {
      ...timer,
      duracaoMs: n(timer.duracaoMs) + acrescimo,
      restantePausadoMs: n(timer.restantePausadoMs) + acrescimo,
    };
  }
  if (timer.estado === "finalizado") return criarTimer(minutos, agora) as Timer;
  return timer;
}

export const cancelarTimer = (timer: Timer | null): Timer =>
  timer
    ? { ...timer, estado: "cancelado", endsAt: null, pausedAt: null, restantePausadoMs: 0 }
    : timerInativo();

export function formatarDuracao(ms: unknown): string {
  const segundos = Math.max(0, Math.ceil(n(ms) / 1000));
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = segundos % 60;
  const dois = (x: number) => String(x).padStart(2, "0");
  return horas
    ? `${dois(horas)}:${dois(minutos)}:${dois(resto)}`
    : `${dois(minutos)}:${dois(resto)}`;
}

// `obraId: null` é a sessão só de cronômetro: o dono pediu "pode ser só o
// timer com o tempo". A obra entra depois, de dentro da sessão.
export function criarSessaoLeitura(
  obraId: string | null,
  agora: number,
  usuarioId: string | null
): Sessao {
  return {
    versao: 1,
    obraId: obraId == null ? null : String(obraId),
    usuarioId: usuarioId ? String(usuarioId) : null,
    estado: "lendo",
    criadaEm: agora,
    atualizadaEm: agora,
    limiteLeitura: timerInativo(),
    cronometroPausa: timerInativo(),
  };
}

// ---------- o que volta do SQLite não é confiável ----------
// Forma errada descarta tudo (`null`); um campo estragado descarta só o
// cronômetro dele. Perder a sessão inteira por um `endsAt` ruim seria pior
// do que perder o cronômetro.
export function validarSessaoLeitura(valor: unknown, agora: number): Sessao | null {
  const v = valor as Record<string, unknown> | null;
  if (!v || v.versao !== 1) return null;
  if (v.obraId !== null && typeof v.obraId !== "string") return null;
  if (v.usuarioId !== null && v.usuarioId !== undefined && typeof v.usuarioId !== "string") {
    return null;
  }
  if (!["lendo", "pausado", "intervalo"].includes(v.estado as string)) return null;
  if (!numeroFinito(v.criadaEm) || !numeroFinito(v.atualizadaEm)) return null;
  const idade = agora - Number(v.atualizadaEm);
  if (idade < 0 || idade > SESSAO_DESCARTAVEL_MS) return null;

  const validarTimer = (bruto: unknown): Timer => {
    const timer = bruto as Record<string, unknown> | null;
    if (!timer || !ESTADOS_TIMER.includes(timer.estado as EstadoDoTimer)) return timerInativo();
    const campos = ["duracaoMs", "startedAt", "pausedAt", "endsAt", "restantePausadoMs"];
    for (const campo of campos) {
      if (timer[campo] !== null && !numeroFinito(timer[campo])) return timerInativo();
    }
    const duracao = Number(timer.duracaoMs);
    if (duracao < 0 || duracao > MAXIMO_MINUTOS_TIMER * 60 * 1000) return timerInativo();
    if (timer.estado === "em_andamento" && (timer.startedAt === null || timer.endsAt === null)) {
      return timerInativo();
    }
    if (
      timer.estado === "pausado" &&
      (timer.pausedAt === null || Number(timer.restantePausadoMs) < 0)
    ) {
      return timerInativo();
    }
    return reconciliarTimer({ ...(timer as Timer) }, agora);
  };

  return {
    ...(v as unknown as Sessao),
    limiteLeitura: validarTimer(v.limiteLeitura),
    cronometroPausa: validarTimer(v.cronometroPausa),
  };
}

// Passou de 24 h: volta, mas PERGUNTANDO. Passou de 7 dias: a validação já
// descartou.
export const ehAntiga = (sessao: Sessao, agora: number): boolean =>
  agora - Number(sessao.atualizadaEm) > SESSAO_ANTIGA_MS;

// ---------- a máquina de estados ----------
// Cada ação da web vira um caso deste redutor, com a mesma regra e o mesmo
// texto de aviso. `atualizadaEm` é escrito num lugar só (`gravar`), como no
// `gravarSessao` da web: é ele que mede a idade da sessão na volta.

export type ObraDaSessao = { id: string; name?: string };

export type Maquina = {
  sessao: Sessao | null;
  antiga: boolean;
  troca: ObraDaSessao | null;
  evento: "leitura" | "pausa" | null;
};

export type Acao =
  | { tipo: "abrirFoco" }
  | { tipo: "definirObraDaSessao"; obra: ObraDaSessao | null }
  | { tipo: "iniciarSessaoLeitura"; obra: ObraDaSessao | null }
  | { tipo: "confirmarTrocaSessao" }
  | { tipo: "cancelarTrocaSessao" }
  | { tipo: "encerrarSessaoLeitura" }
  | { tipo: "aceitarSessaoAntiga" }
  | { tipo: "alternarPausaSessao" }
  | { tipo: "iniciarLimiteLeitura"; minutos: unknown }
  | { tipo: "pausarLimiteLeitura" }
  | { tipo: "retomarLimiteLeitura" }
  | { tipo: "cancelarLimiteLeitura" }
  | { tipo: "acrescentarLimiteLeitura"; minutos: number }
  | { tipo: "iniciarCronometroPausa"; minutos: unknown }
  | { tipo: "pausarCronometroPausa" }
  | { tipo: "retomarCronometroPausa" }
  | { tipo: "cancelarCronometroPausa" }
  | { tipo: "acrescentarCronometroPausa"; minutos: number }
  | { tipo: "voltarParaLeitura" }
  | { tipo: "reconciliarCronometrosSessao" }
  | { tipo: "limparEventoSessao" };

export type Passo = { maquina: Maquina; retorno: boolean | null; aviso: string | null };

export const AVISO_FIM_DA_LEITURA =
  "Seu tempo de leitura terminou — você pode continuar ou fazer uma pausa.";
export const AVISO_FIM_DA_PAUSA = "A pausa terminou — volte quando estiver pronto.";

export const maquinaVazia = (): Maquina => ({
  sessao: null,
  antiga: false,
  troca: null,
  evento: null,
});

export function aplicar(m: Maquina, acao: Acao, agora: number, usuarioId: string | null): Passo {
  const s = m.sessao;
  const passo = (
    maquina: Maquina,
    retorno: boolean | null = null,
    aviso: string | null = null
  ) => ({
    maquina,
    retorno,
    aviso,
  });
  const gravar = (sessao: Sessao | null, extras: Partial<Maquina> = {}): Maquina => ({
    ...m,
    sessao: sessao ? { ...sessao, atualizadaEm: agora } : null,
    ...extras,
  });

  switch (acao.tipo) {
    case "abrirFoco":
      if (s) return passo(m);
      return passo(
        gravar(criarSessaoLeitura(null, agora, usuarioId), { antiga: false, troca: null })
      );
    case "definirObraDaSessao":
      if (!s || !acao.obra?.id) return passo(m);
      return passo(gravar({ ...s, obraId: acao.obra.id }));
    case "iniciarSessaoLeitura": {
      const obra = acao.obra;
      if (!obra?.id) return passo(m, false);
      if (s && s.obraId !== obra.id) return passo({ ...m, troca: obra }, false);
      const sessao = s || criarSessaoLeitura(obra.id, agora, usuarioId);
      return passo(gravar(sessao, { antiga: false, troca: null }), true);
    }
    case "confirmarTrocaSessao": {
      const obra = m.troca;
      if (!obra?.id) return passo(m);
      return passo(
        gravar(criarSessaoLeitura(obra.id, agora, usuarioId), { troca: null, antiga: false })
      );
    }
    case "cancelarTrocaSessao":
      return passo({ ...m, troca: null });
    case "encerrarSessaoLeitura":
      return passo(gravar(null, { antiga: false, troca: null }));
    case "aceitarSessaoAntiga":
      return passo(s ? gravar(s, { antiga: false }) : m);
    case "alternarPausaSessao": {
      if (!s || s.estado === "intervalo") return passo(m);
      const pausando = s.estado === "lendo";
      return passo(
        gravar({
          ...s,
          estado: pausando ? "pausado" : "lendo",
          limiteLeitura: pausando
            ? pausarTimer(s.limiteLeitura, agora)
            : retomarTimer(s.limiteLeitura, agora),
        })
      );
    }
    case "iniciarLimiteLeitura": {
      const timer = criarTimer(acao.minutos, agora);
      if (!s || !timer) return passo(m, false);
      return passo(gravar({ ...s, estado: "lendo", limiteLeitura: timer }), true);
    }
    case "pausarLimiteLeitura":
      return passo(s ? gravar({ ...s, limiteLeitura: pausarTimer(s.limiteLeitura, agora) }) : m);
    case "retomarLimiteLeitura":
      return passo(s ? gravar({ ...s, limiteLeitura: retomarTimer(s.limiteLeitura, agora) }) : m);
    case "cancelarLimiteLeitura":
      return passo(s ? gravar({ ...s, limiteLeitura: cancelarTimer(s.limiteLeitura) }) : m);
    case "acrescentarLimiteLeitura":
      return passo(
        s
          ? gravar({
              ...s,
              limiteLeitura: acrescentarAoTimer(s.limiteLeitura, acao.minutos, agora),
            })
          : m
      );
    case "iniciarCronometroPausa": {
      const timer = criarTimer(acao.minutos, agora);
      if (!s || !timer) return passo(m, false);
      return passo(
        gravar({
          ...s,
          estado: "intervalo",
          limiteLeitura: pausarTimer(s.limiteLeitura, agora),
          cronometroPausa: timer,
        }),
        true
      );
    }
    case "pausarCronometroPausa":
      return passo(
        s ? gravar({ ...s, cronometroPausa: pausarTimer(s.cronometroPausa, agora) }) : m
      );
    case "retomarCronometroPausa":
      return passo(
        s ? gravar({ ...s, cronometroPausa: retomarTimer(s.cronometroPausa, agora) }) : m
      );
    case "cancelarCronometroPausa":
      return passo(
        s
          ? gravar({ ...s, estado: "pausado", cronometroPausa: cancelarTimer(s.cronometroPausa) })
          : m
      );
    case "acrescentarCronometroPausa":
      return passo(
        s
          ? gravar({
              ...s,
              cronometroPausa: acrescentarAoTimer(s.cronometroPausa, acao.minutos, agora),
            })
          : m
      );
    case "voltarParaLeitura": {
      if (!s) return passo(m);
      const p = s.cronometroPausa;
      return passo(
        gravar({
          ...s,
          estado: "lendo",
          limiteLeitura: retomarTimer(s.limiteLeitura, agora),
          cronometroPausa:
            p.estado === "em_andamento" || p.estado === "pausado" ? cancelarTimer(p) : p,
        })
      );
    }
    case "reconciliarCronometrosSessao": {
      if (!s || m.antiga) return passo(m);
      const limite = reconciliarTimer(s.limiteLeitura, agora);
      const pausa = reconciliarTimer(s.cronometroPausa, agora);
      const limiteTerminou =
        s.limiteLeitura.estado === "em_andamento" && limite.estado === "finalizado";
      const pausaTerminou =
        s.cronometroPausa.estado === "em_andamento" && pausa.estado === "finalizado";
      if (!limiteTerminou && !pausaTerminou) return passo(m);
      return passo(
        gravar(
          {
            ...s,
            estado: pausaTerminou ? "pausado" : s.estado,
            limiteLeitura: limite,
            cronometroPausa: pausa,
          },
          { evento: pausaTerminou ? "pausa" : "leitura" }
        ),
        null,
        pausaTerminou ? AVISO_FIM_DA_PAUSA : AVISO_FIM_DA_LEITURA
      );
    }
    case "limparEventoSessao":
      return passo({ ...m, evento: null });
  }
}
