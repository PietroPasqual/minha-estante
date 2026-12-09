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

// A meta rápida da sessão ("+5 nesta sessão") tem teto pelo mesmo motivo
// do cronômetro: um número absurdo vindo do armazenamento não pode virar
// uma barra que nunca enche. Mil cobre o livro de páginas e o filme de
// minutos, que são as unidades grandes do app.
export const MAXIMO_META_SESSAO = 1000;

const numeroFinito = (valor) => Number.isFinite(Number(valor));
const agoraValido = (valor) => (numeroFinito(valor) ? Number(valor) : Date.now());
// `Number(null)` é 0, e 0 é finito: sem esta guarda, "sem pausa aberta"
// (`null`) viraria "pausa aberta em 1970" e congelaria o relógio.
const instante = (valor) =>
  valor === null || valor === undefined || valor === "" || !numeroFinito(valor)
    ? null
    : Number(valor);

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

// ---------- o relógio DA SESSÃO, que só corre lendo ----------
// Os dois cronômetros são regressivos e opcionais: sem nenhum ligado, a
// tela parecia parada, e a pergunta mais simples — "há quanto tempo eu
// estou lendo?" — não tinha resposta. Este é o relógio progressivo, e ele
// é derivado como os outros: nada conta, tudo se subtrai.
//
// Ele corre só no estado "lendo". Pausar a sessão e fazer intervalo não
// são leitura, e contá-los faria o ritmo do fim ("≈ 6 min por capítulo")
// mentir na proporção do café.
//
// Os dois campos que ele usa são OPCIONAIS, e é isso que mantém a
// `versao: 1`: uma sessão gravada antes deles não tem pausa registrada e
// conta desde `criadaEm` — exatamente o que ela teria mostrado.
//   `tempoPausadoMs`   o total das pausas já encerradas;
//   `pausadaSessaoEm`  o instante em que a pausa em curso começou (ou null).
export function decorridoDaSessao(sessao, agora = Date.now()) {
  const inicio = instante(sessao?.criadaEm);
  if (inicio === null) return 0;
  const pausaAberta = instante(sessao.pausadaSessaoEm);
  const ate = pausaAberta === null ? agoraValido(agora) : Math.min(agoraValido(agora), pausaAberta);
  return Math.max(0, ate - inicio - Math.max(0, Number(sessao.tempoPausadoMs) || 0));
}

// ---------- toda troca de estado passa por aqui ----------
// Sair de "lendo" abre uma pausa; voltar a ele a fecha, somando o tempo
// parado. Entre dois estados parados (pausado ⇄ intervalo) a pausa é a
// mesma e continua aberta — trocar de "pausado" para "intervalo" não é
// voltar a ler.
//
// Um lugar só porque são seis ações que mudam o estado da sessão, e uma
// que esquecesse de fechar a pausa deixaria o relógio congelado para
// sempre.
export function mudarEstadoDaSessao(sessao, estado, agora = Date.now()) {
  const instanteAgora = agoraValido(agora);
  const lendoAntes = sessao.estado === "lendo";
  const lendoDepois = estado === "lendo";
  if (lendoAntes === lendoDepois) return { ...sessao, estado };
  if (lendoAntes) return { ...sessao, estado, pausadaSessaoEm: instanteAgora };
  const inicioDaPausa = instante(sessao.pausadaSessaoEm);
  const pausa = inicioDaPausa === null ? 0 : Math.max(0, instanteAgora - inicioDaPausa);
  return {
    ...sessao,
    estado,
    tempoPausadoMs: Math.max(0, Number(sessao.tempoPausadoMs) || 0) + pausa,
    pausadaSessaoEm: null,
  };
}

// ---------- "retomar" a sessão de ontem é retomar, e não recontar ----------
// A sessão de mais de 24h volta perguntando (ver SESSAO_ANTIGA_MS). Quem
// responde "Retomar" continua de onde parou — e onde parou é a última
// gravação. Sem este desconto, a sessão que ficou "lendo" de um dia para
// o outro voltaria com 30 horas no relógio e um ritmo de 300 min por
// capítulo. Sessão parada não tem o que descontar: a pausa aberta já
// cobre a ausência.
export function descontarAusencia(sessao, agora = Date.now()) {
  if (!sessao || sessao.estado !== "lendo") return sessao;
  const desde = instante(sessao.atualizadaEm);
  if (desde === null) return sessao;
  return {
    ...sessao,
    tempoPausadoMs:
      Math.max(0, Number(sessao.tempoPausadoMs) || 0) + Math.max(0, agoraValido(agora) - desde),
  };
}

// ---------- de onde a obra partiu nesta sessão ----------
// "+5 cap. nesta sessão" e o "cap. 29 → cap. 34" do recibo são a mesma
// conta: o capítulo de agora menos o de quando a obra entrou na sessão.
// Guardá-lo na sessão é o que faz a conta sobreviver à recarga da página.
//
// Obra ainda sem capítulo (`chapter` vazio) parte do zero, que é o que a
// tela mostra e de onde o "+" conta. Capítulo que não é número não deixa
// ponto de partida — e trocar de obra sempre apaga o da anterior, que
// deixaria a conta da nova errada.
export function pendurarObra(sessao, obra) {
  const { capituloInicial: _anterior, ...resto } = sessao;
  const capitulo = obra?.chapter == null || obra.chapter === "" ? 0 : Number(obra.chapter);
  const comObra = { ...resto, obraId: String(obra.id) };
  return Number.isFinite(capitulo) && capitulo >= 0
    ? { ...comObra, capituloInicial: capitulo }
    : comObra;
}

// A meta rápida é um número inteiro de unidades (capítulos, páginas,
// minutos). Fora disso não há meta: `null`.
export function metaSessaoValida(valor) {
  if (valor === null || valor === undefined || valor === "") return null;
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1 && n <= MAXIMO_META_SESSAO ? n : null;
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
    ...camposOpcionais(valor),
    limiteLeitura: validarTimer(valor.limiteLeitura),
    cronometroPausa: validarTimer(valor.cronometroPausa),
  };
}

// ---------- os campos que vieram depois ----------
// O relógio da sessão, a meta e o capítulo de partida são opcionais: a
// sessão gravada antes deles não os tem, e continua valendo sem eles. O
// que se confere é o campo que EXISTE — estragado, ele sai sozinho, e a
// sessão fica como se ele nunca tivesse sido gravado. A regra do resto da
// validação vale aqui também: perder a sessão por um campo seria pior do
// que perder o campo.
function camposOpcionais(valor) {
  const sessao = { ...valor };
  const tem = (campo) => sessao[campo] !== undefined;
  // Número de verdade e não negativo, ou o campo sai. `instante` primeiro
  // porque `null >= 0` é verdade em JavaScript: a comparação sozinha
  // deixaria um campo nulo passar por zero.
  const naoNegativo = (campo) => {
    const n = instante(sessao[campo]);
    if (n !== null && n >= 0) sessao[campo] = n;
    else delete sessao[campo];
  };

  if (tem("tempoPausadoMs")) naoNegativo("tempoPausadoMs");
  if (tem("capituloInicial")) naoNegativo("capituloInicial");
  if (tem("metaSessao") && sessao.metaSessao !== null) {
    const meta = metaSessaoValida(sessao.metaSessao);
    if (meta === null) delete sessao.metaSessao;
    else sessao.metaSessao = meta;
  }

  // A pausa aberta não começa antes da sessão nem depois da última
  // gravação — abrir a pausa É uma gravação. Sessão lendo não tem pausa
  // aberta: o relógio dela ficaria parado com a leitura correndo.
  const aberta = instante(sessao.pausadaSessaoEm);
  if (sessao.estado === "lendo") {
    if (tem("pausadaSessaoEm")) sessao.pausadaSessaoEm = null;
  } else if (aberta !== null) {
    sessao.pausadaSessaoEm = Math.min(
      Number(sessao.atualizadaEm),
      Math.max(Number(sessao.criadaEm), aberta)
    );
  } else {
    // Parada sem o instante da pausa: a sessão foi gravada antes de o
    // relógio existir, ou o campo estragou. A pausa começou no máximo na
    // última gravação, e é lá que o relógio para — contá-la como leitura
    // faria o relógio correr com a sessão pausada.
    sessao.pausadaSessaoEm = Number(sessao.atualizadaEm);
  }
  return sessao;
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
