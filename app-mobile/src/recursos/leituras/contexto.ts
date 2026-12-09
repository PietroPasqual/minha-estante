import { config } from "@/dados/config";
import { tabelasDoSupabase } from "@/dados/obras";
import { obterCliente } from "@/dados/supabase";
import { lembrarAlvo, marcarRecarga, valeRecarregar } from "@/nucleo/resumo";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { JANELA_EM_DIAS, baixarAlvo, baixarLeituras } from "@/recursos/leituras/baixar";

// ---------- a recarga melhora o número, e nunca o apaga ----------
// Se o servidor não responde, a tela continua mostrando o que o aparelho
// sabe — que é o que a pessoa acabou de fazer. Devolver lista vazia num erro
// diria "você não leu nada", que é a mentira mais cara desta tela. Por isso
// esta função ESTOURA em vez de devolver zero: quem chama decide o que
// mostrar, e o que ele mostra é o que já estava lá.
export type Recarga = { absorvidas: number; alvo: number | null };

export async function recarregarHistoria(
  userId: string,
  agora = Date.now()
): Promise<Recarga | null> {
  if (!config.ok || !valeRecarregar(userId, agora)) return null;
  marcarRecarga(userId, agora);
  const tabelas = tabelasDoSupabase(obterCliente());
  const [linhas, alvo] = await Promise.all([
    baixarLeituras(tabelas, agora, JANELA_EM_DIAS),
    baixarAlvo(tabelas, userId),
  ]);
  // O recibo da aba Ler lê o alvo daqui, sem recarregar de novo.
  lembrarAlvo(userId, alvo);
  const repo = await obterRepositorio();
  return { absorvidas: await repo.leituras.absorver(userId, linhas), alvo };
}
