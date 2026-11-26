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

// ---------- um "comece por aqui" de cada vez ----------
// Na primeira visita o Guia nasce aberto (ver `guiaAberto` no uiSlice) e,
// numa conta nova, o onboarding também aparece — a estante está vazia.
// Os dois juntos eram dois modais empilhados, cada um com seu "comece
// por aqui". O onboarding é o que pede AÇÃO (trazer a primeira obra), e
// por isso tem a vez; o Guia é consulta, e espera.
//
// Esperar é não aparecer nesta visita SEM gravar que foi visto: ele
// volta sozinho na próxima, quando o onboarding já saiu de cena. E
// enquanto a estante carrega não dá para saber se o onboarding virá, então
// o Guia da primeira visita também espera a carga.
//
// Só vale para o Guia que abriu SOZINHO. O que a pessoa abre pelo botão
// já gravou a chave na primeira montagem e nunca cai aqui.
export function guiaEspera({ primeiraVisita, carregando, onboardingNaTela }) {
  return primeiraVisita && (carregando || onboardingNaTela);
}
