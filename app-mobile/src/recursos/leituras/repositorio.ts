import { semanaAtual } from "@/nucleo/meta";
import type { Leitura } from "@/nucleo/streak";
import type { BancoLocal } from "@/sync/fila";

// ---------- a história mora no aparelho ----------
// A meta da semana, a sequência e o gráfico não são um contador que alguém
// incrementa: são a SOMA das leituras. A web mantém um contador separado
// porque não tem as leituras no navegador, e pagou por isso — "coloca e
// tira, e o contador semanal contabiliza" é o relato do dono sobre um `+1`
// seguido de `−1` que deixava +1 na barra para sempre.
//
// Aqui as linhas estão no SQLite, então o número é derivado a cada leitura
// da tela. Não há contador para sair de sincronia, e a devolução de um
// capítulo é só uma linha a menos na soma.
export const ESQUEMA_DAS_LEITURAS = [
  `create table if not exists leituras (
     id text not null,
     user_id text not null,
     obra_id text not null,
     delta real not null,
     created_at text not null,
     primary key (id, user_id)
   )`,
  `create index if not exists leituras_por_conta on leituras (user_id, created_at desc)`,
];

export type LinhaLocal = { id: string; obraId: string; delta: number; createdAt: string };

type Linha = { id: string; obra_id: string; delta: number; created_at: string };

export function criarLeituras(banco: BancoLocal) {
  async function preparar(): Promise<void> {
    for (const sql of ESQUEMA_DAS_LEITURAS) await banco.executar(sql);
  }

  // ---------- `or ignore` é o que faz a cópia do servidor não contar duas vezes ----------
  // O `id` é o mesmo `opId` que a fila manda como chave primária da linha em
  // `leituras`. Quando a mesma leitura volta do servidor na recarga, ela
  // esbarra na própria chave e nada acontece. Sem isso, um `+1` offline
  // viraria dois capítulos na meta assim que o celular achasse rede.
  async function registrar(userId: string, l: LinhaLocal): Promise<void> {
    await banco.executar(
      `insert or ignore into leituras (id, user_id, obra_id, delta, created_at)
       values (?, ?, ?, ?, ?)`,
      [l.id, userId, l.obraId, l.delta, l.createdAt]
    );
  }

  async function absorver(userId: string, linhas: readonly LinhaLocal[]): Promise<number> {
    if (linhas.length === 0) return 0;
    return banco.transacao(async () => {
      for (const l of linhas) await registrar(userId, l);
      return linhas.length;
    });
  }

  async function desde(userId: string, desdeIso: string): Promise<Leitura[]> {
    const linhas = await banco.todas<{ delta: number; created_at: string }>(
      `select delta, created_at from leituras
        where user_id = ? and created_at >= ?
        order by created_at desc`,
      [userId, desdeIso]
    );
    return linhas.map((l) => ({ delta: l.delta, created_at: l.created_at }));
  }

  // As leituras recentes COM a obra: os "últimos progressos" da Pilha
  // precisam saber de qual obra é cada +1, e o `desde` não traz isso.
  async function recentes(userId: string, desdeIso: string): Promise<LinhaLocal[]> {
    const linhas = await banco.todas<Linha>(
      `select id, obra_id, delta, created_at from leituras
        where user_id = ? and created_at >= ?
        order by created_at desc`,
      [userId, desdeIso]
    );
    return linhas.map((l) => ({
      id: l.id,
      obraId: l.obra_id,
      delta: l.delta,
      createdAt: l.created_at,
    }));
  }

  async function todasDaObra(userId: string, obraId: string): Promise<Linha[]> {
    return banco.todas<Linha>(
      `select id, obra_id, delta, created_at from leituras
        where user_id = ? and obra_id = ? order by created_at asc`,
      [userId, obraId]
    );
  }

  // A leitura de uma obra apagada não tem para onde ir: a FK de `leituras`
  // no servidor é `on delete cascade`, e a cópia local segue a mesma regra.
  async function apagarDaObra(userId: string, obraId: string): Promise<void> {
    await banco.executar("delete from leituras where user_id = ? and obra_id = ?", [
      userId,
      obraId,
    ]);
  }

  // ---------- quanto esta obra ainda pode devolver nesta semana ----------
  // A devolução é limitada ao que ESTA obra colocou na semana. Sem o teto,
  // apertar `−` numa obra lida na semana passada tiraria da barra de agora
  // capítulos que ela nunca pôs lá. É a mesma regra do `ajustarLeitura` da
  // web, com a diferença de que o saldo sai das próprias linhas em vez de um
  // registro de crédito separado.
  async function saldoDaSemana(userId: string, obraId: string, agora: Date): Promise<number> {
    const semana = semanaAtual(agora);
    const linhas = await banco.todas<{ delta: number; created_at: string }>(
      "select delta, created_at from leituras where user_id = ? and obra_id = ?",
      [userId, obraId]
    );
    const soma = linhas
      .filter((l) => semanaAtual(new Date(l.created_at)) === semana)
      .reduce((total, l) => total + Number(l.delta), 0);
    return Math.max(0, soma);
  }

  async function remapear(userId: string, de: string, para: string): Promise<void> {
    await banco.executar("update leituras set obra_id = ? where user_id = ? and obra_id = ?", [
      para,
      userId,
      de,
    ]);
  }

  async function limparConta(userId: string): Promise<void> {
    await banco.executar("delete from leituras where user_id = ?", [userId]);
  }

  return {
    preparar,
    registrar,
    absorver,
    desde,
    recentes,
    todasDaObra,
    apagarDaObra,
    saldoDaSemana,
    remapear,
    limparConta,
  };
}

export type Leituras = ReturnType<typeof criarLeituras>;
