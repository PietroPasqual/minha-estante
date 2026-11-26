import { registrar } from "@/seguranca/logger";
import {
  sincronizar,
  type Descida,
  type Funcoes,
  type RemapearLocal,
  type Sincronizacao,
} from "@/sync/enviar";
import type { Fila } from "@/sync/fila";
import { criarPorteiro, deveSincronizar, type Ambiente, type Gatilho } from "@/sync/gatilhos";

export type Contexto = {
  fila: Fila;
  funcoes: Funcoes;
  userId: () => string | null;
  ambiente: () => Ambiente;
  processo: string;
  // A estante local recebe o id real de cada obra que subiu (ver
  // enviar.ts), e a descida roda na mesma trava, depois da subida. O
  // gatilho vai junto porque é ele que decide se a descida espera o
  // espaçamento ou vai agora (o `manual` e a sessão nova não esperam).
  remapearLocal?: RemapearLocal;
  descer?: (userId: string, gatilho: Gatilho) => Promise<Descida>;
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
      const userId = contexto.userId();
      const descer = contexto.descer;
      ultimoResultado = await sincronizar(
        contexto.fila,
        contexto.funcoes,
        userId,
        contexto.processo,
        {
          remapearLocal: contexto.remapearLocal,
          ...(descer && userId ? { descer: () => descer(userId, gatilho) } : {}),
        }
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
