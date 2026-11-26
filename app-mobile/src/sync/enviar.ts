import { decidirDespacho, ehDuplicata, type ErroBruto, type Operacao } from "@/nucleo/fila-regras";
import { idRealDe } from "@/nucleo/ids";
import { registrar } from "@/seguranca/logger";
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

// ---------- a estante local também precisa saber o id novo ----------
// A fila remapeava as próprias operações e ninguém avisava a estante: a
// obra criada no app continuava `tmp_` na tela depois de subir. A partir
// daí toda alteração nela entrava na fila com o id temporário — e era
// ADIADA para sempre ("id-temporario"), e apagá-la era PULADO ("nunca
// existiu"), com a obra continuando no servidor. `repo.remapear` existia e
// tinha teste; só não tinha quem o chamasse.
export type RemapearLocal = (userId: string, de: string, para: string) => Promise<void>;

export async function despachar(
  operacoes: readonly Operacao[],
  funcoes: Funcoes,
  fila: Fila,
  userId: string,
  remapearLocal?: RemapearLocal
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
    await remapearLocal?.(userId, de, para);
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

// ---------- a descida ----------
// Depois de subir, o app desce a estante (ver recursos/estante/descer.ts).
// O resumo dela vai junto do resultado da subida, para a tela de
// diagnóstico responder "por que a estante não atualizou".
export type Descida =
  | { feita: true; recebidas: number; gravadas: number; apagadas: number; remapeadas: number }
  | { feita: false; porque: "espacamento" | "erro" };

export type Extras = {
  remapearLocal?: RemapearLocal;
  descer?: () => Promise<Descida>;
};

export type Sincronizacao =
  | { ok: true; resultado: Resultado; descida?: Descida }
  | { ok: false; porque: "sem-conta" | "trava-ocupada"; descida?: undefined }
  | { ok: false; porque: "nada-a-fazer"; descida?: Descida };

// ---------- descer DENTRO da trava, e depois de subir ----------
// Fora da trava, uma subida podia concluir uma alteração entre o momento
// em que a descida leu o servidor e o momento em que ela conciliou: a
// operação já não estaria pendente para protegê-la, e a cópia velha do
// servidor desfaria na tela o que a pessoa acabou de fazer. Na mesma
// trava, a ordem é fixa — primeiro sobe, depois desce — e a descida vê o
// servidor já com o que acabou de subir.
//
// Uma descida que falha não é falha da fila: ela é registrada e a subida
// continua valendo. Deixá-la estourar faria o `ligar.ts` tratar o
// resultado inteiro como erro do sincronizador.
async function descerSemEstourar(descer: () => Promise<Descida>): Promise<Descida> {
  try {
    return await descer();
  } catch (erro) {
    registrar.erro("a descida da estante falhou", erro);
    return { feita: false, porque: "erro" };
  }
}

export async function sincronizar(
  fila: Fila,
  funcoes: Funcoes,
  userId: string | null,
  processo: string,
  extras: Extras = {}
): Promise<Sincronizacao> {
  if (!userId) return { ok: false, porque: "sem-conta" };

  const tomou = await fila.tomarTrava(NOME_DA_TRAVA, processo);
  if (!tomou) return { ok: false, porque: "trava-ocupada" };

  try {
    const operacoes = await fila.reivindicar(userId);
    let resultado: Resultado | null = null;
    if (operacoes.length) {
      resultado = await despachar(operacoes, funcoes, fila, userId, extras.remapearLocal);
    } else {
      await fila.soltarNoAr(userId);
    }
    const descida = extras.descer ? await descerSemEstourar(extras.descer) : undefined;
    const comDescida = descida ? { descida } : {};
    if (!resultado) return { ok: false, porque: "nada-a-fazer", ...comDescida };
    return { ok: true, resultado, ...comDescida };
  } finally {
    await fila.soltarTrava(NOME_DA_TRAVA, processo);
  }
}
