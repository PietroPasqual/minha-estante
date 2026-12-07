import NetInfo from "@react-native-community/netinfo";
import * as Crypto from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";

import { config } from "@/dados/config";
import { tabelasDoSupabase } from "@/dados/obras";
import { obterCliente } from "@/dados/supabase";
import { registrar } from "@/seguranca/logger";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { obterFila } from "@/sync/contexto";
import { contextoDoApp } from "@/sync/doApp";
import type { Gatilho } from "@/sync/gatilhos";
import { criarSincronizador, type Sincronizador } from "@/sync/ligar";

export type EstadoDaSync = {
  disparar: (gatilho: Gatilho) => void;
  pronto: boolean;
};

// ---------- o sincronizador da Raiz, para o "puxar para atualizar" ----------
// As telas não montam um sincronizador próprio (cada um escutaria a rede e o
// primeiro plano por conta): o primeiro que existe — o da Raiz — fica aqui, e
// quem puxa a lista pede para ele. Sem ele (sem sessão, sem configuração), não
// há o que sincronizar e a promessa resolve na hora.
let ativo: Sincronizador | null = null;

export async function sincronizarAgora(): Promise<void> {
  await ativo?.disparar("manual");
}

export function useSincronizacao(): EstadoDaSync {
  const [pronto, setPronto] = useState(false);
  const sincronizador = useRef<Sincronizador | null>(null);
  const ambiente = useRef({ temRede: true, emPrimeiroPlano: true, temSessao: false });

  useEffect(() => {
    if (!config.ok) return undefined;

    let vivo = true;
    const cliente = obterCliente();
    const processo = Crypto.randomUUID();

    const montar = async () => {
      const fila = await obterFila();
      const { data } = await cliente.auth.getSession();
      let userId = data.session?.user.id ?? null;
      ambiente.current.temSessao = Boolean(userId);

      sincronizador.current = criarSincronizador(
        contextoDoApp({
          fila,
          tabelas: tabelasDoSupabase(cliente),
          repo: obterRepositorio,
          userId: () => userId,
          ambiente: () => ({ ...ambiente.current }),
          processo,
        })
      );
      if (!ativo) ativo = sincronizador.current;

      // ---------- a sessão restaurada é um gatilho, e o primeiro ----------
      // O app abre, lê a sessão do cofre e só então sabe de quem é a fila.
      // Sincronizar antes disso seria sincronizar sem dono.
      const { data: inscricao } = cliente.auth.onAuthStateChange((_evento, sessao) => {
        const antes = userId;
        userId = sessao?.user.id ?? null;
        ambiente.current.temSessao = Boolean(userId);
        if (userId && userId !== antes) {
          // Trocou de conta: a janela de espaçamento não vale mais, porque
          // a fila que interessa agora é outra.
          sincronizador.current?.esquecerEspacamento();
          void sincronizador.current?.disparar("sessao-restaurada");
        }
      });

      if (!vivo) {
        inscricao.subscription.unsubscribe();
        return () => {};
      }
      setPronto(true);
      return () => inscricao.subscription.unsubscribe();
    };

    let desfazerAuth: (() => void) | null = null;
    void montar()
      .then((f) => {
        desfazerAuth = f;
      })
      .catch((erro) => registrar.erro("não foi possível montar o sincronizador", erro));

    const semRede = NetInfo.addEventListener((estado) => {
      const tinha = ambiente.current.temRede;
      ambiente.current.temRede = Boolean(estado.isConnected);
      if (!tinha && ambiente.current.temRede) void sincronizador.current?.disparar("rede-voltou");
    });

    const semEstado = AppState.addEventListener("change", (estado: AppStateStatus) => {
      ambiente.current.emPrimeiroPlano = estado === "active";
      if (estado === "active") void sincronizador.current?.disparar("primeiro-plano");
    });

    return () => {
      vivo = false;
      if (ativo && ativo === sincronizador.current) ativo = null;
      desfazerAuth?.();
      semRede();
      semEstado.remove();
    };
  }, []);

  return {
    pronto,
    disparar: (gatilho) => void sincronizador.current?.disparar(gatilho),
  };
}
