import type { Tabelas } from "@/dados/obras";
import { avisarEstante } from "@/recursos/estante/avisos";
import { juntarNotas, lerEstante, lerNotas, peneirarObras } from "@/recursos/estante/baixar";
import type { Repositorio } from "@/recursos/estante/repositorio";
import type { Descida } from "@/sync/enviar";
import type { Gatilho } from "@/sync/gatilhos";

// ---------- a estante desce, e não só sobe ----------
// Até aqui o app só subia: quem instalava começava com a estante vazia, e
// quem editava na web nunca via a edição no celular. A descida roda dentro
// da rodada de sincronização, DEPOIS da subida e na mesma trava (ver
// sync/enviar.ts), e a conciliação decide o que gravar sem pisar no que
// ainda não subiu (ver nucleo/conciliar.ts).
//
// Mesmo espaçamento da recarga da história (nucleo/resumo.ts): o app volta
// ao primeiro plano o tempo todo, e a estante muda poucas vezes por dia.
export const ESPACAMENTO_DA_DESCIDA_MS = 5 * 60_000;

// O `manual` é a pessoa pedindo, e a sessão nova é a primeira abertura —
// inclusive a de quem vem da web com a estante cheia. Nenhum dos dois
// espera.
const SEM_ESPERA: readonly Gatilho[] = ["manual", "sessao-restaurada"];

const ultima = new Map<string, number>();

export function esquecerDescidas(): void {
  ultima.clear();
}

// ---------- a estante já desceu nesta sessão? (Passo 9i, ADR 0035) ----------
// A prévia da importação compara a lista de fora com a estante DO
// APARELHO. Antes da primeira descida, o que a pessoa tem na web ainda não
// está aqui, e tudo pareceria novo — setecentas obras repetidas de uma vez.
export const jaDesceu = (userId: string): boolean => ultima.has(userId);

// Por conta, como a recarga: trocar de conta não herda a espera da outra.
export function valeDescer(
  userId: string,
  gatilho: Gatilho,
  agora: number,
  espacamento = ESPACAMENTO_DA_DESCIDA_MS
): boolean {
  if (SEM_ESPERA.includes(gatilho)) return true;
  const antes = ultima.get(userId);
  return antes === undefined || agora - antes >= espacamento;
}

// ---------- a marca é posta só depois de dar certo ----------
// A recarga da história marca antes de tentar; aqui não. Uma descida que
// falhou por rede não pode travar a próxima por cinco minutos: é
// justamente a pessoa que acabou de instalar, olhando a estante vazia.
export async function descerEstante({
  tabelas,
  repo,
  userId,
  gatilho,
  agora = Date.now(),
}: {
  tabelas: Tabelas;
  repo: Repositorio;
  userId: string;
  gatilho: Gatilho;
  agora?: number;
}): Promise<Descida> {
  if (!valeDescer(userId, gatilho, agora)) return { feita: false, porque: "espacamento" };

  // As duas leituras ANTES de conciliar: se a das anotações falhar, nada
  // é gravado — melhor descer da próxima vez do que conciliar sem o texto.
  const obras = peneirarObras(await lerEstante(tabelas, userId), agora);
  const servidor = juntarNotas(obras, await lerNotas(tabelas, userId));
  const r = await repo.receberDoServidor(userId, servidor);
  ultima.set(userId, agora);

  if (r.gravadas || r.apagadas || r.remapeadas) avisarEstante(userId);
  return {
    feita: true,
    recebidas: servidor.length,
    gravadas: r.gravadas,
    apagadas: r.apagadas,
    remapeadas: r.remapeadas,
  };
}
