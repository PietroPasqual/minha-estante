// ---------- a foto que subiu e não chegou ao perfil ----------
// A troca de foto são dois passos em dois sistemas: o arquivo sobe para o
// Storage, e só depois a URL é gravada em `perfis` (ver avatarService).
// Entre um e outro a página pode ir embora — e no Android isso
// aconteceu de verdade, em 24/09/2026: o Chrome recarregou a aba logo
// depois do envio, três vezes seguidas. As três fotos ficaram no balde,
// e o perfil continuou sem foto nenhuma.
//
// A anotação é o fio entre os dois passos: escrita ANTES de enviar,
// apagada quando o perfil aceita (ou recusa) a foto. Se a página cair no
// meio, a próxima abertura do app acha a anotação e termina o serviço —
// ver `retomarAvatarPendente` em avatarService.js.
//
// ---------- por que no aparelho, e com prazo ----------
// É o mesmo aparelho que caiu que vai reabrir o app, e em segundos. O
// prazo existe para uma anotação esquecida (aba fechada no meio, conta
// trocada) não ressuscitar uma foto dias depois, quando a pessoa já
// escolheu outra coisa.
//
// Toda leitura e escrita vai num `try`: o armazenamento pode estar
// bloqueado (aba anônima, cookies barrados), e a foto não pode deixar de
// ser trocada por causa de um lembrete.

const CHAVE = "estanty:avatar-pendente";
export const VALIDADE_MS = 15 * 60 * 1000;

// ---------- o `localStorage` é lido DENTRO do `try` ----------
// Com cookies barrados, o Chrome lança já no ACESSO a
// `window.localStorage` — antes de qualquer `getItem`. Como valor
// padrão de parâmetro, esse acesso acontecia fora do `try`, e a exceção
// derrubava a troca de foto antes mesmo do envio (apontado na revisão
// do PR #314). Resolvido aqui, ele cai no `catch` de quem chamou.
/** @param {Storage|undefined} armazem */
const local = (armazem) => armazem ?? globalThis.localStorage;

/**
 * @param {{ userId: string, caminho: string, url: string }} pendente
 * @param {{ agora?: number, armazem?: Storage }} [opcoes]
 */
export function anotarAvatarPendente(
  { userId, caminho, url },
  { agora = Date.now(), armazem } = {}
) {
  try {
    local(armazem).setItem(CHAVE, JSON.stringify({ userId, caminho, url, em: agora }));
  } catch {
    /* sem armazenamento, sem rede de segurança — a troca segue igual */
  }
}

/**
 * A anotação desta conta, se ainda vale. Anotação vencida, de outra conta
 * ou ilegível é apagada aqui mesmo: ela não serve para mais ninguém.
 *
 * @param {string} userId
 * @param {{ agora?: number, armazem?: Storage }} [opcoes]
 * @returns {{ caminho: string, url: string } | null}
 */
export function lerAvatarPendente(userId, { agora = Date.now(), armazem } = {}) {
  let bruto;
  try {
    bruto = local(armazem).getItem(CHAVE);
  } catch {
    return null;
  }
  if (!bruto) return null;
  let p;
  try {
    p = JSON.parse(bruto);
  } catch {
    p = null;
  }
  const valida =
    p &&
    p.userId === userId &&
    typeof p.caminho === "string" &&
    typeof p.url === "string" &&
    // a pasta é a da própria conta: é a única que ela pode ter enviado
    p.caminho.startsWith(`${userId}/`) &&
    typeof p.em === "number" &&
    agora - p.em >= 0 &&
    agora - p.em < VALIDADE_MS;
  if (!valida) {
    // de OUTRA conta não se apaga: ela pode estar esperando essa pessoa
    // voltar a entrar neste aparelho, dentro do prazo
    if (!p || p.userId === userId || !(agora - p.em < VALIDADE_MS))
      esquecerAvatarPendente({ armazem });
    return null;
  }
  return { caminho: p.caminho, url: p.url };
}

/** @param {{ armazem?: Storage }} [opcoes] */
export function esquecerAvatarPendente({ armazem } = {}) {
  try {
    local(armazem).removeItem(CHAVE);
  } catch {
    /* nada a fazer */
  }
}
