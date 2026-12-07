import { conquistaPorId, progressoDe, type Stats } from "@/nucleo/conquistas";
import { melhorStreak, type Leitura } from "@/nucleo/streak";
import { MOLDURAS, PALETA } from "@/recursos/molduras/pacote";

// ---------- quais molduras a pessoa pode usar (Passo 16o, ADR 0069) ----------
// As regras do `lib/molduras.js` do site, sobre o catálogo que o gerador
// copia de lá (`pacote.ts`): uma conquista, uma sequência de dias de
// leitura ou só de presente (`molduras_cedidas`). O banco não confere
// nada disso — só se o id existe —, então a conferência é esta.
//
// ---------- a diferença do aparelho ----------
// O aparelho guarda 182 dias de leitura (ADR 0039); o site, a história
// inteira. Uma sequência de 100 dias de um ano atrás o app não enxerga.
// Por isso a moldura que JÁ está guardada conta como liberada: quem a
// escolheu no site não a perde por abrir o app.
export type Moldura = (typeof MOLDURAS)[number];

export type ContextoDaMoldura = {
  stats: Stats | null;
  leituras: readonly Leitura[];
  cedidas: readonly string[];
  guardada: string | null;
};

// ---------- as abertas no app (Passo 16ab) ----------
// O dono pediu a Soneca (a da Kuromi) e a Orelhas (a do gato) abertas no
// app: sempre na grade e sempre liberadas, sem presente nem conquista. O
// banco aceita qualquer id que exista, então basta a conferência daqui.
// No site, as regras seguem as de lá.
export const ABERTAS_NO_APP: ReadonlySet<string> = new Set(["soneca", "orelhas"]);

export function molduraLiberada(m: Moldura, ctx: ContextoDaMoldura): boolean {
  if (ABERTAS_NO_APP.has(m.id)) return true;
  if (ctx.guardada === m.id) return true;
  if (ctx.cedidas.includes(m.id)) return true;
  const { conquista, streak, cortesia } = m.requisito;
  if (cortesia) return false;
  if (conquista) {
    const c = conquistaPorId(conquista);
    return Boolean(c && ctx.stats && c.test(ctx.stats));
  }
  if (streak) return melhorStreak(ctx.leituras) >= streak;
  return false;
}

// As de presente só aparecem para quem as ganhou: trancada, seria convite
// para algo que não há como conquistar.
export const moldurasNaGrade = (cedidas: readonly string[], guardada: string | null) =>
  MOLDURAS.filter(
    (m) =>
      !m.requisito.cortesia ||
      ABERTAS_NO_APP.has(m.id) ||
      cedidas.includes(m.id) ||
      guardada === m.id
  );

export function progressoDaMoldura(
  m: Moldura,
  ctx: Pick<ContextoDaMoldura, "stats" | "leituras">
): { atual: number; alvo: number } | null {
  const { conquista, streak } = m.requisito;
  if (streak) return { atual: Math.min(melhorStreak(ctx.leituras), streak), alvo: streak };
  const c = conquistaPorId(conquista);
  const p = c && ctx.stats ? progressoDe(c, ctx.stats) : null;
  return p ? { atual: p.atual, alvo: p.alvo } : null;
}

// A frase de como se ganha sai da própria conquista: duas redações da
// mesma exigência divergiriam.
export function requisitoEmTexto(m: Moldura): string {
  const { conquista, streak, cortesia } = m.requisito;
  if (cortesia) return "Só de presente";
  if (streak) return `${streak} dias seguidos de leitura`;
  const c = conquistaPorId(conquista);
  return c ? `${c.nome}: ${c.desc}` : "Requisito indisponível";
}

export const molduraPorId = (id: string | null | undefined): Moldura | null =>
  MOLDURAS.find((m) => m.id === id) ?? null;

// A paleta do site, na ordem dele, com o nome que a pessoa lê.
export const CORES = Object.entries(PALETA).map(([id, c]) => ({ id, ...c }));
