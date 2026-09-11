import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";

import { config } from "@/dados/config";
import { criarCofre, type Cofre } from "@/seguranca/cofre";

export const CHAVE_DA_SESSAO = "estanty.sessao";

export const cofre: Cofre = criarCofre(SecureStore);

type ArmazenamentoDoSupabase = {
  getItem(chave: string): Promise<string | null>;
  setItem(chave: string, valor: string): Promise<void>;
  removeItem(chave: string): Promise<void>;
};

export function armazenamentoNoCofre(usado: Cofre): ArmazenamentoDoSupabase {
  return {
    getItem: (chave) => usado.ler(chave),
    setItem: (chave, valor) => usado.gravar(chave, valor),
    removeItem: (chave) => usado.apagar(chave),
  };
}

export type EstadoDoApp = "active" | "background" | "inactive" | "unknown" | "extension";

export type Renovacao = { comecar(): void; parar(): void };

export function aplicarEstado(estado: EstadoDoApp, renovacao: Renovacao): void {
  if (estado === "active") renovacao.comecar();
  else renovacao.parar();
}

let cliente: SupabaseClient | null = null;

export function obterCliente(): SupabaseClient {
  if (!config.ok) {
    throw new Error("configuração incompleta: o cliente do Supabase não deve ser criado");
  }
  if (cliente) return cliente;

  cliente = createClient(config.url, config.chaveAnonima, {
    auth: {
      storage: armazenamentoNoCofre(cofre),
      storageKey: CHAVE_DA_SESSAO,
      autoRefreshToken: false,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return cliente;
}

export function esquecerCliente(): void {
  cliente = null;
}
