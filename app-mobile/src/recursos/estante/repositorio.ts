import { conciliar, type ObraDoServidor } from "@/nucleo/conciliar";
import { filtrarObras, type Criterios } from "@/nucleo/filtros";
import { ehUuid, PREFIXO_TEMPORARIO } from "@/nucleo/ids";
import { conferirCapitulo, conferirNome, conferirNota, conferirTags } from "@/nucleo/limites";
import { TIPO_PADRAO, statusDe, type NomeDeStatus, type NomeDeTipo } from "@/nucleo/tipos";
import { criarLeituras } from "@/recursos/leituras/repositorio";
import type { BancoLocal, Fila } from "@/sync/fila";

export const ESQUEMA_DA_ESTANTE = [
  `create table if not exists obras (
     id text not null,
     user_id text not null,
     name text not null,
     chapter real not null default 0,
     last_chapter real,
     status text not null default 'lendo',
     tipo text not null default 'manga',
     cover_url text,
     favorite integer not null default 0,
     rating real,
     tags text not null default '[]',
     serie text,
     updated_at integer not null,
     primary key (id, user_id)
   )`,
  `create index if not exists obras_por_conta on obras (user_id, status, updated_at desc)`,
];

// ---------- colunas que chegaram depois da tabela ----------
// O `create table if not exists` não mexe numa tabela que já existe: um
// aparelho com a versão anterior ficaria sem a coluna, e o primeiro insert
// com ela estouraria. Cada coluna nova entra aqui, e o `preparar` a
// acrescenta onde faltar. `serie` é a pasta da web (Passo 9a, ADR 0027):
// a busca da estante procura nela.
const COLUNAS_ACRESCENTADAS: readonly (readonly [string, string])[] = [["serie", "text"]];

export type Obra = {
  id: string;
  name: string;
  chapter: number;
  lastChapter: number | null;
  status: NomeDeStatus;
  tipo: NomeDeTipo;
  coverUrl: string | null;
  favorite: boolean;
  rating: number | null;
  tags: string[];
  serie: string | null;
  atualizadaEm: number;
};

type LinhaDeObra = {
  id: string;
  name: string;
  chapter: number;
  last_chapter: number | null;
  status: string;
  tipo: string;
  cover_url: string | null;
  favorite: number;
  rating: number | null;
  tags: string;
  serie: string | null;
  updated_at: number;
};

const paraObra = (l: LinhaDeObra): Obra => ({
  id: l.id,
  name: l.name,
  chapter: l.chapter,
  lastChapter: l.last_chapter,
  status: statusDe(l.status),
  tipo: l.tipo as NomeDeTipo,
  coverUrl: l.cover_url,
  favorite: l.favorite === 1,
  rating: l.rating,
  tags: JSON.parse(l.tags) as string[],
  serie: l.serie ?? null,
  atualizadaEm: l.updated_at,
});

// ---------- o gerador de id é obrigatório, e tem de dar UUID ----------
// Ele tinha um padrão, `Math.random().toString(36)`, e a produção usava o
// padrão: toda leitura subia com um id que o Postgres recusa (ver
// nucleo/ids.ts). Sem padrão, quem monta o repositório tem de escolher; e a
// conferência abaixo faz um gerador errado estourar no primeiro toque, na
// frente de quem testa, em vez de mandar a alteração em silêncio para a
// quarentena.
export function criarRepositorio(
  banco: BancoLocal,
  fila: Fila,
  agora: () => number,
  novoId: () => string
) {
  const leituras = criarLeituras(banco);

  const gerarId = (): string => {
    const id = novoId();
    if (!ehUuid(id)) throw new Error("o gerador de id do repositório não devolveu um UUID");
    return id;
  };

  async function preparar(): Promise<void> {
    for (const sql of ESQUEMA_DA_ESTANTE) await banco.executar(sql);
    const existentes = new Set(
      (await banco.todas<{ name: string }>("pragma table_info(obras)")).map((c) => c.name)
    );
    for (const [coluna, tipo] of COLUNAS_ACRESCENTADAS) {
      if (!existentes.has(coluna))
        await banco.executar(`alter table obras add column ${coluna} ${tipo}`);
    }
    await leituras.preparar();
  }

  // ---------- tudo, na ordem em que a web carrega ----------
  // `updated_at` decrescente e depois `id` — o `listarObras` da web. A
  // ordem de entrada importa: é ela que desempata nas ordenações (ver
  // nucleo/filtros.ts). Inclui as arquivadas; quem precisa de TUDO (a
  // contagem de apagar a conta) lê daqui, e não do `listar`.
  async function todas(userId: string): Promise<Obra[]> {
    const linhas = await banco.todas<LinhaDeObra>(
      "select * from obras where user_id = ? order by updated_at desc, id",
      [userId]
    );
    return linhas.map(paraObra);
  }

  // ---------- o que a estante mostra: a regra da web, portada ----------
  // A filtragem saiu do SQL para `filtrarObras`, que o teste confere contra
  // a web (ADR 0027). No SQL ela era uma segunda regra: só nome na busca,
  // sem pasta nem tag, sem arquivadas e sem o favorito no topo.
  //
  // O status passa por `statusDe` ANTES do filtro: um status que o app não
  // conhece é desenhado como "Lendo", e por isso aparece na aba Lendo (ADR
  // 0022) — na web, ele só apareceria em "Todos".
  async function listar(userId: string, criterios: Criterios = {}): Promise<Obra[]> {
    return filtrarObras(await todas(userId), criterios);
  }

  async function porId(userId: string, id: string): Promise<Obra | null> {
    const linha = await banco.primeira<LinhaDeObra>(
      "select * from obras where user_id = ? and id = ?",
      [userId, id]
    );
    return linha ? paraObra(linha) : null;
  }

  // ---------- gravar e enfileirar são UMA transação ----------
  // Separados, um erro no meio deixa a tela mostrando uma alteração que
  // nunca vai subir — e não há como a pessoa descobrir, porque na tela
  // está lá. A transação faz o par ser tudo ou nada: ou a alteração
  // aparece E está na fila, ou não aconteceu.
  async function comFila<T>(tarefa: () => Promise<T>): Promise<T> {
    return banco.transacao(tarefa);
  }

  // ---------- recusar aqui custa uma frase; deixar passar custa a alteração ----------
  // Um valor que fere um CHECK volta 23514, que a fila classifica como
  // PERMANENTE: a operação some na quarentena e a pessoa nunca vê por quê.
  // A lista de limites é conferida contra os CHECK do próprio SQL.
  async function adicionar(
    userId: string,
    dados: {
      name: string;
      tipo?: NomeDeTipo;
      chapter?: number;
      lastChapter?: number | null;
      status?: NomeDeStatus;
      tags?: readonly string[];
      coverUrl?: string | null;
    }
  ): Promise<Obra> {
    const recusa =
      conferirNome(dados.name) ??
      conferirCapitulo(dados.chapter ?? 0) ??
      (dados.lastChapter === null || dados.lastChapter === undefined
        ? null
        : conferirCapitulo(dados.lastChapter, "capituloFinal")) ??
      conferirTags(dados.tags ?? []);
    if (recusa) throw Object.assign(new Error(recusa.motivo), { campo: recusa.campo });

    const tmp = `${PREFIXO_TEMPORARIO}${gerarId()}`;
    const momento = agora();
    const obra: Obra = {
      id: tmp,
      name: dados.name.trim(),
      chapter: dados.chapter ?? 0,
      lastChapter: dados.lastChapter ?? null,
      status: dados.status ?? "lendo",
      tipo: dados.tipo ?? TIPO_PADRAO,
      coverUrl: dados.coverUrl ?? null,
      favorite: false,
      rating: null,
      tags: [...(dados.tags ?? [])],
      serie: null,
      atualizadaEm: momento,
    };

    await comFila(async () => {
      await banco.executar(
        `insert into obras
           (id, user_id, name, chapter, last_chapter, status, tipo, tags, cover_url, updated_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          tmp,
          userId,
          obra.name,
          obra.chapter,
          obra.lastChapter,
          obra.status,
          obra.tipo,
          JSON.stringify(obra.tags),
          obra.coverUrl,
          momento,
        ]
      );
      await fila.enfileirar(userId, {
        tipo: "insert",
        tmp,
        campos: {
          name: obra.name,
          chapter: obra.chapter,
          last_chapter: obra.lastChapter,
          status: obra.status,
          tipo: obra.tipo,
          tags: obra.tags,
          cover_url: obra.coverUrl,
        },
      });
    });

    return obra;
  }

  async function mudarCampos(
    userId: string,
    id: string,
    campos: Partial<
      Pick<Obra, "chapter" | "status" | "favorite" | "rating" | "name" | "lastChapter" | "tags">
    >
  ): Promise<void> {
    const recusa =
      (campos.name === undefined ? null : conferirNome(campos.name)) ??
      (campos.chapter === undefined ? null : conferirCapitulo(campos.chapter)) ??
      (campos.lastChapter === undefined || campos.lastChapter === null
        ? null
        : conferirCapitulo(campos.lastChapter, "capituloFinal")) ??
      (campos.rating === undefined ? null : conferirNota(campos.rating)) ??
      (campos.tags === undefined ? null : conferirTags(campos.tags));
    if (recusa) throw Object.assign(new Error(recusa.motivo), { campo: recusa.campo });

    const momento = agora();
    const paraBanco: Record<string, unknown> = {};
    const sets: string[] = ["updated_at = ?"];
    const valores: unknown[] = [momento];

    if (campos.chapter !== undefined) {
      sets.push("chapter = ?");
      valores.push(campos.chapter);
      paraBanco.chapter = campos.chapter;
    }
    if (campos.status !== undefined) {
      sets.push("status = ?");
      valores.push(campos.status);
      paraBanco.status = campos.status;
    }
    if (campos.favorite !== undefined) {
      sets.push("favorite = ?");
      valores.push(campos.favorite ? 1 : 0);
      paraBanco.favorite = campos.favorite;
    }
    if (campos.rating !== undefined) {
      sets.push("rating = ?");
      valores.push(campos.rating);
      paraBanco.rating = campos.rating;
    }
    if (campos.name !== undefined) {
      sets.push("name = ?");
      valores.push(campos.name);
      paraBanco.name = campos.name;
    }
    // O nome da coluna muda de forma entre o SQLite e a tela: `last_chapter`
    // é o que os dois bancos têm, `lastChapter` é o que o TypeScript lê.
    if (campos.lastChapter !== undefined) {
      sets.push("last_chapter = ?");
      valores.push(campos.lastChapter);
      paraBanco.last_chapter = campos.lastChapter;
    }
    // `tags` é jsonb no servidor e texto no SQLite: sobe como lista e desce
    // como string. Mandar a string para o PostgREST gravaria uma tag só,
    // escrita com colchetes.
    if (campos.tags !== undefined) {
      sets.push("tags = ?");
      valores.push(JSON.stringify(campos.tags));
      paraBanco.tags = campos.tags;
    }

    await comFila(async () => {
      await banco.executar(`update obras set ${sets.join(", ")} where user_id = ? and id = ?`, [
        ...valores,
        userId,
        id,
      ]);
      await fila.enfileirar(userId, { tipo: "update", id, campos: paraBanco });
    });
  }

  // ---------- o carimbo vai como ISO, e isso não é estilo ----------
  // `leituras.created_at` é `timestamp with time zone`. Mandar os
  // milissegundos crus faz o Postgres recusar a linha por sintaxe — um erro
  // de validação, que a fila classifica como PERMANENTE. A obra subiria e a
  // leitura iria direto para a quarentena: o número do capítulo andava e a
  // meta da semana, a sequência e o gráfico ficavam parados, sem erro na
  // tela. Mandar o carimbo é o que faz a leitura cair no DIA em que ela
  // aconteceu, e não no dia em que o celular reencontrou a rede.
  //
  // ---------- o + grava DOIS fatos; o − grava outro, e não sobe ----------
  // O `update` diz onde a pessoa está agora; a `leitura` diz que ela leu um
  // capítulo hoje. São coisas diferentes: a primeira é estado, a segunda é
  // história — e é a segunda que alimenta a meta da semana, a sequência e o
  // gráfico. Gravar só o update faria o número subir e a meta ficar parada.
  //
  // Recuar é a terceira coisa. Ele NÃO sobe: `leituras_delta_check` exige
  // `delta > 0`, então uma linha negativa voltaria 23514 e morreria na
  // quarentena; e a web também não grava uma. Mas ele precisa descontar da
  // barra da semana, senão colocar e tirar deixa +1 ali para sempre — que é
  // o defeito que o dono relatou. A linha negativa fica só no aparelho,
  // limitada ao que esta obra pôs na semana, e não toca na sequência:
  // corrigir um engano às 23h não inventa um dia de leitura.
  async function avancar(userId: string, id: string, quanto = 1): Promise<number> {
    const obra = await porId(userId, id);
    if (!obra) throw new Error("obra não encontrada");
    if (quanto === 0) return obra.chapter;

    const novo = Math.max(0, obra.chapter + quanto);
    const andou = novo - obra.chapter;
    if (andou === 0) return obra.chapter;

    const momento = agora();
    const carimbo = new Date(momento).toISOString();
    const devolver =
      andou < 0
        ? -Math.min(await leituras.saldoDaSemana(userId, id, new Date(momento)), -andou)
        : 0;

    await comFila(async () => {
      await banco.executar(
        "update obras set chapter = ?, updated_at = ? where user_id = ? and id = ?",
        [novo, momento, userId, id]
      );
      await fila.enfileirar(userId, { tipo: "update", id, campos: { chapter: novo } });

      if (andou > 0) {
        const opId = gerarId();
        await fila.enfileirar(userId, {
          tipo: "leitura",
          id,
          campos: { delta: andou, opId, created_at: carimbo },
        });
        // O mesmo `opId` que vai como chave primária no servidor é o id da
        // linha local. É isso que faz a leitura aparecer na meta AGORA, ainda
        // offline, e não ser contada de novo quando a cópia do servidor voltar.
        await leituras.registrar(userId, {
          id: opId,
          obraId: id,
          delta: andou,
          createdAt: carimbo,
        });
      } else if (devolver < 0) {
        // `local_` no id: esta linha não tem par no servidor e não pode
        // ganhar um. Se um dia alguém escrever a subida do histórico, o
        // prefixo é o que diz o que não sobe.
        await leituras.registrar(userId, {
          id: `local_${gerarId()}`,
          obraId: id,
          delta: devolver,
          createdAt: carimbo,
        });
      }
    });

    return novo;
  }

  async function apagar(userId: string, id: string): Promise<void> {
    await comFila(async () => {
      await banco.executar("delete from obras where user_id = ? and id = ?", [userId, id]);
      await leituras.apagarDaObra(userId, id);
      await fila.enfileirar(userId, { tipo: "delete", id });
    });
  }

  // ---------- trocar de conta não apaga a estante da outra ----------
  // A tabela é por conta, como a fila. Quem sai e volta encontra o que
  // deixou, inclusive o que ainda não subiu.
  async function limparConta(userId: string): Promise<void> {
    await banco.executar("delete from obras where user_id = ?", [userId]);
    await leituras.limparConta(userId);
  }

  // Depois que o insert passa, o id temporário vira o real também aqui —
  // senão a estante continuaria apontando para um `tmp_` que o servidor
  // não conhece, e o próximo update iria para o lugar errado.
  async function remapear(userId: string, de: string, para: string): Promise<void> {
    await banco.executar("update obras set id = ? where user_id = ? and id = ?", [
      para,
      userId,
      de,
    ]);
    await leituras.remapear(userId, de, para);
  }

  // ---------- o que desceu do servidor entra aqui, numa transação só ----------
  // Ler o que está na fila, decidir e gravar são UMA coisa: separados, uma
  // alteração enfileirada entre a decisão e a gravação seria sobrescrita
  // pela cópia do servidor, que ainda não a tem. A rede fica FORA daqui
  // (ver descer.ts): dentro só há SQLite, e a transação dura milissegundos.
  //
  // O que sai daqui não sobe: remapear, gravar e apagar a partir do
  // servidor é o aparelho alcançando o servidor, e não uma alteração da
  // pessoa. Nada disso vai para a fila.
  async function receberDoServidor(
    userId: string,
    servidor: readonly ObraDoServidor[]
  ): Promise<{ gravadas: number; apagadas: number; remapeadas: number; protegidas: number }> {
    return banco.transacao(async () => {
      const locais = await banco.todas<{ id: string }>("select id from obras where user_id = ?", [
        userId,
      ]);
      const plano = conciliar(
        servidor,
        locais.map((l) => l.id),
        await fila.pendencias(userId)
      );

      for (const { de, para } of plano.remapear) {
        await remapear(userId, de, para);
        await fila.remapear(userId, de, para);
      }
      for (const o of plano.gravar) {
        await banco.executar(
          `insert into obras
             (id, user_id, name, chapter, last_chapter, status, tipo, cover_url, favorite,
              rating, tags, serie, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict(id, user_id) do update set
             name = excluded.name, chapter = excluded.chapter,
             last_chapter = excluded.last_chapter, status = excluded.status,
             tipo = excluded.tipo, cover_url = excluded.cover_url,
             favorite = excluded.favorite, rating = excluded.rating,
             tags = excluded.tags, serie = excluded.serie, updated_at = excluded.updated_at`,
          [
            o.id,
            userId,
            o.name,
            o.chapter,
            o.lastChapter,
            o.status,
            o.tipo,
            o.coverUrl,
            o.favorite ? 1 : 0,
            o.rating,
            JSON.stringify(o.tags),
            o.serie,
            o.atualizadaEm,
          ]
        );
      }
      // Apagada no servidor, as leituras dela foram junto (a chave
      // estrangeira é `on delete cascade`). Aqui também, senão a meta da
      // semana contaria capítulos de uma obra que não existe mais.
      for (const id of plano.apagar) {
        await banco.executar("delete from obras where user_id = ? and id = ?", [userId, id]);
        await leituras.apagarDaObra(userId, id);
      }

      return {
        gravadas: plano.gravar.length,
        apagadas: plano.apagar.length,
        remapeadas: plano.remapear.length,
        protegidas: plano.protegidas,
      };
    });
  }

  return {
    preparar,
    todas,
    listar,
    porId,
    adicionar,
    mudarCampos,
    avancar,
    apagar,
    limparConta,
    remapear,
    receberDoServidor,
    leituras,
  };
}

export type Repositorio = ReturnType<typeof criarRepositorio>;
