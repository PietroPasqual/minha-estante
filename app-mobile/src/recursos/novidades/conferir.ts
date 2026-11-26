import type { Contagem } from "@/nucleo/catalogo/contagem";
import { diaLocal } from "@/nucleo/datas";
import type { ResultadoDaFonte } from "@/nucleo/novidades";
import type { NomeDeTipo } from "@/nucleo/tipos";
import type { Obra, Repositorio } from "@/recursos/estante/repositorio";

// ---------- a conferida diária de capítulos novos (Passo 9f, ADR 0032) ----------
// O `conferirSeNecessario` + `conferirNovidades` da web: no máximo uma vez
// por dia (o dia local), uma obra de cada vez, com uma pausa entre elas para
// não esbarrar no limite das APIs públicas. A obra que falha não leva as
// outras junto.
//
// Duas diferenças, as duas por ser celular:
//
// - **no máximo 100 obras por rodada**, as conferidas há mais tempo
//   primeiro (o rodízio mora em `alvoDaConferida`). Uma conta de produção
//   tem 598 obras no recorte; a web as conferiria todas de uma vez, o que
//   no celular são minutos de rede e bateria por dia. Com o rodízio, essa
//   conta passa por todas em seis dias, e a mediana (uma obra) em um;
// - **o que já foi conferido é gravado aos poucos** (a cada dez), e a
//   rodada para quando o app sai da frente — o JavaScript não roda em
//   segundo plano. Interrompida, ela NÃO marca o dia: a próxima abertura
//   continua de onde parou, porque o rodízio começa pelas mais antigas.
export const LIMITE_POR_RODADA = 100;
export const PAUSA_MS = 350;
export const GRAVA_A_CADA = 10;

export const chaveDoDia = (userId: string) => `novidades:ultima-rodada:${userId}`;

export type DepsDaConferida = {
  repo: Pick<Repositorio, "alvoDaConferida" | "registrarConferida">;
  local: {
    ler(chave: string): Promise<string | null>;
    gravar(chave: string, valor: string): Promise<void>;
  };
  contar: (nome: string, tipo: NomeDeTipo) => Promise<Contagem | null>;
  agora: () => number;
  esperar: (ms: number) => Promise<void>;
  // falso quando o app saiu da frente ou a conta mudou
  continuar: () => boolean;
};

export type ResumoDaConferida = {
  conferidas: number;
  comNovidade: number;
  atualizadas: number;
  completa: boolean;
};

export async function conferirNovidades(
  userId: string,
  deps: DepsDaConferida
): Promise<ResumoDaConferida | null> {
  const dia = diaLocal(deps.agora());
  if ((await deps.local.ler(chaveDoDia(userId))) === dia) return null;

  const { obras, conhecidos } = await deps.repo.alvoDaConferida(userId, LIMITE_POR_RODADA);
  // Estante vazia, ou ainda descendo: o dia NÃO é marcado, para a descida
  // que chegar daqui a pouco ainda ter a sua conferida hoje.
  if (!obras.length) return null;

  const resumo: ResumoDaConferida = {
    conferidas: 0,
    comNovidade: 0,
    atualizadas: 0,
    completa: false,
  };
  let lote: Obra[] = [];
  let resultados: Record<string, ResultadoDaFonte> = {};

  const gravar = async () => {
    if (!lote.length) return;
    const r = await deps.repo.registrarConferida(userId, lote, resultados, conhecidos);
    resumo.comNovidade += r.comNovidade;
    resumo.atualizadas += r.atualizadas;
    lote = [];
    resultados = {};
  };

  for (let i = 0; i < obras.length; i++) {
    if (!deps.continuar()) break;
    const obra = obras[i] as Obra;
    try {
      const r = await deps.contar(obra.name, obra.tipo);
      // Incerto (as fontes discordam) vem com total 0, e não grava nada.
      if (r && r.total > 0) resultados[obra.id] = { total: r.total, pub: r.pub };
    } catch {
      // a que falhar não leva as outras
    }
    lote.push(obra);
    resumo.conferidas += 1;
    if (lote.length >= GRAVA_A_CADA) await gravar();
    if (i < obras.length - 1) await deps.esperar(PAUSA_MS);
  }
  await gravar();

  resumo.completa = resumo.conferidas === obras.length;
  if (resumo.completa) await deps.local.gravar(chaveDoDia(userId), dia);
  return resumo;
}
