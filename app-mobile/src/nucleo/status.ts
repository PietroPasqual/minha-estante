// ---------- o status ao lado do nome (Passo 16o, ADR 0069) ----------
// O `lib/status.js` do site: uma frase curta com um emoji e um prazo, e
// ela some sozinha quando o prazo acaba. Os CHECKs do banco: o texto tem
// de 1 a 60 caracteres numa linha só, o emoji não tem letra, número nem
// espaço, e o prazo é de no máximo 7 dias (ou nenhum: "para sempre").
//
// No app, o emoji é escolhido entre os sugeridos, e não digitado: contar
// grafemas pede o `Intl.Segmenter`, que o Hermes não garante.
export const LIMITE_DO_STATUS = 60;

export const EMOJIS_SUGERIDOS = ["📖", "🎬", "🎧", "😴", "🔥", "☕", "✈️", "🎮"] as const;

const MARGEM_MS = 60 * 60 * 1000;

export type Prazo = { id: string; nome: string; calcular: (agora?: Date) => string | null };

export const PRAZOS: readonly Prazo[] = [
  {
    id: "hoje",
    nome: "Hoje",
    calcular: (agora = new Date()) => {
      const d = new Date(agora);
      d.setHours(23, 59, 59, 999);
      return (d <= agora ? new Date(agora.getTime() + MARGEM_MS) : d).toISOString();
    },
  },
  {
    id: "4h",
    nome: "4 horas",
    calcular: (agora = new Date()) => new Date(agora.getTime() + 4 * 3600e3).toISOString(),
  },
  {
    id: "3d",
    nome: "3 dias",
    calcular: (agora = new Date()) => new Date(agora.getTime() + 3 * 864e5).toISOString(),
  },
  {
    // Uma hora a menos que sete dias: o CHECK do banco compara com o
    // relógio DELE, e um relógio de aparelho adiantado passaria do limite.
    id: "1s",
    nome: "1 semana",
    calcular: (agora = new Date()) =>
      new Date(agora.getTime() + 7 * 864e5 - MARGEM_MS).toISOString(),
  },
  { id: "sempre", nome: "Para sempre", calcular: () => null },
];

export const prazoPorId = (id: string): Prazo | null => PRAZOS.find((p) => p.id === id) ?? null;

// O que desenhar, ou `null`: o banco tira o vencido da consulta, mas a
// tela aberta desde antes do prazo continuaria mostrando.
export function statusEmUso(
  de: { emoji: string | null; texto: string | null; expiraEm: string | null } | null,
  agora: Date = new Date()
): { emoji: string | null; texto: string | null } | null {
  if (!de) return null;
  if (de.expiraEm !== null) {
    const quando = Date.parse(de.expiraEm);
    if (Number.isNaN(quando) || quando <= agora.getTime()) return null;
  }
  return de.emoji || de.texto ? { emoji: de.emoji, texto: de.texto } : null;
}

// Conta em `length`, como o `length()` do Postgres conta o que o CHECK
// mede: contar diferente deixaria passar um texto que o banco recusa.
export function textoDoStatusValido(valor: string): boolean {
  if (!valor.trim()) return false;
  if (/[\n\r]/.test(valor)) return false;
  return valor.length <= LIMITE_DO_STATUS;
}

// O botão rápido, a partir da obra em "Lendo agora".
export function sugestaoDaObra(
  obra: { name?: string | null } | null
): { emoji: string; texto: string } | null {
  const nome = obra?.name?.trim();
  if (!nome) return null;
  const frase = `lendo ${nome}`;
  return {
    emoji: "📖",
    texto: frase.length <= LIMITE_DO_STATUS ? frase : `${frase.slice(0, LIMITE_DO_STATUS - 1)}…`,
  };
}

// "some às 18:00", "some em 05/12, 18:00" ou "não expira".
export function quandoVence(expiraEm: string | null, agora: Date = new Date()): string {
  if (!expiraEm) return "não expira";
  const d = new Date(expiraEm);
  const dois = (n: number) => String(n).padStart(2, "0");
  const hora = `${dois(d.getHours())}:${dois(d.getMinutes())}`;
  if (d.toDateString() === agora.toDateString()) return `some às ${hora}`;
  return `some em ${dois(d.getDate())}/${dois(d.getMonth() + 1)}, ${hora}`;
}
