import {
  CONQUISTAS,
  SO_PELA_WEB,
  conquistaPorId,
  idsDesbloqueados,
  type Stats,
} from "@/nucleo/conquistas";

// ---------- o nível, o título e as insígnias (Passo 12c, ADR 0039) ----------
// Porte de `lib/nivel.js`, `lib/titulos.js` e `lib/insignias.js`, conferido
// por vetor (`gerar-perfil.mjs`). O nível sai dos quatro totais que o
// servidor soma (`estatisticas_publicas`, o histórico inteiro); o título e
// as insígnias, das conquistas abertas.

// ---------- o nível ----------
// Cada unidade vale o que custa: um capítulo é 1 XP, um episódio 2, vinte
// páginas 1, doze minutos 1. A curva é `BASE · (n − 1)^EXPOENTE`.
export const XP_POR_CAPITULO = 1;
export const XP_POR_EPISODIO = 2;
export const PAGINAS_POR_XP = 20;
export const MINUTOS_POR_XP = 12;
export const BASE = 25;
export const EXPOENTE = 1.5;
export const NIVEL_MAXIMO = 999;

export type Totais = { capitulos: number; episodios: number; paginas: number; minutos: number };

export type Nivel = {
  nivel: number;
  xp: number;
  xpAtual: number;
  xpProximo: number;
  progresso: number;
};

export function xpParaNivel(n: number): number {
  if (!Number.isFinite(n) || n <= 1) return 0;
  return Math.round(BASE * Math.pow(n - 1, EXPOENTE));
}

export function xpDe(totais: Partial<Record<keyof Totais, unknown>> | null | undefined): number {
  const n = (x: unknown) => {
    const v = Number(x);
    return Number.isFinite(v) ? v : 0;
  };
  const t = totais ?? {};
  const bruto =
    n(t.capitulos) * XP_POR_CAPITULO +
    n(t.episodios) * XP_POR_EPISODIO +
    n(t.paginas) / PAGINAS_POR_XP +
    n(t.minutos) / MINUTOS_POR_XP;
  return Math.max(0, Math.round(bruto));
}

export function nivelDe(xp: unknown): Nivel {
  const total = Number.isFinite(Number(xp)) ? Math.max(0, Math.round(Number(xp))) : 0;
  let nivel = 1;
  while (nivel < NIVEL_MAXIMO && total >= xpParaNivel(nivel + 1)) nivel++;
  const piso = xpParaNivel(nivel);
  const largura = xpParaNivel(nivel + 1) - piso;
  if (nivel >= NIVEL_MAXIMO || largura <= 0) {
    return { nivel, xp: total, xpAtual: 0, xpProximo: 0, progresso: 100 };
  }
  const andado = total - piso;
  return {
    nivel,
    xp: total,
    xpAtual: andado,
    xpProximo: largura,
    progresso: Math.max(0, Math.min(100, Math.round((andado / largura) * 100))),
  };
}

export const nivelDosTotais = (totais: Partial<Record<keyof Totais, unknown>> | null | undefined) =>
  nivelDe(xpDe(totais));

// ---------- o título ----------
// O banco guarda o NOME da conquista (o CHECK de `perfis.titulo` lista os
// 43); "Leitor" é o padrão e não se grava — vira `null`.
export const TITULO_PADRAO = "Leitor";

export function titulosDisponiveis(stats: Stats | null | undefined): string[] {
  if (!stats) return [TITULO_PADRAO];
  return [TITULO_PADRAO, ...CONQUISTAS.filter((c) => c.test(stats)).map((c) => c.nome)];
}

export function tituloValido(titulo: unknown, stats: Stats | null | undefined): boolean {
  if (!titulo || titulo === TITULO_PADRAO) return false;
  return titulosDisponiveis(stats).includes(titulo as string);
}

export const tituloEmUso = (titulo: unknown, stats: Stats | null | undefined): string =>
  tituloValido(titulo, stats) ? (titulo as string) : TITULO_PADRAO;

// ---------- as insígnias ----------
// Até três conquistas ao lado do nome; em tela estreita, a web mostra só a
// primeira — por isso a ordem importa. O banco guarda o ID.
export const LIMITE_INSIGNIAS = 3;
export const INSIGNIAS_EM_TELA_ESTREITA = 1;

// As que a pessoa pode mostrar agora, na ordem que escolheu: o banco
// guarda a escolha, e o direito de usá-la é recalculado.
export function insigniasEmUso(ids: unknown, stats: Stats | null | undefined): string[] {
  if (!Array.isArray(ids) || !ids.length) return [];
  const liberadas = new Set(idsDesbloqueados(stats));
  return (ids as unknown[])
    .filter(
      (id): id is string => liberadas.has(id as string) && conquistaPorId(id as string) !== null
    )
    .slice(0, LIMITE_INSIGNIAS);
}

// O que quem visita mostra: a lista guardada, sem recalcular — só tira o
// que o app não conhece.
export function insigniasGuardadas(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  return (ids as unknown[])
    .filter((id): id is string => conquistaPorId(id as string) !== null)
    .slice(0, LIMITE_INSIGNIAS);
}

// Uma lista NOVA, com uma insígnia em outro lugar; índice fora devolve a
// mesma lista.
export function mover<T>(ids: readonly T[], de: number, para: number): readonly T[] {
  if (de === para || de < 0 || para < 0 || de >= ids.length || para >= ids.length) return ids;
  const nova = [...ids];
  const [item] = nova.splice(de, 1);
  nova.splice(para, 0, item as T);
  return nova;
}

// Pôr ou tirar. `null` quando o limite já foi atingido: quem chama avisa —
// empurrar a mais antiga para fora desfaria uma escolha que ninguém pediu
// para desfazer.
export function alternar<T>(ids: readonly T[], id: T): T[] | null {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  if (ids.length >= LIMITE_INSIGNIAS) return null;
  return [...ids, id];
}

// ---------- o que o app não sabe julgar, ele não apaga ----------
// Daqui para baixo é do app, e não da web. A "Precavido" sai de um backup
// que o app ainda não faz (a marca da web é do navegador): pelas regras da
// web, ela nunca estaria aberta aqui. Quem a escolheu na web veria o título
// voltar a "Leitor" na lista, e a primeira troca de insígnia feita no app
// gravaria a lista SEM ela — uma escolha desfeita sem ninguém pedir.
//
// Então: o que a pessoa já guardou e o app não tem como conferir continua
// valendo, e continua na lista para ser tirado se ela quiser. Só não é
// oferecido de novo.
export type Escolhas = {
  titulo: string;
  titulos: string[];
  faltam: number;
  insignias: string[];
  disponiveis: string[];
};

export function escolhasDoPerfil(
  guardado: { titulo: string | null; insignias: readonly string[] | null },
  stats: Stats,
  semComoJulgar: readonly string[] = SO_PELA_WEB
): Escolhas {
  const abertas = new Set(idsDesbloqueados(stats));
  const fica = (id: string, guardada: boolean) =>
    abertas.has(id) || (guardada && semComoJulgar.includes(id));

  const titulos = [
    TITULO_PADRAO,
    ...CONQUISTAS.filter((c) => fica(c.id, c.nome === guardado.titulo)).map((c) => c.nome),
  ];
  const titulo =
    guardado.titulo && guardado.titulo !== TITULO_PADRAO && titulos.includes(guardado.titulo)
      ? guardado.titulo
      : TITULO_PADRAO;

  const guardadas = Array.isArray(guardado.insignias) ? guardado.insignias : [];
  const insignias = guardadas
    .filter((id) => fica(id, true) && conquistaPorId(id) !== null)
    .slice(0, LIMITE_INSIGNIAS);
  const disponiveis = CONQUISTAS.filter((c) => fica(c.id, insignias.includes(c.id))).map(
    (c) => c.id
  );

  return {
    titulo,
    titulos,
    faltam: CONQUISTAS.length - (titulos.length - 1),
    insignias,
    disponiveis,
  };
}
