import { COLUNAS_DO_BANCO, selecao } from "@/dados/esquema";
import type { Funcoes } from "@/sync/enviar";

export type Resposta<T> = { data: T | null; error: { code?: string; message?: string } | null };

// ---------- a costura que torna isto testável ----------
// O cliente do Supabase é uma cadeia de métodos encadeados, e imitá-la num
// teste dá um dublê maior que o código testado. Este contrato é o pouco
// que as funções de sync realmente usam, e o adaptador logo abaixo é a
// única parte que fala a língua do Supabase.
export type Tabelas = {
  inserir(
    tabela: string,
    linha: Record<string, unknown>,
    devolver: string | null
  ): Promise<Resposta<Record<string, unknown>>>;
  atualizar(tabela: string, id: string, campos: Record<string, unknown>): Promise<Resposta<null>>;
  apagar(tabela: string, id: string): Promise<Resposta<null>>;
};

const estourar = (r: Resposta<unknown>) => {
  if (r.error) throw Object.assign(new Error(r.error.message ?? "erro"), { code: r.error.code });
};

// ---------- só as colunas que a tabela tem ----------
// A fila guarda os campos como JSON, e um campo que não existe na tabela
// faz o PostgREST recusar a consulta INTEIRA por 42703 — a operação vai
// para a fila, tenta sete vezes e morre na quarentena. Peneirar aqui
// transforma um campo perdido num campo ignorado, que é bem menos caro.
function peneirar(tabela: keyof typeof COLUNAS_DO_BANCO, campos: Record<string, unknown>) {
  const conhecidas = new Set<string>(COLUNAS_DO_BANCO[tabela]);
  const saida: Record<string, unknown> = {};
  for (const [chave, valor] of Object.entries(campos)) {
    if (conhecidas.has(chave)) saida[chave] = valor;
  }
  return saida;
}

export function funcoesDeSync(tabelas: Tabelas, userId: string): Funcoes {
  return {
    async criar(obra, id) {
      const linha = { ...peneirar("obras", obra), user_id: userId, ...(id ? { id } : {}) };
      const r = await tabelas.inserir("obras", linha, "id");
      estourar(r);
      const criada = r.data as { id?: string } | null;
      if (!criada?.id) throw new Error("o insert não devolveu id");
      return { id: criada.id };
    },

    async atualizar(id, campos) {
      estourar(await tabelas.atualizar("obras", id, peneirar("obras", campos)));
    },

    async remover(id) {
      estourar(await tabelas.apagar("obras", id));
    },

    // ---------- o `opId` vira o `id` da linha ----------
    // É o que faz o reenvio esbarrar na chave primária em vez de contar o
    // mesmo capítulo duas vezes na meta da semana e nas estatísticas.
    async leitura(obraId, campos, opId) {
      const linha = {
        ...peneirar("leituras", campos),
        obra_id: obraId,
        user_id: userId,
        ...(opId ? { id: opId } : {}),
      };
      estourar(await tabelas.inserir("leituras", linha, null));
    },

    // Mesma trava, e aqui ela vale mais: sem ela um reenvio vira um segundo
    // "terminou" no feed de quem te segue.
    async atividade(campos, opId) {
      const linha = {
        ...peneirar("atividades", campos),
        user_id: userId,
        ...(opId ? { id: opId } : {}),
      };
      estourar(await tabelas.inserir("atividades", linha, null));
    },
  };
}

// ---------- por que `PromiseLike`, e não `Promise` ----------
// O construtor de consulta do Supabase é *thenable*: tem `then`, mas não é
// uma `Promise` — faltam `catch` e `finally`. Declarar `Promise` aqui faz
// o `tsc` recusar o cliente real, e a tentação seria um `as any` no ponto
// de uso. `PromiseLike` descreve o que ele É, e o `await` funciona igual.
type ClienteMinimo = {
  from(tabela: string): {
    insert(linha: Record<string, unknown>): {
      select(colunas: string): { single(): PromiseLike<Resposta<Record<string, unknown>>> };
      then: PromiseLike<Resposta<null>>["then"];
    };
    update(campos: Record<string, unknown>): {
      eq(coluna: string, valor: string): PromiseLike<Resposta<null>>;
    };
    delete(): { eq(coluna: string, valor: string): PromiseLike<Resposta<null>> };
  };
};

export function tabelasDoSupabase(cliente: ClienteMinimo): Tabelas {
  return {
    async inserir(tabela, linha, devolver) {
      const consulta = cliente.from(tabela).insert(linha);
      if (devolver) return consulta.select(devolver).single();
      // Sem retorno pedido, o PostgREST devolve `data: null` num insert que
      // deu certo. `data` fica nulo e `error` também — e quem chama só olha
      // o `error`, que é o contrato do `estourar`.
      const { error } = await consulta;
      return { data: null, error };
    },
    async atualizar(tabela, id, campos) {
      return cliente.from(tabela).update(campos).eq("id", id);
    },
    async apagar(tabela, id) {
      return cliente.from(tabela).delete().eq("id", id);
    },
  };
}

export const COLUNAS_DA_ESTANTE = selecao("obras", "proprias");
