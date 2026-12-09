import { local } from "@/dados/local";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o convite do Visto Automático (só Android) ----------
// O Visto Automático é o que o app faz e o site não faz, e ficava atrás de
// um item de configuração que ninguém abre na primeira semana. O convite
// aparece na Home só para quem pode usá-lo agora: o aparelho tem o módulo,
// o acesso às notificações ainda não foi dado, e a estante já tem algo que
// se assiste. "Agora não" vale para sempre nesta conta, neste aparelho.
export const TIPOS_QUE_SE_ASSISTEM: ReadonlySet<string> = new Set([
  "serie",
  "anime",
  "dorama",
  "filme",
]);

export const chaveDoConvite = (userId: string) => `assistindo:convite:${userId}`;

export function cabeConvite({
  disponivel,
  acesso,
  dispensado,
  obras,
}: {
  disponivel: boolean;
  acesso: boolean;
  dispensado: boolean | null;
  obras: readonly Pick<Obra, "tipo">[] | null;
}): boolean {
  // `dispensado === null` é "ainda não leu a marca": o convite não pisca
  // na tela de quem já o dispensou.
  if (!disponivel || acesso || dispensado !== false || !obras) return false;
  return obras.some((o) => TIPOS_QUE_SE_ASSISTEM.has(o.tipo ?? ""));
}

export async function conviteDispensado(userId: string): Promise<boolean> {
  return (await local.ler(chaveDoConvite(userId))) !== null;
}

export async function dispensarConvite(userId: string, momento = Date.now()): Promise<void> {
  await local.gravar(chaveDoConvite(userId), String(momento));
}
