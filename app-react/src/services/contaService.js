// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: apagar a conta ----------
// A exclusão não pode acontecer no navegador: apagar o usuário do Auth é
// `auth.admin.deleteUser()`, e isso exige a service-role key — a chave
// que ignora RLS e abre o banco inteiro. Ela não pode existir no
// JavaScript, porque qualquer visitante a leria.
//
// Então a exclusão é uma Edge Function, e este arquivo é só a porta.
// Quem decide o que apagar, e em que ordem, é
// `supabase/functions/apagar-conta/plano.ts`.

// ---------- a função pode não estar publicada ----------
// E hoje ela NÃO está: o `plano.ts` entrou no #240, a casca ainda não.
// Publicá-la exige a service-role key num secret, que não é decisão de
// código.
//
// Este serviço trata isso como estado esperado, e não como erro
// genérico, pelo mesmo motivo do `estruturaPastasAusente` no
// `pastaService`: um banco (ou um projeto) que ainda não recebeu a
// última publicação tem de dizer o que falta, e não "algo deu errado".
export const EXCLUSAO_NAO_PUBLICADA = "exclusao-nao-publicada";

/** @param {{status?: number, name?: string, context?: {status?: number}}|null|undefined} erro */
const naoPublicada = (erro) => {
  const status = erro?.status ?? erro?.context?.status;
  // 404 é a função que não existe. O `FunctionsFetchError` cobre o caso
  // em que o gateway devolve algo que o cliente nem consegue ler.
  return status === 404 || erro?.name === "FunctionsFetchError";
};

/**
 * Apaga a conta de quem está logado.
 *
 * Não recebe id nenhum de propósito: a função lê o `sub` do token. Ver o
 * `contaAApagar` do `plano.ts` — mandar um `user_id` daqui não mudaria
 * nada lá, e oferecer o parâmetro aqui sugeriria que mudaria.
 *
 * @returns {Promise<{ apagado: string[], faltou: string[] }>}
 */
export async function apagarConta() {
  const { data, error } = await sb.functions.invoke("apagar-conta", { body: {} });

  if (error) {
    if (naoPublicada(error)) {
      const e = /** @type {Error & { code?: string }} */ (
        new Error(
          "A exclusão de conta ainda não foi publicada neste projeto. " + "Nada foi apagado."
        )
      );
      e.code = EXCLUSAO_NAO_PUBLICADA;
      throw e;
    }
    throw error;
  }

  // A função devolve o que deu e o que não deu (seção 5 do plano). A
  // tela mostra o que faltou em vez de dizer "conta apagada" — dizer que
  // apagou quando sobrou coisa é a mentira mais cara que esta tela pode
  // contar.
  return {
    apagado: Array.isArray(data?.apagado) ? data.apagado : [],
    faltou: Array.isArray(data?.faltou) ? data.faltou : [],
  };
}
