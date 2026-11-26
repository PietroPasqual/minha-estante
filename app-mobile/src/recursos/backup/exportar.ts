import {
  NadaParaExportar,
  montarBackup,
  nomeDoBackup,
  textoDoBackup,
  type ObraDoBackup,
} from "@/nucleo/backup";
import type { Entrega } from "@/recursos/backup/entregar";

// ---------- exportar a estante (Passo 12f, ADR 0042) ----------
// A estante INTEIRA deste aparelho: as arquivadas (a tag vai junto), as que
// ainda não subiram e as anotações. Sai do aparelho, e não do servidor: o
// backup precisa conter o que a pessoa vê, inclusive o que a rede ainda não
// levou — e assim funciona sem internet.
//
// A Precavido só abre quando o arquivo foi de fato salvo ou mandado.
export type Exportacao = { entrega: Entrega; total: number };

export async function exportarEstante(dep: {
  obras: () => Promise<readonly ObraDoBackup[]>;
  entregar: (nome: string, texto: string) => Promise<Entrega>;
  marcarBackup: () => Promise<void>;
  agora?: () => Date;
}): Promise<Exportacao> {
  const agora = (dep.agora ?? (() => new Date()))();
  const backup = montarBackup(await dep.obras(), agora);
  const entrega = await dep.entregar(nomeDoBackup(agora), textoDoBackup(backup));
  if (entrega === "salvo") await dep.marcarBackup();
  return { entrega, total: backup.total };
}

// ---------- o que a tela diz ----------
export function fraseDaExportacao(r: Exportacao): string {
  if (r.entrega === "cancelado") return "Nada foi salvo: o arquivo não saiu do aparelho.";
  return r.total === 1 ? "Exportada 1 obra." : `Exportadas ${r.total} obras.`;
}

export function fraseDaFalhaDaExportacao(erro: unknown): string {
  if (erro instanceof NadaParaExportar) return erro.message;
  return "Não deu para exportar agora. Nada foi salvo.";
}
