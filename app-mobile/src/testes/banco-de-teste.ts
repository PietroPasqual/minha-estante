import { DatabaseSync } from "node:sqlite";

import type { BancoLocal } from "@/sync/fila";

// ---------- o SQLite de verdade, em memória ----------
// O mesmo `node:sqlite` que os outros testes usam, com a transação do
// `banco.transacao` do app (uma por vez; a aninhada roda dentro da de
// fora). Oito arquivos têm uma cópia disto; os novos importam daqui.
export function bancoDeTeste(): BancoLocal & { fechar(): void } {
  const db = new DatabaseSync(":memory:");
  let dentro = false;
  return {
    async executar(sql, params = []) {
      db.prepare(sql).run(...(params as never[]));
    },
    async primeira<T>(sql: string, params: readonly unknown[] = []) {
      return ((db.prepare(sql).get(...(params as never[])) as T) ?? null) as T | null;
    },
    async todas<T>(sql: string, params: readonly unknown[] = []) {
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    async transacao<T>(tarefa: () => Promise<T>) {
      if (dentro) return tarefa();
      dentro = true;
      db.exec("begin immediate");
      try {
        const r = await tarefa();
        db.exec("commit");
        return r;
      } catch (e) {
        db.exec("rollback");
        throw e;
      } finally {
        dentro = false;
      }
    },
    fechar: () => db.close(),
  };
}
