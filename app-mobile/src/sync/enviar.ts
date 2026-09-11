import { decidirDespacho, ehDuplicata, type ErroBruto, type Operacao } from "@/nucleo/fila-regras";
import type { Fila } from "@/sync/fila";

export type Funcoes = {
  criar?(obra: Record<string, unknown>, id: string | null): Promise<{ id: string }>;
  atualizar?(id: string, campos: Record<string, unknown>): Promise<void>;
  remover?(id: string): Promise<void>;
  leitura?(obraId: string, campos: Record<string, unknown>, opId: string | null): Promise<void>;
  atividade?(campos: Record<string, unknown>, opId: string | null): Promise<void>;
};

export type Resultado = {
  enviados: number;
  adiados: number;
  falharam: number;
  remapeados: Record<string, string>;
};

const idRealDe = (tmp: string | null): string | null => {
  if (!tmp) return null;
  const resto = tmp.replace(/^tmp_/, "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuid.test(resto) ? resto : null;
};

export async function despachar(
  operacoes: readonly Operacao[],
  funcoes: Funcoes,
  fila: Fila,
  userId: string
): Promise<Resultado> {
  const remapeados: Record<string, string> = {};
  let enviados = 0;
  let adiados = 0;
  let falharam = 0;

  const presentes = {
    leitura: Boolean(funcoes.leitura),
    atividade: Boolean(funcoes.atividade),
  };

  for (const op of operacoes) {
    const decisao = decidirDespacho(op, remapeados, presentes);

    if (decisao.acao === "adiar") {
      adiados += 1;
      continue;
    }

    if (decisao.acao === "pular") {
      await fila.concluir(op.n);
      enviados += 1;
      continue;
    }

    try {
      await executar(op, decisao.alvo, funcoes, remapeados);
      await fila.concluir(op.n);
      enviados += 1;
    } catch (erro) {
      await fila.falhar(op.n, erro as ErroBruto);
      falharam += 1;
    }
  }

  // ---------- o remapeamento precisa sobreviver à rodada ----------
  // Ele só existe enquanto este laço roda. Uma operação adiada que aponta
  // para um id temporário cujo insert JÁ passou nunca mais sairia: toda
  // rodada seguinte começa com o mapa vazio, vê o `tmp_` e adia de novo.
  // Ficaria tentando para sempre, em silêncio.
  for (const [de, para] of Object.entries(remapeados)) {
    await fila.remapear(userId, de, para);
  }
  await fila.soltarNoAr(userId);

  return { enviados, adiados, falharam, remapeados };
}

async function executar(
  op: Operacao,
  alvo: string | null,
  funcoes: Funcoes,
  remapeados: Record<string, string>
): Promise<void> {
  if (op.tipo === "insert") {
    if (!funcoes.criar) throw new Error("sem função de criar");
    const id = idRealDe(op.tmp);
    try {
      const nova = await funcoes.criar(op.campos, id);
      if (op.tmp) remapeados[op.tmp] = nova.id;
    } catch (erro) {
      // ---------- duplicata é sucesso disfarçado de erro ----------
      // 23505 quer dizer que a tentativa anterior CHEGOU e só a resposta
      // se perdeu. Reenviar criaria a cópia que este id existe para
      // impedir — e só dá para concluir isso porque o id nasceu aqui.
      if (!id || !ehDuplicata(erro as ErroBruto)) throw erro;
      if (op.tmp) remapeados[op.tmp] = id;
    }
    return;
  }

  if (op.tipo === "update") {
    if (!funcoes.atualizar) throw new Error("sem função de atualizar");
    await funcoes.atualizar(alvo as string, op.campos);
    return;
  }

  if (op.tipo === "delete") {
    if (!funcoes.remover) throw new Error("sem função de remover");
    await funcoes.remover(alvo as string);
    return;
  }

  const opId = (op.campos.opId as string | undefined) ?? null;

  if (op.tipo === "leitura") {
    try {
      await funcoes.leitura?.(alvo as string, op.campos, opId);
    } catch (erro) {
      if (!opId || !ehDuplicata(erro as ErroBruto)) throw erro;
    }
    return;
  }

  try {
    await funcoes.atividade?.({ ...op.campos, obra_id: alvo }, opId);
  } catch (erro) {
    if (!opId || !ehDuplicata(erro as ErroBruto)) throw erro;
  }
}

export const NOME_DA_TRAVA = "sync:fila";

export type Sincronizacao =
  | { ok: true; resultado: Resultado }
  | { ok: false; porque: "sem-conta" | "trava-ocupada" | "nada-a-fazer" };

export async function sincronizar(
  fila: Fila,
  funcoes: Funcoes,
  userId: string | null,
  processo: string
): Promise<Sincronizacao> {
  if (!userId) return { ok: false, porque: "sem-conta" };

  const tomou = await fila.tomarTrava(NOME_DA_TRAVA, processo);
  if (!tomou) return { ok: false, porque: "trava-ocupada" };

  try {
    const operacoes = await fila.reivindicar(userId);
    if (!operacoes.length) {
      await fila.soltarNoAr(userId);
      return { ok: false, porque: "nada-a-fazer" };
    }
    return { ok: true, resultado: await despachar(operacoes, funcoes, fila, userId) };
  } finally {
    await fila.soltarTrava(NOME_DA_TRAVA, processo);
  }
}
