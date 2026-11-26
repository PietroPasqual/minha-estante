import { diaLocal } from "@/nucleo/datas";

// ---------- quem você bloqueou (Passo 12j, ADR 0046) ----------
// O `BloqueadosCard` da web: a lista de quem a pessoa bloqueou, e o único
// caminho para desbloquear. Assim que o bloqueio existe, a RLS de
// `perfis` esconde a pessoa dos dois lados (`ha_bloqueio` é simétrica):
// o perfil dela não abre, a busca não a acha. Sem esta lista, bloquear
// seria uma porta de mão única.
//
// O app ainda não bloqueia (isso é do Passo 11, o Social); quem bloqueou
// pela web desbloqueia por aqui.
export type Resposta = { data: unknown; error: unknown };

export type FonteDosBloqueios = {
  listar: (userId: string) => Promise<Resposta>;
  // Apaga a linha e devolve as linhas apagadas: é a confirmação de que o
  // servidor desbloqueou, e não só de que o pedido saiu.
  desbloquear: (userId: string, quem: string) => Promise<Resposta>;
};

export type Bloqueado = { id: string; desde: string };

export class FalhaDosBloqueios extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "FalhaDosBloqueios";
  }
}

// O que o servidor disse vira uma frase da tela, nunca o erro cru — que
// costuma trazer nome de tabela.
const falha = (erro: unknown, oQue: string) => {
  const msg = String((erro as { message?: unknown } | null)?.message ?? "");
  return new FalhaDosBloqueios(
    /fetch|network|timeout/i.test(msg)
      ? `Sem conexão: não deu para ${oQue}.`
      : `Não deu para ${oQue}. Tente de novo.`
  );
};

// Mais recente primeiro, como na web. Uma linha sem o id de quem foi
// bloqueado não vira botão nenhum.
export async function meusBloqueios(
  fonte: FonteDosBloqueios,
  userId: string
): Promise<Bloqueado[]> {
  const { data, error } = await fonte.listar(userId);
  if (error) throw falha(error, "ler quem você bloqueou");
  if (!Array.isArray(data)) return [];
  return data
    .map(
      (l) => (l && typeof l === "object" ? l : {}) as { bloqueado?: unknown; created_at?: unknown }
    )
    .filter(
      (l): l is { bloqueado: string; created_at?: unknown } => typeof l.bloqueado === "string"
    )
    .map((l) => ({ id: l.bloqueado, desde: typeof l.created_at === "string" ? l.created_at : "" }));
}

export type Desbloqueio = "desbloqueada" | "ja-nao-estava";

export async function desbloquear(
  fonte: FonteDosBloqueios,
  userId: string,
  quem: string
): Promise<Desbloqueio> {
  const { data, error } = await fonte.desbloquear(userId, quem);
  if (error) throw falha(error, "desbloquear");
  // Nenhuma linha apagada: já tinha sido desbloqueada (pela web, por
  // outro aparelho). Não é falha, mas a frase é outra (regra 5).
  return Array.isArray(data) && data.length > 0 ? "desbloqueada" : "ja-nao-estava";
}

// ---------- o que a linha mostra ----------
// O nome nunca vem: a RLS de `perfis` esconde o bloqueado de quem
// bloqueou, e buscar seria um pedido que sempre volta vazio. Guardar o
// nome na tabela `bloqueios` seria guardar uma cópia do nome de alguém
// num lugar que ela não controla. Fica o começo do id e o dia do
// bloqueio — feio de propósito, como na web, e melhor que linhas em
// branco onde não dá para saber qual botão é de quem.
export function rotuloDoBloqueado(b: Bloqueado): { nome: string; detalhe: string } {
  const dia = b.desde ? diaLocal(b.desde) : "";
  const data = /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia.split("-").reverse().join("/") : "";
  return {
    nome: "Pessoa bloqueada",
    detalhe: `id ${b.id.slice(0, 8)}…${data ? ` · desde ${data}` : ""}`,
  };
}

export function fraseDoDesbloqueio(r: Desbloqueio): string {
  return r === "desbloqueada"
    ? "Desbloqueada. Vocês voltam a se ver; a amizade e o seguir não voltam."
    : "Essa pessoa já não estava bloqueada.";
}
