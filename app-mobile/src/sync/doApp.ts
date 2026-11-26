import { funcoesDeSync, type Tabelas } from "@/dados/obras";
import { avisarEstante } from "@/recursos/estante/avisos";
import { descerEstante } from "@/recursos/estante/descer";
import type { Repositorio } from "@/recursos/estante/repositorio";
import type { Fila } from "@/sync/fila";
import type { Ambiente } from "@/sync/gatilhos";
import type { Contexto } from "@/sync/ligar";

// ---------- a ligação do sincronizador, fora do hook ----------
// Esta montagem morava dentro do `useSincronizacao`, onde nenhum teste
// alcança — e foi exatamente ali que dois defeitos passaram: o dono das
// operações congelado na montagem (as funções recebiam o `userId` como
// texto, e numa instalação nova ele era ""), e o remapeamento da estante
// local, que existia e ninguém chamava. Aqui ela é uma função comum, e o
// teste de ponta a ponta (sync-do-app.test.ts) monta o sincronizador do
// app de verdade contra um servidor de mentira que recusa o que o
// Postgres recusaria.
export function contextoDoApp({
  fila,
  tabelas,
  repo,
  userId,
  ambiente,
  processo,
}: {
  fila: Fila;
  tabelas: Tabelas;
  repo: () => Promise<Repositorio>;
  userId: () => string | null;
  ambiente: () => Ambiente;
  processo: string;
}): Contexto {
  return {
    fila,
    // O dono é perguntado a cada envio (ver dados/obras.ts).
    funcoes: funcoesDeSync(tabelas, userId),
    userId,
    ambiente,
    processo,
    async remapearLocal(dono, de, para) {
      await (await repo()).remapear(dono, de, para);
      avisarEstante(dono);
    },
    async descer(dono, gatilho) {
      return descerEstante({ tabelas, repo: await repo(), userId: dono, gatilho });
    },
  };
}
