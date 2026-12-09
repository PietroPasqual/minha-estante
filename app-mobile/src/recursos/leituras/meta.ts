import { local as localDoAparelho, type Local } from "@/dados/local";
import { obterCliente } from "@/dados/supabase";
import { lembrarAlvo } from "@/nucleo/resumo";
import { semanaAtual } from "@/nucleo/meta";

// ---------- escolher a meta no primeiro uso ----------
// Até aqui o app só LIA `metas.alvo` (ver `baixarAlvo`): quem nunca abriu o
// site ficava com os 30 do banco sem ter escolhido nada. O primeiro uso
// pergunta, e grava aqui.
//
// ---------- por que não `upsert` como a web ----------
// O `salvarMeta` da web manda `alvo`, `semana` e `lidos` juntos, porque lá
// a barra é dona dos três. Aqui o app só escolhe o alvo: um `upsert` com a
// semana de hoje sobre a linha da semana passada carregaria o `lidos` dela
// para a semana nova. Então: muda só o alvo de quem já tem linha, e cria a
// linha, zerada, para quem não tem.
export const ALVOS_RAPIDOS = [5, 10, 20, 30] as const;

type Erro = { code?: string; message?: string } | null;

export type ClienteDaMeta = {
  mudarAlvo(userId: string, alvo: number): PromiseLike<{ mudou: boolean; error: Erro }>;
  criar(linha: {
    user_id: string;
    alvo: number;
    semana: string;
    lidos: number;
  }): PromiseLike<{ error: Erro }>;
};

const falha = (e: NonNullable<Erro>) =>
  Object.assign(new Error(e.message ?? "erro"), { code: e.code });

export async function gravarAlvo(
  cliente: ClienteDaMeta,
  userId: string,
  alvo: number,
  quando: Date = new Date()
): Promise<void> {
  // O mesmo limite da restrição do banco (`metas_alvo_check`).
  if (!Number.isInteger(alvo) || alvo < 1 || alvo > 9999) throw new Error("alvo fora do limite");

  const mudanca = await cliente.mudarAlvo(userId, alvo);
  if (mudanca.error) throw falha(mudanca.error);
  if (!mudanca.mudou) {
    const criada = await cliente.criar({
      user_id: userId,
      alvo,
      semana: semanaAtual(quando),
      lidos: 0,
    });
    // A linha pode ter nascido entre as duas idas (o site aberto ao mesmo
    // tempo): então ela existe, e mudar o alvo basta.
    if (criada.error?.code === "23505") {
      const deNovo = await cliente.mudarAlvo(userId, alvo);
      if (deNovo.error) throw falha(deNovo.error);
    } else if (criada.error) {
      throw falha(criada.error);
    }
  }
  // O recibo da aba Ler lê o alvo lembrado.
  lembrarAlvo(userId, alvo);
}

export const clienteDaMeta = (): ClienteDaMeta => {
  const cliente = obterCliente();
  return {
    async mudarAlvo(userId, alvo) {
      const { data, error } = await cliente
        .from("metas")
        .update({ alvo, updated_at: new Date().toISOString() })
        .eq("user_id", userId)
        .select("user_id");
      return { mudou: Array.isArray(data) && data.length > 0, error };
    },
    async criar(linha) {
      const { error } = await cliente.from("metas").insert(linha);
      return { error };
    },
  };
};

// ---------- a meta escolhida sem rede espera no aparelho ----------
// A escolha é de um toque, no primeiro minuto do app — às vezes no metrô.
// Desfazer o toque porque a rede caiu ensinaria que a escolha não vale;
// então ela fica guardada aqui, a barra já mostra o número, e a Home tenta
// mandar de novo a cada vez que lê a estante. Uma só por conta: a última
// escolha vence.
export const chaveDaMetaPendente = (userId: string) => `metas:pendente:${userId}`;

export async function guardarMetaPendente(
  userId: string,
  alvo: number,
  local: Local = localDoAparelho
): Promise<void> {
  await local.gravar(chaveDaMetaPendente(userId), String(alvo));
}

export async function lerMetaPendente(
  userId: string,
  local: Local = localDoAparelho
): Promise<number | null> {
  const n = Number(await local.ler(chaveDaMetaPendente(userId)));
  return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : null;
}

// Devolve o alvo que subiu, ou `null` quando não havia nada esperando. A
// falha sobe: quem chama decide (a Home segue com o número guardado).
export async function enviarMetaPendente(
  cliente: ClienteDaMeta,
  userId: string,
  local: Local = localDoAparelho
): Promise<number | null> {
  const alvo = await lerMetaPendente(userId, local);
  if (alvo === null) return null;
  await gravarAlvo(cliente, userId, alvo);
  await local.apagar(chaveDaMetaPendente(userId));
  return alvo;
}
