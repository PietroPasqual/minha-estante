import type { Pendencia } from "@/nucleo/conciliar";
import {
  consolidar,
  marcarFalha,
  type ErroBruto,
  type Operacao,
  type TipoDeOperacao,
} from "@/nucleo/fila-regras";

export type BancoLocal = {
  executar(sql: string, params?: readonly unknown[]): Promise<void>;
  primeira<T>(sql: string, params?: readonly unknown[]): Promise<T | null>;
  todas<T>(sql: string, params?: readonly unknown[]): Promise<T[]>;
  transacao<T>(tarefa: () => Promise<T>): Promise<T>;
};

export const ESQUEMA = [
  `create table if not exists fila (
     n integer primary key autoincrement,
     user_id text not null,
     tipo text not null,
     id text,
     tmp text,
     obra_id text,
     op_id text,
     campos text not null,
     criado_em integer not null,
     tentativas integer not null default 0,
     classe text,
     ultimo_erro text,
     ultima_tentativa integer,
     proxima_tentativa integer,
     quarentena integer not null default 0,
     no_ar integer not null default 0
   )`,
  `create index if not exists fila_por_conta on fila (user_id, quarentena, proxima_tentativa)`,
  `create table if not exists travas (
     nome text primary key not null,
     dono text not null,
     expira_em integer not null
   )`,
];

export const VALIDADE_DA_TRAVA_MS = 2 * 60_000;

type Linha = {
  n: number;
  tipo: TipoDeOperacao;
  id: string | null;
  tmp: string | null;
  obra_id: string | null;
  op_id: string | null;
  campos: string;
  tentativas: number;
  quarentena: number;
  no_ar: number;
};

const paraOperacao = (l: Linha): Operacao => ({
  n: l.n,
  tipo: l.tipo,
  id: l.id,
  tmp: l.tmp,
  obraId: l.obra_id,
  campos: JSON.parse(l.campos) as Record<string, unknown>,
  noAr: l.no_ar === 1,
});

export type NovaOperacao = {
  tipo: TipoDeOperacao;
  id?: string | null;
  tmp?: string | null;
  obraId?: string | null;
  opId?: string | null;
  campos?: Record<string, unknown>;
};

export function criarFila(banco: BancoLocal, agora: () => number = Date.now) {
  async function preparar(): Promise<void> {
    for (const sql of ESQUEMA) await banco.executar(sql);
  }

  async function pendentesDe(userId: string): Promise<Operacao[]> {
    const linhas = await banco.todas<Linha>("select * from fila where user_id = ? order by n asc", [
      userId,
    ]);
    return linhas.map(paraOperacao);
  }

  // ---------- por que a consolidação roda dentro da transação ----------
  // Ela decide olhando a fila inteira. Se outra escrita entrar entre a
  // leitura e a gravação, a decisão foi tomada sobre um estado que já não
  // existe — e o caso caro é o `delete`, que apaga operações: ele apagaria
  // o update que acabou de chegar, e a alteração sumiria sem rastro.
  async function enfileirar(userId: string, nova: NovaOperacao): Promise<number | null> {
    if (!userId) return null;

    return banco.transacao(async () => {
      const fila = await pendentesDe(userId);
      const campos = nova.campos ?? {};
      const decisao = consolidar(fila, {
        tipo: nova.tipo,
        id: nova.id ?? null,
        tmp: nova.tmp ?? null,
        obraId: nova.obraId ?? null,
        campos,
      });

      if (decisao.acao === "fundir") {
        const atual = fila.find((o) => o.n === decisao.alvo);
        const fundidos = { ...(atual?.campos ?? {}), ...decisao.campos };
        await banco.executar("update fila set campos = ? where n = ?", [
          JSON.stringify(fundidos),
          decisao.alvo,
        ]);
        return decisao.alvo;
      }

      if (decisao.acao === "cancelar") {
        for (const n of decisao.remover) {
          await banco.executar("delete from fila where n = ?", [n]);
        }
        if (decisao.eraNova) return null;
      }

      await banco.executar(
        `insert into fila (user_id, tipo, id, tmp, obra_id, op_id, campos, criado_em)
         values (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          nova.tipo,
          nova.id ?? null,
          nova.tmp ?? null,
          nova.obraId ?? null,
          nova.opId ?? null,
          JSON.stringify(campos),
          agora(),
        ]
      );
      const criada = await banco.primeira<{ n: number }>(
        "select n from fila where user_id = ? order by n desc limit 1",
        [userId]
      );
      return criada ? criada.n : null;
    });
  }

  // ---------- um processador por vez, e a trava é do SQLite ----------
  // A web usa Web Locks, que é do navegador. No nativo não há equivalente,
  // e o problema é o mesmo: dois disparos de sincronização ao mesmo tempo
  // leem a mesma fila e mandam tudo duas vezes. `leitura` e `atividade`
  // são INSERTs de linha nova — o duplo envio vira progresso contado em
  // dobro e evento repetido no feed de quem te segue.
  //
  // A trava tem VALIDADE porque um processo morto não devolve nada: sem
  // isso, um encerramento forçado no meio do envio deixaria a fila
  // trancada para sempre, e o app pararia de sincronizar em silêncio.
  async function tomarTrava(nome: string, dono: string): Promise<boolean> {
    return banco.transacao(async () => {
      const atual = await banco.primeira<{ dono: string; expira_em: number }>(
        "select dono, expira_em from travas where nome = ?",
        [nome]
      );
      const momento = agora();
      if (atual && atual.dono !== dono && atual.expira_em > momento) return false;

      await banco.executar(
        `insert into travas (nome, dono, expira_em) values (?, ?, ?)
         on conflict(nome) do update set dono = excluded.dono, expira_em = excluded.expira_em`,
        [nome, dono, momento + VALIDADE_DA_TRAVA_MS]
      );
      return true;
    });
  }

  async function soltarTrava(nome: string, dono: string): Promise<void> {
    await banco.executar("delete from travas where nome = ? and dono = ?", [nome, dono]);
  }

  // ---------- reivindicar NÃO filtra por `no_ar`, e isso é de propósito ----------
  // Quem impede dois processadores é a trava, e não esta consulta. O
  // `no_ar` serve a outra coisa: impedir que uma operação em voo seja
  // FUNDIDA por uma nova — se fosse, a alteração entraria numa operação
  // que já saiu e se perderia.
  //
  // A consequência é boa: depois de um encerramento forçado no meio do
  // envio, as operações continuam marcadas e são reivindicadas de novo na
  // abertura seguinte, em vez de ficarem presas. O `soltarNoAr` no arranque
  // é que devolve a elas o direito de receber fusão.
  async function reivindicar(userId: string): Promise<Operacao[]> {
    const momento = agora();
    const linhas = await banco.todas<Linha>(
      `select * from fila
        where user_id = ? and quarentena = 0
          and (proxima_tentativa is null or proxima_tentativa <= ?)
        order by n asc`,
      [userId, momento]
    );
    for (const l of linhas) await banco.executar("update fila set no_ar = 1 where n = ?", [l.n]);
    return linhas.map((l) => ({ ...paraOperacao(l), noAr: true }));
  }

  async function concluir(n: number): Promise<void> {
    await banco.executar("delete from fila where n = ?", [n]);
  }

  async function falhar(n: number, erro: ErroBruto): Promise<void> {
    const atual = await banco.primeira<{ tentativas: number }>(
      "select tentativas from fila where n = ?",
      [n]
    );
    if (!atual) return;
    const f = marcarFalha(atual.tentativas, erro, agora());
    await banco.executar(
      `update fila set no_ar = 0, tentativas = ?, classe = ?, ultimo_erro = ?,
              ultima_tentativa = ?, proxima_tentativa = ?, quarentena = ?
        where n = ?`,
      [
        f.tentativas,
        f.classe,
        f.ultimoErro,
        f.ultimaTentativa,
        f.proximaTentativa,
        f.quarentena ? 1 : 0,
        n,
      ]
    );
  }

  async function soltarNoAr(userId: string): Promise<void> {
    await banco.executar("update fila set no_ar = 0 where user_id = ?", [userId]);
  }

  // ---------- o id temporário precisa virar o real AQUI ----------
  // Uma operação que ficou na fila apontando para um id temporário cujo
  // insert já passou nunca mais sairia: toda rodada seguinte começa com o
  // remapeamento vazio, vê o `tmp_` e devolve a operação para a fila.
  // Ficaria tentando para sempre, em silêncio.
  async function remapear(userId: string, de: string, para: string): Promise<void> {
    await banco.executar("update fila set id = ? where user_id = ? and id = ?", [para, userId, de]);
    await banco.executar("update fila set obra_id = ? where user_id = ? and obra_id = ?", [
      para,
      userId,
      de,
    ]);
  }

  // ---------- o que a descida precisa saber para não pisar ----------
  // Todas as operações da conta, com a marca de quarentena — que é o que
  // decide se ela protege a obra ou não (ver nucleo/conciliar.ts). Sem os
  // campos: a conciliação só precisa saber QUAL obra está em trânsito.
  async function pendencias(userId: string): Promise<Pendencia[]> {
    const linhas = await banco.todas<{
      tipo: string;
      id: string | null;
      tmp: string | null;
      obra_id: string | null;
      quarentena: number;
    }>("select tipo, id, tmp, obra_id, quarentena from fila where user_id = ?", [userId]);
    return linhas.map((l) => ({
      tipo: l.tipo,
      id: l.id,
      tmp: l.tmp,
      obraId: l.obra_id,
      quarentena: l.quarentena === 1,
    }));
  }

  async function diagnostico(userId: string) {
    const total = await banco.primeira<{ q: number }>(
      "select count(*) as q from fila where user_id = ?",
      [userId]
    );
    const presas = await banco.primeira<{ q: number }>(
      "select count(*) as q from fila where user_id = ? and quarentena = 1",
      [userId]
    );
    const espera = await banco.primeira<{ q: number }>(
      "select count(*) as q from fila where user_id = ? and quarentena = 0 and proxima_tentativa > ?",
      [userId, agora()]
    );
    const deOutraConta = await banco.primeira<{ q: number }>(
      "select count(*) as q from fila where user_id <> ?",
      [userId]
    );
    return {
      pendentes: (total?.q ?? 0) - (presas?.q ?? 0),
      quarentena: presas?.q ?? 0,
      esperandoBackoff: espera?.q ?? 0,
      deOutraConta: deOutraConta?.q ?? 0,
    };
  }

  // ---------- sair da conta NÃO apaga a fila de outra ----------
  // O `where user_id = ?` é o que separa. A gaveta é por conta, então
  // trocar de conta não pode levar embora o que a anterior deixou
  // pendente: é alteração de gente, e ela volta quando a dona voltar.
  async function limparConta(userId: string): Promise<void> {
    await banco.executar("delete from fila where user_id = ?", [userId]);
  }

  return {
    preparar,
    enfileirar,
    pendentesDe,
    reivindicar,
    concluir,
    falhar,
    soltarNoAr,
    remapear,
    pendencias,
    diagnostico,
    limparConta,
    tomarTrava,
    soltarTrava,
  };
}

export type Fila = ReturnType<typeof criarFila>;
