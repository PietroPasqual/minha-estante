import * as SQLite from "expo-sqlite";

export const NOME_DO_BANCO = "estanty.db";

export type Local = {
  ler(chave: string): Promise<string | null>;
  gravar(chave: string, valor: string): Promise<void>;
  apagar(chave: string): Promise<void>;
};

let banco: SQLite.SQLiteDatabase | null = null;

async function abrir(): Promise<SQLite.SQLiteDatabase> {
  if (banco) return banco;
  banco = await SQLite.openDatabaseAsync(NOME_DO_BANCO);
  await banco.execAsync(
    "create table if not exists marcas (chave text primary key not null, valor text not null)"
  );
  return banco;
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
  banco = null;
}
