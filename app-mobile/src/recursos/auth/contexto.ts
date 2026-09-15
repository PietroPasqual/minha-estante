import { cofre, CHAVE_DA_SESSAO, obterCliente } from "@/dados/supabase";
import { esquecerCacheDeBusca, obterCacheDeBusca } from "@/recursos/catalogo/contexto";
import type { ClienteDeAuth, ClienteDeExclusao, Faxina } from "@/recursos/auth/servico";
import { registrar } from "@/seguranca/logger";

export const clienteDeAuth = (): ClienteDeAuth => obterCliente().auth as unknown as ClienteDeAuth;

export const clienteDeExclusao = (): ClienteDeExclusao => ({
  async invocar(nome, corpo) {
    return obterCliente().functions.invoke(nome, { body: corpo });
  },
});

// Cada faxina engole a própria falha e registra: uma que estourasse deixaria
// o `signOut` sem acontecer, e a pessoa continuaria dentro depois de pedir
// para sair — que é o pior resultado possível aqui.
export const faxinaDeSaida = (): Faxina => ({
  async cofre() {
    try {
      await cofreDaSessao().apagar(CHAVE_DA_SESSAO);
    } catch (erro) {
      registrar.erro("não deu para apagar a sessão do cofre", erro);
    }
  },
  async cacheDeBusca() {
    try {
      await (await obterCacheDeBusca()).limpar();
      esquecerCacheDeBusca();
    } catch (erro) {
      registrar.aviso("não deu para limpar o cache de busca", erro);
    }
  },
});

const cofreDaSessao = () => cofre;
