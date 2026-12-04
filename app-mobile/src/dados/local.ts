import type * as SQLite from "expo-sqlite";

import { abrirConexao, esquecerAbertura } from "@/dados/conexao";

export { NOME_DO_BANCO } from "@/dados/conexao";

export type Local = {
  ler(chave: string): Promise<string | null>;
  gravar(chave: string, valor: string): Promise<void>;
  apagar(chave: string): Promise<void>;
};

// ---------- a mesma conexão do `banco.ts`, e a tabela criada uma vez ----------
// Antes, este arquivo abria o banco por conta própria, com a mesma corrida
// do `banco.ts` (ADR 0063). Agora a conexão é a de `conexao.ts`, e a
// criação da tabela também é guardada como promessa: duas leituras ao mesmo
// tempo esperam a mesma criação.
let pronta: Promise<SQLite.SQLiteDatabase> | null = null;

function abrir(): Promise<SQLite.SQLiteDatabase> {
  if (!pronta) {
    pronta = abrirConexao()
      .then(async (db) => {
        await db.execAsync(
          "create table if not exists marcas (chave text primary key not null, valor text not null)"
        );
        return db;
      })
      .catch((erro: unknown) => {
        pronta = null;
        throw erro;
      });
  }
  return pronta;
}

export const local: Local = {
  async ler(chave) {
    const db = await abrir();
    const linha = await db.getFirstAsync<{ valor: string }>(
      "select valor from marcas where chave = ?",
      chave
    );
    return linha ? linha.valor : null;
  },

  async gravar(chave, valor) {
    const db = await abrir();
    await db.runAsync(
      "insert into marcas (chave, valor) values (?, ?) on conflict(chave) do update set valor = excluded.valor",
      chave,
      valor
    );
  },

  async apagar(chave) {
    const db = await abrir();
    await db.runAsync("delete from marcas where chave = ?", chave);
  },
};

export function esquecerBanco(): void {
  pronta = null;
  esquecerAbertura();
}
