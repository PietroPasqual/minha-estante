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
import { gatilhoDoEstado, type Gatilho } from "@/sync/gatilhos";
import { criarSincronizador, type Sincronizador } from "@/sync/ligar";

export type EstadoDaSync = {
  disparar: (gatilho: Gatilho) => void;
  pronto: boolean;
};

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
      const gatilho = gatilhoDoEstado(estado);
      if (gatilho) void sincronizador.current?.disparar(gatilho);
    });

    return () => {
      vivo = false;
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
