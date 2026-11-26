export const TENTATIVAS_MAX = 7;
export const ESPERA_BASE_MS = 30_000;
export const ESPERA_TETO_MS = 30 * 60_000;

export const CLASSES = [
  "rede",
  "timeout",
  "rls",
  "fk",
  "validacao",
  "ausente",
  "desconhecido",
] as const;

export type Classe = (typeof CLASSES)[number];

export const PERMANENTES: readonly Classe[] = ["rls", "validacao", "fk"];

export type ErroBruto = { code?: string; message?: string } | string | null | undefined;

const textoDe = (erro: ErroBruto): string => {
  if (erro === null || erro === undefined) return "";
  if (typeof erro === "string") return erro;
  return String(erro.message ?? "");
};

const codigoDe = (erro: ErroBruto): string => {
  if (erro === null || erro === undefined || typeof erro === "string") return "";
  return String(erro.code ?? "");
};

export function erroDeRede(erro: ErroBruto): boolean {
  const msg = textoDe(erro);
  return /Failed to fetch|NetworkError|Load failed|Network request failed|ERR_NETWORK|offline/i.test(
    msg
  );
}

export function classeDoErro(erro: ErroBruto): Classe {
  if (erro === null || erro === undefined) return "desconhecido";
  const codigo = codigoDe(erro);
  const msg = textoDe(erro);

  if (/timeout|timed out|ETIMEDOUT|57014/i.test(`${codigo} ${msg}`)) return "timeout";
  if (erroDeRede(erro)) return "rede";
  if (codigo === "42501" || /row-level security|permission denied/i.test(msg)) return "rls";
  if (codigo === "23503") return "fk";
  if (codigo === "23514" || codigo === "22P02" || codigo === "23502") return "validacao";
  if (codigo === "42703" || codigo === "42P01" || /^PGRST2/.test(codigo)) return "ausente";
  return "desconhecido";
}

export function ehDuplicata(erro: ErroBruto): boolean {
  return codigoDe(erro) === "23505" || /duplicate key|already exists/i.test(textoDe(erro));
}

export function proximaEspera(tentativas: number): number {
  return Math.min(ESPERA_BASE_MS * 2 ** Math.max(0, tentativas - 1), ESPERA_TETO_MS);
}

export type Falha = {
  tentativas: number;
  classe: Classe;
  ultimoErro: string;
  ultimaTentativa: number;
  proximaTentativa: number | null;
  quarentena: boolean;
};

export function marcarFalha(tentativasAntes: number, erro: ErroBruto, agora: number): Falha {
  const classe = classeDoErro(erro);
  const tentativas = tentativasAntes + 1;
  const desistir = PERMANENTES.includes(classe) || tentativas >= TENTATIVAS_MAX;
  return {
    tentativas,
    classe,
    ultimoErro: textoDe(erro).slice(0, 300),
    ultimaTentativa: agora,
    proximaTentativa: desistir ? null : agora + proximaEspera(tentativas),
    quarentena: desistir,
  };
}

export const TIPOS_DE_OPERACAO = ["insert", "update", "delete", "leitura", "atividade"] as const;

export type TipoDeOperacao = (typeof TIPOS_DE_OPERACAO)[number];

export type Operacao = {
  n: number;
  tipo: TipoDeOperacao;
  id: string | null;
  tmp: string | null;
  obraId: string | null;
  campos: Record<string, unknown>;
  noAr: boolean;
};

export type Consolidacao =
  | { acao: "empilhar" }
  | { acao: "fundir"; alvo: number; campos: Record<string, unknown>; dentroDoInsert: boolean }
  | { acao: "cancelar"; remover: number[]; eraNova: boolean };

const parado = (op: Operacao) => !op.noAr;

export function consolidar(
  fila: readonly Operacao[],
  nova: Omit<Operacao, "n" | "noAr">
): Consolidacao {
  if (nova.tipo === "update" && nova.id) {
    const insercao = fila.find((o) => o.tipo === "insert" && o.tmp === nova.id && parado(o));
    if (insercao) {
      return { acao: "fundir", alvo: insercao.n, campos: nova.campos, dentroDoInsert: true };
    }
    const atualizacao = fila.find((o) => o.tipo === "update" && o.id === nova.id && parado(o));
    if (atualizacao) {
      return { acao: "fundir", alvo: atualizacao.n, campos: nova.campos, dentroDoInsert: false };
    }
  }

  if (nova.tipo === "delete" && nova.id) {
    const alvo = nova.id;
    const eraNova = fila.some((o) => o.tipo === "insert" && o.tmp === alvo && parado(o));
    const remover = fila
      .filter(
        (o) =>
          parado(o) &&
          ((o.tipo === "insert" && o.tmp === alvo) ||
            (o.tipo === "update" && o.id === alvo) ||
            (o.tipo === "leitura" && o.id === alvo) ||
            (o.tipo === "atividade" && o.obraId === alvo))
      )
      .map((o) => o.n);
    return { acao: "cancelar", remover, eraNova };
  }

  return { acao: "empilhar" };
}

export type Despacho =
  | { acao: "enviar"; alvo: string | null }
  | { acao: "adiar"; porque: "id-temporario" | "sem-funcao" }
  | { acao: "pular"; porque: "nunca-existiu" };

export const ehTemporario = (id: string | null | undefined): boolean =>
  typeof id === "string" && id.startsWith("tmp_");

export function decidirDespacho(
  op: Pick<Operacao, "tipo" | "id" | "obraId">,
  remapeados: Readonly<Record<string, string>>,
  funcoesPresentes: Readonly<Record<string, boolean>>
): Despacho {
  const alvo = op.id ? (remapeados[op.id] ?? op.id) : null;

  if (op.tipo === "insert") return { acao: "enviar", alvo };

  if (op.tipo === "update") {
    if (ehTemporario(alvo)) return { acao: "adiar", porque: "id-temporario" };
    return { acao: "enviar", alvo };
  }

  if (op.tipo === "delete") {
    if (ehTemporario(alvo)) return { acao: "pular", porque: "nunca-existiu" };
    return { acao: "enviar", alvo };
  }

  if (op.tipo === "leitura") {
    if (!funcoesPresentes.leitura) return { acao: "adiar", porque: "sem-funcao" };
    if (ehTemporario(alvo)) return { acao: "adiar", porque: "id-temporario" };
    return { acao: "enviar", alvo };
  }

  if (!funcoesPresentes.atividade) return { acao: "adiar", porque: "sem-funcao" };
  const alvoObra = op.obraId ? (remapeados[op.obraId] ?? op.obraId) : null;
  if (alvoObra && ehTemporario(alvoObra)) return { acao: "adiar", porque: "id-temporario" };
  return { acao: "enviar", alvo: alvoObra };
}
