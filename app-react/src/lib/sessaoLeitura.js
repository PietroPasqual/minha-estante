import { escreverJson, lerJson, remover } from "./armazenamento";

export const CHAVE_SESSAO_LEITURA = "estante:sessao-leitura:v1";
export const CHAVE_PAINEL_SESSAO = "estante:painel-sessao:v1";
export const CHAVE_SOM_SESSAO = "estante:som-sessao:v1";

export const ESTADOS_TIMER = ["inativo", "em_andamento", "pausado", "finalizado", "cancelado"];
export const MAXIMO_MINUTOS_TIMER = 12 * 60;
export const SESSAO_ANTIGA_MS = 24 * 60 * 60 * 1000;
export const SESSAO_DESCARTAVEL_MS = 7 * 24 * 60 * 60 * 1000;

const numeroFinito = (valor) => Number.isFinite(Number(valor));
const agoraValido = (valor) => (numeroFinito(valor) ? Number(valor) : Date.now());

export const timerInativo = () => ({
  estado: "inativo",
  duracaoMs: 0,
  startedAt: null,
  pausedAt: null,
  endsAt: null,
  restantePausadoMs: null,
});

export function criarTimer(minutos, agora = Date.now()) {
  const quantidade = Number(minutos);
  if (!numeroFinito(quantidade) || quantidade <= 0 || quantidade > MAXIMO_MINUTOS_TIMER) {
    return null;
  }
  const inicio = agoraValido(agora);
  const duracaoMs = Math.round(quantidade * 60 * 1000);
  return {
    estado: "em_andamento",
    duracaoMs,
    startedAt: inicio,
    pausedAt: null,
    endsAt: inicio + duracaoMs,
    restantePausadoMs: null,
  };
}

export function restanteDoTimer(timer, agora = Date.now()) {
  if (!timer || !ESTADOS_TIMER.includes(timer.estado)) return 0;
  if (timer.estado === "pausado") return Math.max(0, Number(timer.restantePausadoMs) || 0);
  if (timer.estado !== "em_andamento") return 0;
  return Math.max(0, (Number(timer.endsAt) || 0) - agoraValido(agora));
}

export function reconciliarTimer(timer, agora = Date.now()) {
  if (!timer || timer.estado !== "em_andamento" || restanteDoTimer(timer, agora) > 0) return timer;
  return {
    ...timer,
    estado: "finalizado",
    pausedAt: null,
    endsAt: agoraValido(agora),
    restantePausadoMs: 0,
  };
}

export function pausarTimer(timer, agora = Date.now()) {
  if (!timer || timer.estado !== "em_andamento") return timer;
  const instante = agoraValido(agora);
  return {
    ...timer,
    estado: "pausado",
    pausedAt: instante,
    restantePausadoMs: restanteDoTimer(timer, instante),
    endsAt: null,
  };
}

export function retomarTimer(timer, agora = Date.now()) {
  if (!timer || timer.estado !== "pausado") return timer;
  const instante = agoraValido(agora);
  const restante = Math.max(0, Number(timer.restantePausadoMs) || 0);
  if (!restante) return { ...timer, estado: "finalizado", endsAt: instante };
  return {
    ...timer,
    estado: "em_andamento",
    startedAt: instante,
    pausedAt: null,
    endsAt: instante + restante,
    restantePausadoMs: null,
  };
}

export function acrescentarAoTimer(timer, minutos, agora = Date.now()) {
  const acrescimo = Number(minutos) * 60 * 1000;
  if (!timer || !numeroFinito(acrescimo) || acrescimo <= 0) return timer;
  if (Number(timer.duracaoMs || 0) + acrescimo > MAXIMO_MINUTOS_TIMER * 60 * 1000) {
    return timer;
  }
  const instante = agoraValido(agora);
  if (timer.estado === "em_andamento") {
    return {
      ...timer,
      duracaoMs: Number(timer.duracaoMs || 0) + acrescimo,
      endsAt: Math.max(instante, Number(timer.endsAt) || instante) + acrescimo,
    };
  }
  if (timer.estado === "pausado") {
    return {
      ...timer,
      duracaoMs: Number(timer.duracaoMs || 0) + acrescimo,
      restantePausadoMs: Number(timer.restantePausadoMs || 0) + acrescimo,
    };
  }
  if (timer.estado === "finalizado") return criarTimer(minutos, instante);
  return timer;
}

export const cancelarTimer = (timer) =>
  timer
    ? { ...timer, estado: "cancelado", endsAt: null, pausedAt: null, restantePausadoMs: 0 }
    : timerInativo();

export function formatarDuracao(ms) {
  const segundos = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const resto = segundos % 60;
  return horas
    ? `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}:${String(resto).padStart(2, "0")}`
    : `${String(minutos).padStart(2, "0")}:${String(resto).padStart(2, "0")}`;
}

export function criarSessaoLeitura(obraId, agora = Date.now(), usuarioId = null) {
  const instante = agoraValido(agora);
  return {
    versao: 1,
    obraId: String(obraId),
    usuarioId: usuarioId ? String(usuarioId) : null,
    estado: "lendo",
    criadaEm: instante,
    atualizadaEm: instante,
    limiteLeitura: timerInativo(),
    cronometroPausa: timerInativo(),
  };
}

export function validarSessaoLeitura(valor, agora = Date.now()) {
  if (!valor || valor.versao !== 1 || typeof valor.obraId !== "string") return null;
  if (valor.usuarioId !== null && valor.usuarioId !== undefined && typeof valor.usuarioId !== "string") {
    return null;
  }
  if (!["lendo", "pausado", "intervalo"].includes(valor.estado)) return null;
  if (!numeroFinito(valor.criadaEm) || !numeroFinito(valor.atualizadaEm)) return null;
  const idade = agoraValido(agora) - Number(valor.atualizadaEm);
  if (idade < 0 || idade > SESSAO_DESCARTAVEL_MS) return null;

  const validarTimer = (timer) => {
    if (!timer || !ESTADOS_TIMER.includes(timer.estado)) return timerInativo();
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
    return reconciliarTimer({ ...timer }, agora);
  };

  return {
    ...valor,
    limiteLeitura: validarTimer(valor.limiteLeitura),
    cronometroPausa: validarTimer(valor.cronometroPausa),
  };
}

export function restaurarSessaoLeitura(agora = Date.now()) {
  const bruta = lerJson(CHAVE_SESSAO_LEITURA, null);
  const sessao = validarSessaoLeitura(bruta, agora);
  if (!sessao) {
    if (bruta) remover(CHAVE_SESSAO_LEITURA);
    return { sessao: null, antiga: false };
  }
  return {
    sessao,
    antiga: agoraValido(agora) - Number(sessao.atualizadaEm) > SESSAO_ANTIGA_MS,
  };
}

export function persistirSessaoLeitura(sessao) {
  if (!sessao) {
    remover(CHAVE_SESSAO_LEITURA);
    return;
  }
  escreverJson(CHAVE_SESSAO_LEITURA, sessao);
}

export function lerPainelSessao() {
  const valor = lerJson(CHAVE_PAINEL_SESSAO, null);
  if (!valor || typeof valor !== "object") return { x: null, y: null, minimizado: false };
  return {
    x: numeroFinito(valor.x) ? Number(valor.x) : null,
    y: numeroFinito(valor.y) ? Number(valor.y) : null,
    minimizado: Boolean(valor.minimizado),
  };
}

export const persistirPainelSessao = (painel) => escreverJson(CHAVE_PAINEL_SESSAO, painel);
