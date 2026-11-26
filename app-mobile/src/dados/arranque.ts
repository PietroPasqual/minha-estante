import * as Crypto from "expo-crypto";

import { config } from "@/dados/config";
import { local } from "@/dados/local";
import { CHAVE_DA_SESSAO, cofre } from "@/dados/supabase";
import { CHAVE_DA_MARCA, conferirInstalacao } from "@/seguranca/instalacao";
import { registrar } from "@/seguranca/logger";

export type Arranque = { instalacaoId: string | null; limpouHeranca: boolean };

export async function arrancar(): Promise<Arranque> {
  if (!config.ok) return { instalacaoId: null, limpouHeranca: false };

  try {
    const marca = {
      ler: () => local.ler(CHAVE_DA_MARCA),
      gravar: (valor: string) => local.gravar(CHAVE_DA_MARCA, valor),
    };

    const { limpou, instalacaoId } = await conferirInstalacao(marca, cofre, [CHAVE_DA_SESSAO], () =>
      Crypto.randomUUID()
    );

    if (limpou) registrar.aviso("instalação nova: a sessão herdada do keystore foi apagada");
    return { instalacaoId, limpouHeranca: limpou };
  } catch (erro) {
    registrar.erro("o arranque falhou", erro);
    return { instalacaoId: null, limpouHeranca: false };
  }
}
