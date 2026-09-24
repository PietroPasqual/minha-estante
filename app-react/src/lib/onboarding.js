import { escreverJson, lerJson } from "./armazenamento";

const chave = (userId) => `onboarding:${userId}`;

export function lerOnboarding(userId) {
  if (!userId) return {};
  return lerJson(chave(userId), {});
}

export function gravarOnboarding(userId, mudanca) {
  const proximo = { ...lerOnboarding(userId), ...mudanca };
  escreverJson(chave(userId), proximo);
  return proximo;
}

export const onboardingEncerrado = (userId) => Boolean(lerOnboarding(userId).encerrado);
export const onboardingIniciado = (userId) => Boolean(lerOnboarding(userId).iniciado);

export function passosDoOnboarding({ obras = [], metaEscolhida = false, instalado = false } = {}) {
  const temObra = obras.length > 0;
  const marcouProgresso = obras.some((obra) => Number(obra.chapter) > 0);
  return {
    acervo: temObra,
    meta: Boolean(metaEscolhida),
    progresso: marcouProgresso,
    instalacao: Boolean(instalado),
  };
}
