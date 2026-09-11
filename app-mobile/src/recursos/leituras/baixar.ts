import { selecao } from "@/dados/esquema";
import type { Tabelas } from "@/dados/obras";
import type { LinhaLocal } from "@/recursos/leituras/repositorio";

// A sequência olha os últimos dias e o gráfico olha os últimos meses. 182
// dias cobrem os dois com folga e mantêm a resposta pequena: quem lê muito
// tem algumas centenas de linhas, não milhares.
export const JANELA_EM_DIAS = 182;

export const COLUNAS_DA_LEITURA = selecao("leituras", "proprias");

type Bruta = { id?: unknown; obra_id?: unknown; delta?: unknown; created_at?: unknown };

// ---------- o que chega do servidor é dado, e não promessa ----------
// Uma linha sem `id` ou sem carimbo não pode entrar: o id é o que impede a
// contagem dobrada, e o carimbo é o que decide em que dia ela cai. Linha
// incompleta é descartada em silêncio de propósito — o alternativo seria
// estourar e deixar a pessoa sem sequência nenhuma por causa de uma linha.
export function peneirarLeituras(linhas: readonly Bruta[] | null): LinhaLocal[] {
  const saida: LinhaLocal[] = [];
  for (const l of linhas ?? []) {
    const id = typeof l.id === "string" ? l.id : null;
    const obraId = typeof l.obra_id === "string" ? l.obra_id : null;
    const createdAt = typeof l.created_at === "string" ? l.created_at : null;
    const delta = Number(l.delta);
    if (!id || !obraId || !createdAt || !Number.isFinite(delta)) continue;
    saida.push({ id, obraId, delta, createdAt });
  }
  return saida;
}

export const inicioDaJanela = (agora: number, dias = JANELA_EM_DIAS): string =>
  new Date(agora - dias * 86_400_000).toISOString();

export async function baixarLeituras(
  tabelas: Tabelas,
  agora: number = Date.now(),
  dias = JANELA_EM_DIAS
): Promise<LinhaLocal[]> {
  const r = await tabelas.desde(
    "leituras",
    COLUNAS_DA_LEITURA,
    "created_at",
    inicioDaJanela(agora, dias)
  );
  if (r.error) throw Object.assign(new Error(r.error.message ?? "erro"), { code: r.error.code });
  return peneirarLeituras(r.data);
}

// ---------- o alvo é de quem lê, e não 30 para todo mundo ----------
// `metas.alvo` tem 30 como padrão do banco, e quem nunca mexeu não tem
// linha. Desenhar "/ 30" fixo acerta essa maioria e mente para quem mudou —
// e é justamente quem mudou que olha a barra.
export const COLUNAS_DA_META = selecao("metas", "proprias");

export async function baixarAlvo(tabelas: Tabelas, userId: string): Promise<number | null> {
  const r = await tabelas.uma("metas", COLUNAS_DA_META, "user_id", userId, "semana");
  if (r.error) throw Object.assign(new Error(r.error.message ?? "erro"), { code: r.error.code });
  const alvo = Number(r.data?.alvo);
  return Number.isFinite(alvo) && alvo > 0 ? alvo : null;
}
