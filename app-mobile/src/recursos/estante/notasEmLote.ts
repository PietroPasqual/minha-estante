import type { Fila } from "@/sync/fila";
import { NOME_DA_TRAVA } from "@/sync/enviar";

// ---------- as anotações no perfil, todas de uma vez (Passo 12e, ADR 0041) ----------
// O par "Mostrar todas no perfil" / "Esconder todas" da Privacidade da web.
// O caminho normal continua obra a obra, colado no campo da anotação; este
// existe para quem já decidiu sobre a estante inteira.
//
// ---------- o banco primeiro, o aparelho depois ----------
// Como na web: uma tela que diz "escondidas" antes da confirmação do banco
// pode estar dizendo o contrário da verdade sobre privacidade. O `update`
// vai por `user_id`, e não por uma lista de ids: o banco varre, a RLS de
// dono recorta, e o alcance não depende de o aparelho estar em dia. Ele só
// toca o que está no OUTRO estado e não cria linha (obra sem anotação
// continua sem). `obras_notas` não tem gatilho: a obra não sobe em
// "Recentes".
//
// ---------- e a fila no meio ----------
// Uma edição de anotação feita offline ainda espera na fila com a marca de
// ANTES. Se ela subisse depois do lote, "Esconder todas" seria desfeito em
// silêncio por uma edição antiga. Por isso o lote:
//
// 1. toma a MESMA trava da sincronização — nada sobe nem desce no meio;
// 2. muda o banco;
// 3. no aparelho, muda a marca de toda obra com texto e reescreve, na
//    fila, cada edição de anotação pendente com a marca nova
//    (`repo.marcarNotas`);
// 4. solta a trava.
export type FonteDasNotas = {
  // `update obras_notas set publica = $publica where user_id = $u and
  // publica = not $publica returning obra_id`
  marcar(
    userId: string,
    publica: boolean
  ): Promise<{ data: unknown; error: { code?: string; message?: string } | null }>;
};

export class FalhaDoLote extends Error {
  constructor(
    readonly etapa: "ocupada" | "servidor" | "aparelho",
    mensagem: string,
    readonly codigo = ""
  ) {
    super(mensagem);
    this.name = "FalhaDoLote";
  }
}

export async function marcarTodasAsNotas(
  dep: {
    fonte: FonteDasNotas;
    fila: Pick<Fila, "tomarTrava" | "soltarTrava">;
    marcarNoAparelho: (userId: string, publica: boolean) => Promise<unknown>;
    processo: string;
  },
  userId: string,
  publica: boolean
): Promise<number> {
  const tomou = await dep.fila.tomarTrava(NOME_DA_TRAVA, dep.processo);
  if (!tomou) throw new FalhaDoLote("ocupada", "a sincronização está rodando");
  try {
    const { data, error } = await dep.fonte.marcar(userId, publica);
    // O erro sai sem o `details` (que pode trazer o texto da anotação).
    if (error) {
      throw new FalhaDoLote("servidor", String(error.message ?? ""), String(error.code ?? ""));
    }
    if (!Array.isArray(data)) throw new FalhaDoLote("servidor", "o servidor não confirmou");
    try {
      await dep.marcarNoAparelho(userId, publica);
    } catch (erro) {
      throw new FalhaDoLote(
        "aparelho",
        erro instanceof Error ? erro.message : "o aparelho não acompanhou"
      );
    }
    return data.length;
  } finally {
    await dep.fila.soltarTrava(NOME_DA_TRAVA, dep.processo);
  }
}

// ---------- o que a tela diz ----------
// As frases da web, e uma para cada falha — todas dizendo o que valeu.
export function fraseDoLote(quantas: number, publica: boolean): string {
  if (quantas === 0) return "Nada a mudar: nenhuma anotação estava nesse estado.";
  if (publica) {
    return `${quantas} ${quantas === 1 ? "anotação aparece" : "anotações aparecem"} no seu perfil.`;
  }
  return `${quantas} ${quantas === 1 ? "anotação saiu" : "anotações saíram"} do seu perfil.`;
}

export function fraseDaFalhaDoLote(erro: unknown): string {
  if (erro instanceof FalhaDoLote && erro.etapa === "ocupada") {
    return "A estante está sincronizando agora. Nada mudou: tente de novo em instantes.";
  }
  if (erro instanceof FalhaDoLote && erro.etapa === "aparelho") {
    return (
      "As anotações mudaram no servidor, mas este aparelho não conseguiu acompanhar. " +
      "Feche e abra o app para ele conferir."
    );
  }
  return "Não deu para mudar as anotações agora. Nada mudou: confira a internet e tente de novo.";
}

// Quantas há, e quantas mudariam: a confirmação diz o NÚMERO, e não
// "todas" — é quando alguém lê um número maior do que esperava que desiste
// a tempo.
export function contarNotas(obras: readonly { nota: string | null; notaPublica: boolean }[]) {
  const comTexto = obras.filter((o) => (o.nota ?? "").trim() !== "");
  return {
    comTexto: comTexto.length,
    aPublicar: comTexto.filter((o) => !o.notaPublica).length,
    aEsconder: comTexto.filter((o) => o.notaPublica).length,
  };
}
