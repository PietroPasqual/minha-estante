import * as SQLite from "expo-sqlite";

import { NOME_DO_BANCO } from "@/dados/local";
import { registrar } from "@/seguranca/logger";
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
//
// ---------- o contador sobe ANTES de qualquer espera (Passo 16f, ADR 0061) ----------
// Ele subia depois do `await db()`. Quando a rede volta, a descida, a
// fila, a história e a conferida gravam ao mesmo tempo: duas transações
// passavam juntas pela pergunta "já há uma?", as duas mandavam `BEGIN`, a
// segunda falhava — e o `ROLLBACK` dela desfazia a PRIMEIRA, que seguia
// gravando fora de transação e falhava no `COMMIT`. Foi o que o dono viu
// no terceiro APK depois de uma queda de rede.
let profundidade = 0;

// ---------- a leitura que esbarra numa gravação tenta de novo ----------
// Uma leitura não muda nada, então repeti-la é seguro. Só os erros de
// "ocupado agora" voltam (trava, transação, interrupção); um erro de SQL
// de verdade sobe na primeira, para ninguém esconder um defeito atrás de
// três tentativas.
const TRANSITORIO = /locked|busy|abort|interrupt|transaction|in progress/i;
export const ESPERAS_DA_LEITURA = [80, 250, 600] as const;

const esperar = (ms: number) => new Promise<void>((pronto) => setTimeout(pronto, ms));

export function ehTransitorio(erro: unknown): boolean {
  const texto = erro instanceof Error ? erro.message : String(erro ?? "");
  return TRANSITORIO.test(texto);
}

async function lerComCalma<T>(ler: () => Promise<T>): Promise<T> {
  for (let tentativa = 0; ; tentativa += 1) {
    try {
      return await ler();
    } catch (erro) {
      const espera = ESPERAS_DA_LEITURA[tentativa];
      if (espera === undefined || !ehTransitorio(erro)) throw erro;
      await esperar(espera);
    }
  }
}

export const banco: BancoLocal = {
  async executar(sql, params = []) {
    const conexao = await db();
    await conexao.runAsync(sql, ...(params as SQLite.SQLiteBindValue[]));
  },

  async primeira<T>(sql: string, params: readonly unknown[] = []) {
    return lerComCalma(async () => {
      const conexao = await db();
      return conexao.getFirstAsync<T>(sql, ...(params as SQLite.SQLiteBindValue[]));
    });
  },

  async todas<T>(sql: string, params: readonly unknown[] = []) {
    return lerComCalma(async () => {
      const conexao = await db();
      return conexao.getAllAsync<T>(sql, ...(params as SQLite.SQLiteBindValue[]));
    });
  },

  async transacao<T>(tarefa: () => Promise<T>) {
    if (profundidade > 0) return tarefa();
    profundidade += 1;
    try {
      const conexao = await db();
      // ---------- uma transação órfã é fechada, e não desfeita ----------
      // Com o contador em zero, nenhuma transação nossa está aberta. Se o
      // SQLite diz que há uma, ela ficou de uma colisão antiga: o que foi
      // gravado nela já foi dado como feito, então ela é CONFIRMADA — e o
      // `BEGIN` de agora não falha por causa dela.
      if (conexao.isInTransactionSync()) {
        registrar.aviso("havia uma transação órfã no banco; confirmada antes da nova");
        await conexao.execAsync("COMMIT");
      }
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
