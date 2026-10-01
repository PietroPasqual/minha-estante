import { banco } from "@/dados/banco";
import { criarRepositorioDaSessao, type RepositorioDaSessao } from "@/recursos/sessao/repositorio";

// O mesmo desenho do recursos/estante/contexto.ts: preparado uma vez, e uma
// falha ao preparar não vira promessa rejeitada para sempre.
let preparado: Promise<RepositorioDaSessao> | null = null;

export async function obterRepositorioDaSessao(): Promise<RepositorioDaSessao> {
  if (!preparado) {
    const repo = criarRepositorioDaSessao(banco);
    preparado = repo
      .preparar()
      .then(() => repo)
      .catch((erro: unknown) => {
        preparado = null;
        throw erro;
      });
  }
  return preparado;
}
