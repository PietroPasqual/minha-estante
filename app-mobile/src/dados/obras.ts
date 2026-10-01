import { COLUNAS_DO_BANCO } from "@/dados/esquema";
import { ehDuplicata } from "@/nucleo/fila-regras";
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
  // ---------- a anotação mora em outra tabela (Passo 9c, ADR 0029) ----------
  // `obras_notas` tem a chave em `obra_id`, e não em `id`: grava-se por
  // upsert nessa chave, e apaga-se por ela.
  gravar(tabela: string, linha: Record<string, unknown>, conflito: string): Promise<Resposta<null>>;
  apagarPor(tabela: string, coluna: string, valor: string): Promise<Resposta<null>>;
  // ---------- o único caminho de LEITURA do servidor ----------
  // Colunas explícitas, nunca `*` — a regra 3 vale igual num select de
  // tabela própria: `*` hoje traz o que a tabela tem, e amanhã traz o que
  // alguém acrescentar sem ninguém revisar esta linha.
  desde(
    tabela: string,
    colunas: string,
    coluna: string,
    valor: string
  ): Promise<Resposta<Record<string, unknown>[]>>;
  // Uma linha só, por igualdade. `maybeSingle` porque "não tem linha" é
  // resposta legítima — quem nunca mexeu na meta não tem linha em `metas`,
  // e isso não é erro.
  uma(
    tabela: string,
    colunas: string,
    coluna: string,
    valor: string,
    ordem: string
  ): Promise<Resposta<Record<string, unknown>>>;
  // ---------- uma página das linhas de UMA conta ----------
  // O `user_id` é obrigatório e não opcional: a RLS de `obras` também
  // entrega as obras dos AMIGOS, e uma descida sem esse filtro encheria a
  // estante com a estante dos outros. Cursor pelo `id` (imutável), como o
  // `lerPaginas` da web: atualizar o progresso durante a leitura não
  // desloca as páginas.
  //
  // A `chave` é a coluna do cursor: `id` nas obras, `obra_id` nas notas.
  pagina(
    tabela: string,
    colunas: string,
    userId: string,
    depoisDe: string | null,
    limite: number,
    chave?: string
  ): Promise<Resposta<Record<string, unknown>[]>>;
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

// ---------- o dono é lido a cada envio, e não na montagem ----------
// `useSincronizacao` monta estas funções uma vez só, ao abrir o app. Com o
// dono passado como texto, ele ficava congelado no que existia naquele
// instante: numa instalação nova — sem sessão ao abrir — tudo o que a
// pessoa criasse depois de entrar subia com `user_id: ""`, que o Postgres
// recusa como uuid inválido (22P02, quarentena na 1ª tentativa); e depois
// de uma troca de conta subia com o id da conta ANTERIOR, que a RLS recusa
// (42501, quarentena também). A função é perguntada na hora; sem dono, o
// envio estoura com um erro sem código, que a fila trata como passageiro e
// tenta de novo, em vez de condenar.
export type Dono = string | (() => string | null);

const donoDe = (dono: Dono): string => {
  const id = typeof dono === "function" ? dono() : dono;
  if (!id) throw new Error("sem conta: a operação espera alguém entrar");
  return id;
};

// ---------- a anotação viaja dentro da obra ----------
// Como na web (`estanteService.js`): na fila, a anotação são dois campos
// da obra — `notes` e `notes_publica` —, e é aqui, na subida, que eles
// saem da linha de `obras` (onde não são coluna) e vão para `obras_notas`.
// Assim as regras da fila, portadas da web, valem para a anotação sem um
// tipo de operação novo: a edição offline funde com as outras, e a de uma
// obra ainda sem id sobe junto com o insert.
export const NOTA = "notes";
export const NOTA_PUBLICA = "notes_publica";

export function funcoesDeSync(tabelas: Tabelas, dono: Dono): Funcoes {
  // Texto vazio APAGA a linha: "sem anotação" é ausência, e a marca de
  // publicar some junto. A marca só vale com texto, e vem sempre de quem
  // pediu — nunca do que estava gravado (a regra do `salvarNota` da web).
  async function salvarNota(obraId: string, userId: string, campos: Record<string, unknown>) {
    const limpo = String(campos[NOTA] ?? "").trim();
    if (!limpo) {
      estourar(await tabelas.apagarPor("obras_notas", "obra_id", obraId));
      return;
    }
    const linha = {
      obra_id: obraId,
      user_id: userId,
      texto: limpo,
      publica: campos[NOTA_PUBLICA] === true,
      updated_at: new Date().toISOString(),
    };
    estourar(await tabelas.gravar("obras_notas", peneirar("obras_notas", linha), "obra_id"));
  }

  return {
    // ---------- o insert, e a anotação DEPOIS dele ----------
    // `obras_notas` tem chave estrangeira para a obra: a nota só existe
    // depois do insert. Se o insert passa e a nota falha, a operação volta
    // para a fila — e na nova tentativa o insert dá 23505. Aqui dentro
    // isso é "a obra já está lá": segue-se para a nota, em vez de dar a
    // operação por concluída e perder o texto.
    async criar(obra, id) {
      const userId = donoDe(dono);
      const linha = { ...peneirar("obras", obra), user_id: userId, ...(id ? { id } : {}) };
      const r = await tabelas.inserir("obras", linha, "id");
      let criadaId: string;
      if (r.error && id && ehDuplicata(r.error) && NOTA in obra) {
        criadaId = id;
      } else {
        estourar(r);
        const criada = r.data as { id?: string } | null;
        if (!criada?.id) throw new Error("o insert não devolveu id");
        criadaId = criada.id;
      }
      if (NOTA in obra) await salvarNota(criadaId, userId, obra);
      return { id: criadaId };
    },

    // Só a anotação mudou: a obra ainda é tocada (o gatilho carimba o
    // `updated_at`), como na web — anotar sobe a obra em "Recentes".
    async atualizar(id, campos) {
      const daObra = peneirar("obras", campos);
      const temNota = NOTA in campos;
      if (Object.keys(daObra).length > 0 || temNota) {
        const corpo =
          Object.keys(daObra).length > 0 ? daObra : { updated_at: new Date().toISOString() };
        estourar(await tabelas.atualizar("obras", id, corpo));
      }
      if (temNota) await salvarNota(id, donoDe(dono), campos);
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
        user_id: donoDe(dono),
        ...(opId ? { id: opId } : {}),
      };
      estourar(await tabelas.inserir("leituras", linha, null));
    },

    // Mesma trava, e aqui ela vale mais: sem ela um reenvio vira um segundo
    // "terminou" no feed de quem te segue.
    async atividade(campos, opId) {
      const linha = {
        ...peneirar("atividades", campos),
        user_id: donoDe(dono),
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
type Muitas = PromiseLike<Resposta<Record<string, unknown>[]>>;
type Uma = PromiseLike<Resposta<Record<string, unknown>>>;

type Ordenavel = { order(coluna: string, opcoes: { ascending: boolean }): Muitas };

type Limitavel = Muitas & { limit(quantas: number): Muitas };

type Filtravel = {
  filter(coluna: string, operador: string, valor: string): Filtravel;
  order(coluna: string, opcoes: { ascending: boolean }): Limitavel;
};

type Selecao = {
  single(): Uma;
  gte(coluna: string, valor: string): Ordenavel;
  filter(coluna: string, operador: string, valor: string): Filtravel;
};

type ClienteMinimo = {
  from(tabela: string): {
    insert(linha: Record<string, unknown>): {
      select(colunas: string): Selecao;
      then: PromiseLike<Resposta<null>>["then"];
    };
    upsert(
      linha: Record<string, unknown>,
      opcoes: { onConflict: string }
    ): PromiseLike<Resposta<null>>;
    update(campos: Record<string, unknown>): {
      eq(coluna: string, valor: string): PromiseLike<Resposta<null>>;
    };
    delete(): { eq(coluna: string, valor: string): PromiseLike<Resposta<null>> };
    select(colunas: string): Selecao;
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
    async gravar(tabela, linha, conflito) {
      return cliente.from(tabela).upsert(linha, { onConflict: conflito });
    },
    async apagarPor(tabela, coluna, valor) {
      return cliente.from(tabela).delete().eq(coluna, valor);
    },
    async desde(tabela, colunas, coluna, valor) {
      return cliente.from(tabela).select(colunas).gte(coluna, valor).order(coluna, {
        ascending: false,
      });
    },
    // ---------- `filter`, e não `eq` ----------
    // O `eq` do builder do Supabase é genérico sobre as colunas da linha
    // analisada. Com a lista de colunas vindo como `string` comum, encadear
    // `eq` faz o `tsc` estourar em "type instantiation is excessively deep",
    // e a saída seria um `as any` bem no ponto em que o tipo importa. O
    // `filter` recebe a coluna como texto e é a mesma consulta.
    //
    // E devolve lista ordenada, e não `maybeSingle`: pela mesma razão de
    // tipo, e porque se um dia houver mais de uma linha a primeira é a mais
    // recente em vez de um erro.
    async uma(tabela, colunas, coluna, valor, ordem) {
      const r = await cliente
        .from(tabela)
        .select(colunas)
        .filter(coluna, "eq", valor)
        .order(ordem, { ascending: false });
      return { data: r.data?.[0] ?? null, error: r.error };
    },
    // `filter` pela mesma razão do `uma` logo acima.
    async pagina(tabela, colunas, userId, depoisDe, limite, chave = "id") {
      let consulta = cliente.from(tabela).select(colunas).filter("user_id", "eq", userId);
      if (depoisDe) consulta = consulta.filter(chave, "gt", depoisDe);
      return consulta.order(chave, { ascending: true }).limit(limite);
    },
  };
}
