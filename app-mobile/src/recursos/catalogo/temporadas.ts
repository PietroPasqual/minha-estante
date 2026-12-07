import type { NomeDeTipo } from "@/nucleo/tipos";
import { completarObra } from "@/recursos/catalogo/completar";
import { ambienteDaContagem, ambienteDoCatalogo } from "@/recursos/catalogo/contexto";
import type { Repositorio } from "@/recursos/estante/repositorio";
import { registrar } from "@/seguranca/logger";

// ---------- o mapa de temporadas da obra recém-adicionada ----------
// Sem o mapa, uma obra que conta os episódios corridos não sabe em que
// número cai o "T2:E3" que o streaming publica (ADR 0076). Quem chama não
// espera: a obra já está gravada, e salvar não depende da rede. Sem rede ou
// sem resposta, fica sem o mapa — a edição da obra ainda o busca.
//
// Só série e dorama: são os que o TMDB responde com temporadas.
export async function preencherTemporadas(
  repo: Pick<Repositorio, "porId" | "mudarCampos">,
  userId: string,
  obraId: string,
  nome: string,
  tipo: NomeDeTipo
): Promise<void> {
  if (tipo !== "serie" && tipo !== "dorama") return;
  try {
    const ambiente = { ...(await ambienteDoCatalogo()), ...ambienteDaContagem() };
    const r = await completarObra(nome, tipo, ambiente);
    if (r.estado !== "achou" || r.valor.temporadas.length === 0) return;
    // relida agora: a pessoa pode ter editado enquanto a rede respondia. A
    // obra que é UMA temporada conta de 1 e não usa o mapa.
    const obra = await repo.porId(userId, obraId);
    if (!obra || obra.temporada !== null || obra.volumes.length > 0) return;
    await repo.mudarCampos(userId, obraId, { volumes: r.valor.temporadas });
  } catch (erro) {
    registrar.aviso("o mapa de temporadas não veio", erro);
  }
}
