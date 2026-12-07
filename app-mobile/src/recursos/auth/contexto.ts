import { local } from "@/dados/local";
import { cofre, CHAVE_DA_SESSAO, obterCliente } from "@/dados/supabase";
import { chaveDoAvisoDoLinkAntigo } from "@/nucleo/compartilhar";
import { chaveDaCoruja, chaveDasContagens, chaveDoBackup } from "@/recursos/conquistas/contagens";
import { chaveDasPreferencias } from "@/nucleo/gostos";
import { esquecerCacheDeBusca, obterCacheDeBusca } from "@/recursos/catalogo/contexto";
import type {
  ClienteDeAuth,
  ClienteDeExclusao,
  Faxina,
  FaxinaDaConta,
} from "@/recursos/auth/servico";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { chaveDoDia } from "@/recursos/novidades/conferir";
import { chaveDoVinculo } from "@/nucleo/vinculos";
import { chaveDoNivel, chaveDoPerfil } from "@/recursos/perfil/servico";
import { obterFila } from "@/sync/contexto";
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

// Apagar é diferente de sair: aqui a conta não existe mais, então as linhas
// dela também não devem existir. Cada parte engole a própria falha — o Auth
// já foi apagado quando isto roda, e estourar agora daria um erro depois de
// a conta já ter sumido.
export const faxinaDaConta = (): FaxinaDaConta => ({
  async tudoDaConta(userId) {
    try {
      await (await obterRepositorio()).limparConta(userId);
    } catch (erro) {
      registrar.erro("não deu para apagar a estante local da conta", erro);
    }
    try {
      await (await obterFila()).limparConta(userId);
    } catch (erro) {
      registrar.erro("não deu para apagar a fila da conta", erro);
    }
    // As marcas da conta no aparelho: o que ela dispensou e escolheu na
    // Descobrir (Passo 9g), o dia da última conferida (Passo 9f), o aviso
    // do link antigo já dispensado (Passo 9j), das conquistas (Passo 12b)
    // as contagens guardadas e a marca da Coruja e, do perfil (Passo 12c),
    // a última linha e os totais do nível.
    for (const chave of [
      chaveDasPreferencias(userId),
      chaveDoDia(userId),
      chaveDoAvisoDoLinkAntigo(userId),
      chaveDasContagens(userId),
      chaveDaCoruja(userId),
      chaveDoBackup(userId),
      chaveDoPerfil(userId),
      chaveDoNivel(userId),
      chaveDoVinculo(userId),
    ]) {
      try {
        await local.apagar(chave);
      } catch (erro) {
        registrar.erro("não deu para apagar uma marca da conta", erro);
      }
    }
  },
});
