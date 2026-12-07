import { DETALHES_VAZIOS, type DetalhesDaNovaObra } from "@/nucleo/novaObra";
import {
  NOMES_DE_TIPO,
  ORDEM_DOS_STATUS,
  TIPO_PADRAO,
  type NomeDeStatus,
  type NomeDeTipo,
} from "@/nucleo/tipos";

// ---------- o rascunho da obra nova (lib/rascunhoObra.js da web) ----------
// Um gesto de voltar sem querer, ou o Android matando o app em segundo plano,
// não pode levar o que se digitou. O rascunho vai para o aparelho a cada
// mudança e volta ao reabrir a tela; guardado POR CONTA (a chave leva o
// userId, e sai junto com a conta apagada) e vale 7 dias, como na web: um
// cadastro abandonado semana passada não pode aparecer como se fosse de hoje.
export const VALIDADE_DO_RASCUNHO = 7 * 24 * 60 * 60 * 1000;

export const chaveDoRascunho = (userId: string) => `obra:rascunho:nova:${userId}`;

export type DadosDoRascunho = {
  tipo: NomeDeTipo;
  nome: string;
  capitulo: string;
  total: string;
  status: NomeDeStatus;
  tags: string;
  detalhes: DetalhesDaNovaObra;
  anotacao: string;
  anotacaoPublica: boolean;
};

export const RASCUNHO_VAZIO: DadosDoRascunho = {
  tipo: TIPO_PADRAO,
  nome: "",
  capitulo: "1",
  total: "",
  status: "lendo",
  tags: "",
  detalhes: DETALHES_VAZIOS,
  anotacao: "",
  anotacaoPublica: false,
};

// "Esta tela ainda está como abriu?" — o que não vale guardar nem recuperar.
export const rascunhoMudou = (atual: DadosDoRascunho): boolean =>
  JSON.stringify(atual) !== JSON.stringify(RASCUNHO_VAZIO);

export function paraGuardar(dados: DadosDoRascunho, agora: number = Date.now()): string {
  return JSON.stringify({ atualizadoEm: agora, dados });
}

const texto = (v: unknown, padrao: string) => (typeof v === "string" ? v : padrao);

// Lê com desconfiança: o que está no aparelho pode ser de uma versão antiga,
// ou lixo. Campo estranho cai no padrão; JSON quebrado, vencido ou igual ao
// vazio é "sem rascunho".
export function lerRascunho(
  bruto: string | null,
  agora: number = Date.now()
): DadosDoRascunho | null {
  if (!bruto) return null;
  let lido: unknown;
  try {
    lido = JSON.parse(bruto);
  } catch {
    return null;
  }
  const guardado = lido as { atualizadoEm?: unknown; dados?: unknown } | null;
  if (!guardado || typeof guardado.dados !== "object" || guardado.dados === null) return null;
  if (
    typeof guardado.atualizadoEm !== "number" ||
    !Number.isFinite(guardado.atualizadoEm) ||
    agora - guardado.atualizadoEm > VALIDADE_DO_RASCUNHO
  ) {
    return null;
  }
  const d = guardado.dados as Record<string, unknown>;
  const det = (typeof d.detalhes === "object" && d.detalhes ? d.detalhes : {}) as Record<
    string,
    unknown
  >;
  const nota = typeof det.nota === "number" && det.nota >= 0 && det.nota <= 10 ? det.nota : null;
  const dados: DadosDoRascunho = {
    tipo: (NOMES_DE_TIPO as readonly unknown[]).includes(d.tipo)
      ? (d.tipo as NomeDeTipo)
      : RASCUNHO_VAZIO.tipo,
    nome: texto(d.nome, ""),
    capitulo: texto(d.capitulo, RASCUNHO_VAZIO.capitulo),
    total: texto(d.total, ""),
    status: (ORDEM_DOS_STATUS as readonly unknown[]).includes(d.status)
      ? (d.status as NomeDeStatus)
      : RASCUNHO_VAZIO.status,
    tags: texto(d.tags, ""),
    detalhes: {
      favorito: det.favorito === true,
      nota,
      pasta: texto(det.pasta, ""),
      link: texto(det.link, ""),
      capa: texto(det.capa, ""),
      capituloInicial: texto(det.capituloInicial, ""),
      temporada: texto(det.temporada, ""),
    },
    anotacao: texto(d.anotacao, ""),
    anotacaoPublica: d.anotacaoPublica === true,
  };
  return rascunhoMudou(dados) ? dados : null;
}
