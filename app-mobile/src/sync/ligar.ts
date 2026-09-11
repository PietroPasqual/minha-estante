import { registrar } from "@/seguranca/logger";
import { sincronizar, type Funcoes, type Sincronizacao } from "@/sync/enviar";
import type { Fila } from "@/sync/fila";
import { criarPorteiro, deveSincronizar, type Ambiente, type Gatilho } from "@/sync/gatilhos";

export type Contexto = {
  fila: Fila;
  funcoes: Funcoes;
  userId: () => string | null;
  ambiente: () => Ambiente;
  processo: string;
};

export type Disparo = { gatilho: Gatilho; feito: boolean; porque?: string };

// ---------- o motivo de NÃO ter sincronizado é informação ----------
// Um disparo que não vira sincronização é o caso comum, não a exceção: o
// app abre sem rede, a rede pisca, o app volta para trás. Engolir isso em
// silêncio é o que faz "não sincronizou" virar um mistério — e é o que a
// tela de diagnóstico existe para responder.
export function criarSincronizador(contexto: Contexto) {
  const porteiro = criarPorteiro();
  let ultimo: Disparo | null = null;
  let ultimoResultado: Sincronizacao | null = null;

  async function disparar(gatilho: Gatilho): Promise<Disparo> {
    const decisao = deveSincronizar(gatilho, contexto.ambiente(), porteiro);
    if (!decisao.sim) {
      ultimo = { gatilho, feito: false, porque: decisao.porque };
      return ultimo;
    }

    try {
      ultimoResultado = await sincronizar(
        contexto.fila,
        contexto.funcoes,
        contexto.userId(),
        contexto.processo
      );
      ultimo = {
        gatilho,
        feito: ultimoResultado.ok,
        ...(ultimoResultado.ok ? {} : { porque: ultimoResultado.porque }),
      };
    } catch (erro) {
      // Uma falha AQUI não é falha de operação — é o próprio sincronizador
      // quebrando. Ela não pode contar tentativa contra a fila, senão um
      // defeito nosso mandaria alteração de gente para a quarentena.
      registrar.erro("o sincronizador falhou fora do laço", erro);
      ultimo = { gatilho, feito: false, porque: "erro-do-sincronizador" };
    }
    return ultimo;
  }

  return {
    disparar,
    ultimoDisparo: () => ultimo,
    ultimoResultado: () => ultimoResultado,
    esquecerEspacamento: () => porteiro.esquecer(),
  };
}

export type Sincronizador = ReturnType<typeof criarSincronizador>;
