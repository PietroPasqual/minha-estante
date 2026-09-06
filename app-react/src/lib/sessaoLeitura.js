// ---------- Os cronômetros da sessão de leitura ----------
// Funções puras, sem React e sem loja — o mesmo desenho do `lib/rota.js`.
// Elas existem separadas porque a parte difícil daqui não é a tela: é o
// TEMPO, e tempo se testa melhor sem montar nada.
//
// ---------- por que horário absoluto, e não contagem regressiva ----------
// Um cronômetro que subtrai 1s a cada segundo mente em quatro situações
// que este app vive o tempo todo: aba em segundo plano (o navegador
// espaça os timers), tela do celular bloqueada, recarga da página e PWA
// reaberto. Em todas elas o intervalo para de disparar na cadência que
// prometeu, e o número na tela vira ficção.
//
// Aqui nada é decrementado. Guardam-se INSTANTES — `startedAt`,
// `pausedAt`, `endsAt` — e o restante é sempre uma subtração feita na
// hora de mostrar. O tique de 1s existe só para redesenhar; se ele
// falhar dez vezes, o número continua certo na décima primeira.
//
// Por isso todas as funções recebem `agora` como parâmetro em vez de
// chamarem `Date.now()` por dentro: é o que as deixa puras e o que
// permite ao teste pular seis horas sem esperar seis horas.
import { escreverJson, lerJson, remover } from "./armazenamento";

export const CHAVE_SESSAO_LEITURA = "estante:sessao-leitura:v1";
export const CHAVE_PAINEL_SESSAO = "estante:painel-sessao:v1";
export const CHAVE_SOM_SESSAO = "estante:som-sessao:v1";

export const ESTADOS_TIMER = ["inativo", "em_andamento", "pausado", "finalizado", "cancelado"];

// Teto de 12h para um cronômetro. Não é limite de bom senso: é o que
// impede um valor absurdo (digitado ou corrompido no armazenamento) de
// virar um `endsAt` em 2093, que a validação aceitaria como "em
// andamento" para sempre.
export const MAXIMO_MINUTOS_TIMER = 12 * 60;

// ---------- as duas idades de uma sessão guardada ----------
// Passou de 24h: ainda vale, mas PERGUNTA antes de voltar. Ninguém
// retoma "às cegas" a leitura de ontem; o brief chama isso de "não
// recuperar sessões excessivamente antigas sem avisar".
//
// Passou de 7 dias: some sem perguntar. A pergunta em si já não teria
// resposta útil — a pessoa não lembra daquela sessão, e o aviso viraria
// um obstáculo na abertura do app.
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

// ---------- quem descobre que o tempo acabou ----------
// Ninguém é avisado quando um `endsAt` no passado passa a ser passado: o
// tique de 1s pode não ter rodado (aba dormindo), e a recarga da página
// não dispara evento nenhum. Então o fim não é detectado, é CALCULADO —
// toda leitura reconcilia, e um cronômetro que venceu enquanto o app
// estava fechado já volta "finalizado".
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

// ---------- e a sessão pode não ter obra ----------
// Ela nasceu presa a uma: o Modo Foco só existia dentro do card, então
// sempre havia uma obra. Com a porta universal (o botão ao lado do Guia,
// o do rail) isso deixou de ser verdade, e o dono foi direto ao ponto:
// "não precisa colocar uma obra em si, pode ser só o timer com o tempo".
//
// `obraId: null` é essa sessão — cronômetro e mais nada. Quem quiser
// pendura uma obra depois, de dentro do foco; quem não quiser lê o que
// bem entender com o tempo correndo.
export function criarSessaoLeitura(obraId, agora = Date.now(), usuarioId = null) {
  const instante = agoraValido(agora);
  return {
    versao: 1,
    obraId: obraId == null ? null : String(obraId),
    usuarioId: usuarioId ? String(usuarioId) : null,
    estado: "lendo",
    criadaEm: instante,
    atualizadaEm: instante,
    limiteLeitura: timerInativo(),
    cronometroPausa: timerInativo(),
  };
}

// ---------- o que vem do armazenamento não é confiável ----------
// O localStorage é editável à mão, sobrevive a atualizações do app e
// guarda o que uma versão anterior escreveu. Ler de lá sem conferir é
// deixar a tela depender de um JSON que ninguém prometeu.
//
// A regra é devolver `null` (descarta tudo) quando a FORMA está errada,
// e `timerInativo()` (descarta só o cronômetro) quando o defeito é de um
// campo: perder a sessão inteira por causa de um `endsAt` estragado
// seria pior do que perder o cronômetro dela.
export function validarSessaoLeitura(valor, agora = Date.now()) {
  // `obraId` pode ser `null` (sessão só de cronômetro) ou texto. O que
  // não pode é ser outra coisa — número, objeto, o que uma versão
  // anterior ou uma edição à mão deixaram no armazenamento.
  if (!valor || valor.versao !== 1) return null;
  if (valor.obraId !== null && typeof valor.obraId !== "string") return null;
  if (
    valor.usuarioId !== null &&
    valor.usuarioId !== undefined &&
    typeof valor.usuarioId !== "string"
  ) {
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
