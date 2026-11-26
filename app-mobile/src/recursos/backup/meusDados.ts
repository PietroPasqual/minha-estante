import {
  FONTES,
  PAGINA,
  colunasDaExportacao,
  montarCompleto,
  motivoLegivel,
  nomeDoArquivo,
  ordemDe,
  type ArquivoCompleto,
  type ParteQueFaltou,
} from "@/nucleo/exportacao";
import type { Tabela } from "@/dados/esquema";
import type { Entrega } from "@/recursos/backup/entregar";
import { registrar } from "@/seguranca/logger";

// ---------- reunir todos os dados da conta (Passo 12h, ADR 0044) ----------
// O `reunirTodosOsDados` da web: cada fonte do manifesto, página a página,
// com a sessão da própria pessoa — a RLS decide o que ela lê. Uma tabela
// que falha não leva as outras junto, e também não some: vai para o
// `incompleto` do arquivo, com o motivo.
//
// Diferente da web: quando NENHUMA parte veio (sem rede, sessão vencida),
// não sai arquivo. Um arquivo só de listas vazias marcadas como faltando
// não serve a ninguém, e "Seus dados saíram: 0 registros" seria mentira.
export type PaginaPedida = {
  tabela: Tabela;
  colunas: string;
  por?: string;
  ou?: readonly string[];
  ordem: readonly string[];
  userId: string;
  de: number;
  ate: number;
};

export type RespostaDaPagina = { data: unknown[] | null; error: unknown };

export type FonteDosDados = {
  pagina: (p: PaginaPedida) => Promise<RespostaDaPagina>;
};

export type Andamento = { feitas: number; total: number; o_que: string };

export class NadaVeioDoServidor extends Error {
  constructor(readonly motivo: string) {
    super("Não deu para falar com o servidor. Nada foi exportado.");
    this.name = "NadaVeioDoServidor";
  }
}

export async function reunirTodosOsDados(
  fonte: FonteDosDados,
  userId: string,
  aoAndar?: (a: Andamento) => void,
  quando: Date = new Date()
): Promise<ArquivoCompleto> {
  const dados: Record<string, unknown[]> = {};
  const erros: ParteQueFaltou[] = [];

  for (let i = 0; i < FONTES.length; i++) {
    const f = FONTES[i] as (typeof FONTES)[number];
    aoAndar?.({ feitas: i, total: FONTES.length, o_que: f.chave });
    try {
      const linhas: unknown[] = [];
      for (;;) {
        const { data, error } = await fonte.pagina({
          tabela: f.tabela,
          colunas: colunasDaExportacao(f.tabela),
          ...(f.por ? { por: f.por } : {}),
          ...(f.ou ? { ou: f.ou } : {}),
          ordem: ordemDe(f.tabela),
          userId,
          de: linhas.length,
          ate: linhas.length + PAGINA - 1,
        });
        if (error) throw error;
        // O teto do servidor pode ser menor que o pedido: só a página
        // VAZIA diz que acabou.
        if (!data?.length) break;
        linhas.push(...data);
      }
      dados[f.chave] = linhas;
    } catch (e) {
      // Só o motivo vai ao registro: o conteúdo das linhas, nunca.
      registrar.aviso(`a exportação não leu ${f.chave}`, e);
      dados[f.chave] = [];
      erros.push({ o_que: f.chave, motivo: motivoLegivel(e) });
    }
  }

  aoAndar?.({ feitas: FONTES.length, total: FONTES.length, o_que: "" });
  if (erros.length === FONTES.length) {
    throw new NadaVeioDoServidor(erros[0]?.motivo ?? "");
  }
  return montarCompleto({ dados, erros, quando });
}

// ---------- reunir e entregar ----------
export type SaidaDosDados = { entrega: Entrega; arquivo: ArquivoCompleto };

export async function exportarMeusDados(
  dep: {
    fonte: FonteDosDados;
    userId: string;
    entregar: (nome: string, texto: string) => Promise<Entrega>;
    agora?: () => Date;
  },
  aoAndar?: (a: Andamento) => void
): Promise<SaidaDosDados> {
  const quando = (dep.agora ?? (() => new Date()))();
  const arquivo = await reunirTodosOsDados(dep.fonte, dep.userId, aoAndar, quando);
  const entrega = await dep.entregar(nomeDoArquivo(quando), JSON.stringify(arquivo, null, 2));
  return { entrega, arquivo };
}
