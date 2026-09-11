import * as SQLite from "expo-sqlite";

import { NOME_DO_BANCO } from "@/dados/local";
import type { BancoLocal } from "@/sync/fila";

let aberto: SQLite.SQLiteDatabase | null = null;

async function db(): Promise<SQLite.SQLiteDatabase> {
  if (aberto) return aberto;
  aberto = await SQLite.openDatabaseAsync(NOME_DO_BANCO);
  return aberto;
}

// ---------- por que a transação não aninha ----------
// O `enfileirar` chama `pendentesDe`, que também poderia abrir transação.
// SQLite não aninha transação, e um `begin` dentro de outro é erro. O
// `withTransactionAsync` do expo-sqlite resolve isso por dentro; o
// contador aqui é a segunda tranca, para o caso de alguém chamar
// `transacao` de dentro de uma tarefa que já está numa.
let profundidade = 0;

export const banco: BancoLocal = {
  async executar(sql, params = []) {
    const conexao = await db();
    await conexao.runAsync(sql, ...(params as SQLite.SQLiteBindValue[]));
  },

  async primeira<T>(sql: string, params: readonly unknown[] = []) {
    const conexao = await db();
    return conexao.getFirstAsync<T>(sql, ...(params as SQLite.SQLiteBindValue[]));
  },

  async todas<T>(sql: string, params: readonly unknown[] = []) {
    const conexao = await db();
    return conexao.getAllAsync<T>(sql, ...(params as SQLite.SQLiteBindValue[]));
  },

  async transacao<T>(tarefa: () => Promise<T>) {
    if (profundidade > 0) return tarefa();
    const conexao = await db();
    profundidade += 1;
    try {
      let saida: T;
      await conexao.withTransactionAsync(async () => {
        saida = await tarefa();
      });
      return saida!;
    } finally {
      profundidade -= 1;
    }
  },
};

export function esquecerConexao(): void {
  aberto = null;
  profundidade = 0;
}
