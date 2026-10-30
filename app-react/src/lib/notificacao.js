// ---------- Notificações de capítulo novo ----------
// Duas camadas:
// 1. Local — funciona já, sem servidor: quando o app confere e acha
//    novidade, mostra uma notificação do sistema.
// 2. Push de verdade (app fechado) — precisa da Edge Function e da
//    tabela de inscrições que estão em /supabase. Veja o README.

import { diaLocal } from "./datas";
import { escrever, ler, remover } from "./armazenamento";

export const suportaNotificacao = () => typeof window !== "undefined" && "Notification" in window;

export const permissaoAtual = () =>
  suportaNotificacao() ? Notification.permission : "unsupported";

export async function pedirPermissao() {
  if (!suportaNotificacao()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch (e) {
    return "denied";
  }
}

// Mostra a notificação pelo Service Worker quando possível (assim ela
// aparece mesmo com a aba em segundo plano); senão, direto.
export async function avisarNovidades(novidades, obras) {
  if (permissaoAtual() !== "granted" || avisosPausados()) return false;

  const ids = Object.keys(novidades);
  if (!ids.length) return false;

  const nomeDe = (id) => {
    const o = obras.find((x) => x.id === id);
    return o ? o.name : "uma obra";
  };

  const titulo =
    ids.length === 1
      ? `Capítulo novo de ${nomeDe(ids[0])}`
      : `${ids.length} obras com capítulos novos`;

  const corpo =
    ids.length === 1
      ? `${novidades[ids[0]]} capítulo(s) desde a última vez.`
      : ids
          .slice(0, 3)
          .map((id) => `${nomeDe(id)} (+${novidades[id]})`)
          .join(", ") + (ids.length > 3 ? "…" : "");

  const opcoes = {
    body: corpo,
    tag: "capitulos-novos",
    badge: "/icon-192.png",
    icon: "/icon-192.png",
  };

  return mostrar(titulo, opcoes);
}

async function mostrar(titulo, opcoes) {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg) {
      await reg.showNotification(titulo, opcoes);
      return true;
    }
  } catch (e) {
    /* cai para a notificação simples */
  }

  try {
    new Notification(titulo, opcoes);
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- pausar sem revogar a permissão ----------
// O navegador não deixa o site devolver a permissão: depois de "Permitir",
// desligar era só pelas configurações do navegador, que ninguém acha. A
// pausa é do app — este aparelho para de mostrar o aviso local, e o
// AvisosCard apaga a inscrição de push dele no banco. Por aparelho, como
// a própria permissão.
const CHAVE_PAUSA = "avisos:pausados";
export const avisosPausados = () => ler(CHAVE_PAUSA) === "1";
/** @param {boolean} pausar */
export const pausarAvisos = (pausar) =>
  pausar ? escrever(CHAVE_PAUSA, "1") : remover(CHAVE_PAUSA);

// O aviso de teste é LOCAL: prova que este aparelho mostra a
// notificação, que é o que costuma falhar (modo silencioso, permissão do
// sistema). Testar o push do servidor pediria uma função nova lá.
export const avisoDeTeste = () =>
  mostrar("Aviso de teste", {
    body: "É assim que o capítulo novo vai chegar.",
    tag: "aviso-de-teste",
    badge: "/icon-192.png",
    icon: "/icon-192.png",
  });

// O endereço da inscrição de push DESTE aparelho, para apagar só a dele.
export async function endpointDestaInscricao() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    const sub = await reg?.pushManager?.getSubscription();
    return sub ? sub.endpoint : null;
  } catch {
    return null;
  }
}

// Confere no máximo uma vez por dia, para não gastar as APIs à toa.
const CHAVE_DIA = "novidades:ultima-conferida";

export function jaConferiuHoje() {
  return ler(CHAVE_DIA) === diaLocal();
}

export function marcarConferidaHoje() {
  escrever(CHAVE_DIA, diaLocal());
}

// ---------- Inscrição no push (app fechado) ----------
// Só funciona depois de configurar a Edge Function — veja /supabase.
const CHAVE_PUBLICA = import.meta.env?.VITE_VAPID_PUBLIC_KEY || "";

export const pushConfigurado = () => Boolean(CHAVE_PUBLICA);

const base64ParaBytes = (base64) => {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + pad).replace(/-/g, "+").replace(/_/g, "/");
  const cru = atob(b64);
  return Uint8Array.from([...cru].map((c) => c.charCodeAt(0)));
};

// Cria a inscrição no navegador e devolve os dados para guardar no banco.
export async function inscreverPush() {
  if (!pushConfigurado()) throw new Error("Push ainda não configurado neste site.");
  const reg = await navigator.serviceWorker.ready;

  const existente = await reg.pushManager.getSubscription();
  const inscricao =
    existente ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64ParaBytes(CHAVE_PUBLICA),
    }));

  const j = inscricao.toJSON();
  return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth };
}
