import { conciliar, type ObraDoServidor } from "@/nucleo/conciliar";
import { alternarArquivo, estaArquivada, filtrarObras, type Criterios } from "@/nucleo/filtros";
import { ehUuid, PREFIXO_TEMPORARIO } from "@/nucleo/ids";
import { somarTag } from "@/nucleo/organizarEmLote";
import { recusaDaResenha } from "@/nucleo/resenha";
import {
  conferirCapa,
  conferirCapitulo,
  conferirLink,
  conferirNome,
  conferirNota,
  conferirPasta,
  conferirTags,
  conferirTemporada,
  conferirVolumes,
} from "@/nucleo/limites";
import {
  avisoDeStatusTravado,
  avisoDeTeto,
  capTravado,
  carimbarFim,
  chegouAoFim,
  completarProgresso,
  limitarAoTotal,
  reler as recomecar,
  semCarimbo,
  statusTravado,
} from "@/nucleo/releitura";
import type { ObraImportada } from "@/nucleo/importar";
import { aplicarConferida, type ResultadoDaFonte } from "@/nucleo/novidades";
import { ehPublicacao, type Publicacao } from "@/nucleo/publicacao";
import {
  NOMES_DE_TIPO,
  TIPO_PADRAO,
  statusDe,
  type NomeDeStatus,
  type NomeDeTipo,
} from "@/nucleo/tipos";
import { faixasDoMapa, normalizar as normalizarMapa, type Faixa } from "@/nucleo/volumes";
import { marcarEstanteAlterada } from "@/recursos/estante/avisos";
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
     first_chapter real,
     releituras text not null default '[]',
     finalizacoes text not null default '[]',
     created_at text,
     resenha text,
     resenha_spoiler integer not null default 0,
     nota text,
     nota_publica integer not null default 0,
     temporada real,
     volumes text not null default '[]',
     midia_id text,
     pub_status text,
     link text,
     updated_at integer not null,
     primary key (id, user_id)
   )`,
  // ---------- a conferida de capítulos novos (Passo 9f, ADR 0032) ----------
  // Uma linha por obra conferida: o maior total já visto (`conhecido`, o
  // "conhecidos" da web), quantos capítulos novos ainda não foram vistos
  // (`novos`, o selo 🆕) e quando ela foi conferida — a conferida anda
  // pelas mais antigas primeiro.
  `create table if not exists conferidas (
     user_id text not null,
     obra_id text not null,
     conhecido real,
     novos real not null default 0,
     conferida_em integer,
     primary key (user_id, obra_id)
   )`,
  `create index if not exists obras_por_conta on obras (user_id, status, updated_at desc)`,
];

// ---------- colunas que chegaram depois da tabela ----------
// O `create table if not exists` não mexe numa tabela que já existe: um
// aparelho com a versão anterior ficaria sem a coluna, e o primeiro insert
// com ela estouraria. Cada coluna nova entra aqui, e o `preparar` a
// acrescenta onde faltar. `serie` é a pasta da web (Passo 9a, ADR 0027):
// a busca da estante procura nela.
//
// As quatro do Passo 9b (ADR 0028) servem às regras de fim e releitura:
// `first_chapter` diz para onde o Reler volta, as duas listas guardam as
// datas, e `created_at` é o início da 1ª leitura no histórico.
const COLUNAS_ACRESCENTADAS: readonly (readonly [string, string])[] = [
  ["serie", "text"],
  ["first_chapter", "real"],
  ["releituras", "text not null default '[]'"],
  ["finalizacoes", "text not null default '[]'"],
  ["created_at", "text"],
  // Passo 9c (ADR 0029): a resenha mora em `obras` no servidor; a anotação
  // mora em `obras_notas`, mas no aparelho ela é a obra — uma por obra, e
  // a fila já a carrega dentro da obra, como a web.
  ["resenha", "text"],
  ["resenha_spoiler", "integer not null default 0"],
  ["nota", "text"],
  ["nota_publica", "integer not null default 0"],
  // Passo 9d (ADR 0030): o mapa de volumes (JSON) e a temporada. Só descem:
  // quem os preenche ainda é a web.
  ["temporada", "real"],
  ["volumes", "text not null default '[]'"],
  // Passo 9e (ADR 0031): o vínculo com o catálogo. É ele que a Descobrir
  // usa para dizer "já está na sua estante".
  ["midia_id", "text"],
  // Passo 9f (ADR 0032): a situação da publicação — o que a conferida
  // regrava e o que decide se uma finalizada ainda é conferida.
  ["pub_status", "text"],
  // Passo 9h (ADR 0034): onde a pessoa acompanha a obra.
  ["link", "text"],
];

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
  primeiroCapitulo: number | null;
  releituras: string[];
  finalizacoes: string[];
  criadaEm: string | null;
  resenha: string | null;
  resenhaSpoiler: boolean;
  // A anotação privada. Nunca em log (regra 7): o logger redige `notes`,
  // `texto`, `anotacao` e `nota_privada`.
  nota: string | null;
  notaPublica: boolean;
  volumes: Faixa[];
  temporada: number | null;
  midiaId: string | null;
  // lancamento | finalizada | pausada; null quando o servidor não disse
  pubStatus: Publicacao | null;
  // Texto livre, como na web; a tela só ABRE o que for endereço.
  link: string | null;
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
  first_chapter: number | null;
  releituras: string | null;
  finalizacoes: string | null;
  created_at: string | null;
  resenha: string | null;
  resenha_spoiler: number | null;
  nota: string | null;
  nota_publica: number | null;
  temporada: number | null;
  volumes: string | null;
  midia_id: string | null;
  pub_status: string | null;
  link: string | null;
  updated_at: number;
};

// As listas moram como JSON no SQLite. Só este código as escreve, mas uma
// linha corrompida não pode derrubar a estante inteira: vira lista vazia.
const lista = (texto: string | null): string[] => {
  try {
    const valor: unknown = JSON.parse(texto ?? "[]");
    return Array.isArray(valor) ? valor.filter((d): d is string => typeof d === "string") : [];
  } catch {
    return [];
  }
};

// O mapa de volumes mora como JSON. Mesma guarda das listas: corrompido
// vira "sem mapa".
const mapaDeVolumes = (texto: string | null): Faixa[] => {
  try {
    return faixasDoMapa(JSON.parse(texto ?? "[]"));
  } catch {
    return [];
  }
};

// O que a tela recebe de volta de um avanço: onde o capítulo ficou e por
// quê. As regras moram aqui (ADR 0028), e a tela só conta à pessoa.
export type Volta = {
  status: string;
  chapter?: number;
  finalizacoes?: string[];
  releituras?: string[];
};

// O que se pode mudar numa obra pela porta única. Desde o Passo 9h (ADR
// 0034), a obra inteira: tipo, capa, link, capítulo inicial, temporada, o
// mapa de volumes e o vínculo com o catálogo.
export type CamposEditaveis = Partial<
  Pick<
    Obra,
    | "chapter"
    | "status"
    | "favorite"
    | "rating"
    | "name"
    | "lastChapter"
    | "tags"
    | "serie"
    | "pubStatus"
    | "tipo"
    | "coverUrl"
    | "link"
    | "primeiroCapitulo"
    | "temporada"
    | "volumes"
    | "midiaId"
  >
>;

type Plano = {
  sets: string[];
  valores: unknown[];
  paraBanco: Record<string, unknown>;
  volta?: Volta;
};

export type ResultadoDoAvanco = {
  capitulo: number;
  mudou: boolean;
  // obra finalizada: o capítulo não mexe (a saída é o Reler)
  travada?: boolean;
  // o + esbarrou no total: o aviso diz o número e a saída
  teto?: string;
  // atravessou o último capítulo: finalizou sozinha, e isto desfaz
  fim?: { volta: Volta };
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
  primeiroCapitulo: l.first_chapter ?? null,
  releituras: lista(l.releituras),
  finalizacoes: lista(l.finalizacoes),
  criadaEm: l.created_at ?? null,
  resenha: l.resenha ?? null,
  resenhaSpoiler: l.resenha_spoiler === 1,
  nota: l.nota ?? null,
  notaPublica: l.nota_publica === 1,
  volumes: mapaDeVolumes(l.volumes),
  temporada: l.temporada ?? null,
  midiaId: l.midia_id ?? null,
  pubStatus: ehPublicacao(l.pub_status) ? l.pub_status : null,
  link: l.link ?? null,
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
      // O vínculo com o catálogo (ADR 0031). Só um uuid vale: a chave
      // estrangeira recusaria outra coisa, e a operação morreria na
      // quarentena. Sem vínculo, a obra entra igual — vínculo é enfeite.
      midiaId?: string | null;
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
      primeiroCapitulo: null,
      releituras: [],
      finalizacoes: [],
      // O servidor carimba o dele no insert; até a descida trazê-lo, o
      // início da 1ª leitura é este instante.
      criadaEm: new Date(momento).toISOString(),
      resenha: null,
      resenhaSpoiler: false,
      nota: null,
      notaPublica: false,
      volumes: [],
      temporada: null,
      midiaId: ehUuid(dados.midiaId) ? (dados.midiaId as string) : null,
      pubStatus: null,
      link: null,
      atualizadaEm: momento,
    };

    await comFila(async () => {
      await banco.executar(
        `insert into obras
           (id, user_id, name, chapter, last_chapter, status, tipo, tags, cover_url, created_at,
            midia_id, updated_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          obra.criadaEm,
          obra.midiaId,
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
          // Como a web: a coluna só vai quando há vínculo.
          ...(obra.midiaId ? { midia_id: obra.midiaId } : {}),
        },
      });
    });
    marcarEstanteAlterada(userId);

    return obra;
  }

  // ---------- importar uma lista de fora (Passo 9i, ADR 0035) ----------
  // O `importarObras` da web, sem a rede no meio: cada obra entra no SQLite
  // e na fila como um insert comum (com a anotação, quando há, no mesmo
  // `notes` da Nova obra), e sobe quando a sincronização rodar.
  //
  // Em blocos, cada um numa transação: setecentas obras numa transação só
  // seguraria o banco local o tempo todo, e uma de cada vez seriam
  // setecentas idas ao disco. Uma obra que fere um limite do banco é
  // contada como falha e fica de fora — sem levar as outras junto, e sem
  // morrer depois na quarentena da fila.
  //
  // A capa que não é https não derruba a obra: a obra entra sem capa.
  const BLOCO_DA_IMPORTACAO = 50;

  async function importar(
    userId: string,
    obras: readonly ObraImportada[],
    aoAndar?: (feitas: number, total: number) => void
  ): Promise<{ criadas: number; falhas: number; naoEntraram: number[] }> {
    let criadas = 0;
    let falhas = 0;
    // A POSIÇÃO de cada obra que não entrou, na lista recebida: o backup
    // (Passo 12g) diz qual foi, e não só quantas.
    const naoEntraram: number[] = [];
    for (let i = 0; i < obras.length; i += BLOCO_DA_IMPORTACAO) {
      const parte = obras.slice(i, i + BLOCO_DA_IMPORTACAO).map((o, j) => ({ o, pos: i + j }));
      const passa = (o: ObraImportada) => {
        const recusa =
          conferirNome(o.name) ??
          conferirCapitulo(o.chapter) ??
          (o.lastChapter === null ? null : conferirCapitulo(o.lastChapter, "capituloFinal")) ??
          conferirTags(o.tags) ??
          (o.rating === undefined ? null : conferirNota(o.rating));
        return !recusa && NOMES_DE_TIPO.includes(o.tipo);
      };
      const validas = parte.filter(({ o }) => passa(o)).map(({ o }) => o);
      for (const { o, pos } of parte) if (!passa(o)) naoEntraram.push(pos);
      falhas += parte.length - validas.length;
      try {
        await comFila(async () => {
          for (const o of validas) {
            const tmp = `${PREFIXO_TEMPORARIO}${gerarId()}`;
            const momento = agora();
            const capa = o.coverUrl && !conferirCapa(o.coverUrl) ? o.coverUrl : null;
            const pub = o.pubStatus && ehPublicacao(o.pubStatus) ? o.pubStatus : null;
            const nota = o.nota?.trim() || null;
            // O resto da obra, quando ela vem de um backup (Passo 12g): os
            // limites já foram conferidos na prévia (`paraImportada`).
            const extras = {
              link: o.link?.trim() || null,
              favorite: o.favorite === true,
              first_chapter: o.primeiroCapitulo ?? null,
              serie: o.serie?.trim() || null,
              temporada: o.temporada ?? null,
              volumes: o.volumes ?? [],
              releituras: o.releituras ?? [],
              finalizacoes: o.finalizacoes ?? [],
              resenha: o.resenha?.trim() || null,
              resenha_spoiler: o.resenhaSpoiler === true,
            };
            await banco.executar(
              `insert into obras
                 (id, user_id, name, chapter, last_chapter, status, tipo, tags, cover_url,
                  rating, pub_status, nota, created_at, updated_at, link, favorite,
                  first_chapter, serie, temporada, volumes, releituras, finalizacoes, resenha,
                  resenha_spoiler)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                tmp,
                userId,
                o.name.trim(),
                o.chapter,
                o.lastChapter,
                o.status,
                o.tipo,
                JSON.stringify(o.tags),
                capa,
                o.rating ?? null,
                pub,
                nota,
                new Date(momento).toISOString(),
                momento,
                extras.link,
                extras.favorite ? 1 : 0,
                extras.first_chapter,
                extras.serie,
                extras.temporada,
                JSON.stringify(extras.volumes),
                JSON.stringify(extras.releituras),
                JSON.stringify(extras.finalizacoes),
                extras.resenha,
                extras.resenha_spoiler ? 1 : 0,
              ]
            );
            await fila.enfileirar(userId, {
              tipo: "insert",
              tmp,
              campos: {
                name: o.name.trim(),
                chapter: o.chapter,
                last_chapter: o.lastChapter,
                status: o.status,
                tipo: o.tipo,
                tags: o.tags,
                cover_url: capa,
                ...(o.rating !== undefined ? { rating: o.rating } : {}),
                ...(pub ? { pub_status: pub } : {}),
                // a anotação PRIVADA vai para `obras_notas` na subida
                ...(nota ? { notes: nota, notes_publica: false } : {}),
                // só o que difere do padrão do banco sobe: a obra da lista
                // de fora continua subindo o mesmo insert de antes
                ...(extras.link ? { link: extras.link } : {}),
                ...(extras.favorite ? { favorite: true } : {}),
                ...(extras.first_chapter !== null ? { first_chapter: extras.first_chapter } : {}),
                ...(extras.serie ? { serie: extras.serie } : {}),
                ...(extras.temporada !== null ? { temporada: extras.temporada } : {}),
                ...(extras.volumes.length ? { volumes: extras.volumes } : {}),
                ...(extras.releituras.length ? { releituras: extras.releituras } : {}),
                ...(extras.finalizacoes.length ? { finalizacoes: extras.finalizacoes } : {}),
                ...(extras.resenha ? { resenha: extras.resenha } : {}),
                ...(extras.resenha_spoiler ? { resenha_spoiler: true } : {}),
              },
            });
          }
        });
        criadas += validas.length;
      } catch {
        // O bloco inteiro voltou atrás (transação): conta como falha, e o
        // resto da lista segue.
        falhas += validas.length;
        for (const { o, pos } of parte) if (passa(o)) naoEntraram.push(pos);
      }
      aoAndar?.(Math.min(i + BLOCO_DA_IMPORTACAO, obras.length), obras.length);
    }
    return { criadas, falhas, naoEntraram: naoEntraram.sort((a, b) => a - b) };
  }

  // ---------- uma mudança vira um plano, e o plano vira gravação ----------
  // Separado em dois para o lote (Passo 9d) passar pelas MESMAS regras que
  // a edição de uma obra só, numa transação para todas.
  function planejar(antes: Obra | null, campos: CamposEditaveis, momento: number): Plano {
    // ---------- mudar o status passa pelas regras de fim (ADR 0028) ----------
    // A web as aplica no `mudarStatus`, que é por onde todo caminho passa;
    // aqui a porta única é esta. Quem ACABOU os capítulos não troca de
    // status à mão (a saída é o Reler, ou sair capítulo novo). Atravessar
    // para "Finalizado" carimba a data e, sem capítulo junto, leva o
    // progresso até o total — e esse salto volta com um desfazer, porque
    // depois dele a obra tranca.
    let finalizacoes: string[] | undefined;
    let volta: Volta | undefined;
    let capitulo = campos.chapter;
    if (campos.status !== undefined) {
      if (!antes) throw new Error("obra não encontrada");
      if (statusTravado(antes)) {
        throw Object.assign(new Error(avisoDeStatusTravado(antes)), { campo: "status" });
      }
      const pedido =
        capitulo === undefined
          ? { status: campos.status }
          : { status: campos.status, chapter: capitulo };
      const mudanca = completarProgresso(antes, carimbarFim(antes, pedido, new Date(momento)));
      finalizacoes = mudanca.finalizacoes;
      if (capitulo === undefined && typeof mudanca.chapter === "number") {
        capitulo = mudanca.chapter;
        volta = { ...semCarimbo(antes, antes.status), chapter: antes.chapter };
      }
    }

    const paraBanco: Record<string, unknown> = {};
    const sets: string[] = ["updated_at = ?"];
    const valores: unknown[] = [momento];

    if (finalizacoes !== undefined) {
      sets.push("finalizacoes = ?");
      valores.push(JSON.stringify(finalizacoes));
      paraBanco.finalizacoes = finalizacoes;
    }
    if (capitulo !== undefined) {
      sets.push("chapter = ?");
      valores.push(capitulo);
      paraBanco.chapter = capitulo;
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
    // A pasta é a coluna `serie`. Vazia é "sem pasta", e vai como null —
    // o mesmo `pasta.trim() || null` da web.
    if (campos.serie !== undefined) {
      const serie = campos.serie?.trim() || null;
      sets.push("serie = ?");
      valores.push(serie);
      paraBanco.serie = serie;
    }
    // Só a conferida a mexe (Passo 9f), e só com um dos três valores do
    // `obras_pub_status_check`: outro morreria na quarentena.
    if (campos.pubStatus !== undefined && ehPublicacao(campos.pubStatus)) {
      sets.push("pub_status = ?");
      valores.push(campos.pubStatus);
      paraBanco.pub_status = campos.pubStatus;
    }
    // ---------- o resto da obra (Passo 9h, ADR 0034) ----------
    // Só um dos seis tipos do `obras_tipo_check`: outro morreria na
    // quarentena. As conferências de valor moram no `mudarCampos`.
    if (campos.tipo !== undefined && NOMES_DE_TIPO.includes(campos.tipo)) {
      sets.push("tipo = ?");
      valores.push(campos.tipo);
      paraBanco.tipo = campos.tipo;
    }
    // Capa e link: texto aparado, e vazio é "sem" (null), como a web.
    if (campos.coverUrl !== undefined) {
      const capa = campos.coverUrl?.trim() || null;
      sets.push("cover_url = ?");
      valores.push(capa);
      paraBanco.cover_url = capa;
    }
    if (campos.link !== undefined) {
      const link = campos.link?.trim() || null;
      sets.push("link = ?");
      valores.push(link);
      paraBanco.link = link;
    }
    if (campos.primeiroCapitulo !== undefined) {
      sets.push("first_chapter = ?");
      valores.push(campos.primeiroCapitulo);
      paraBanco.first_chapter = campos.primeiroCapitulo;
    }
    if (campos.temporada !== undefined) {
      sets.push("temporada = ?");
      valores.push(campos.temporada);
      paraBanco.temporada = campos.temporada;
    }
    // O mapa é ordenado e limpo antes de gravar. No servidor, mapa vazio é
    // null — "não tem volumes", e não "tem zero" —; no SQLite a coluna é
    // `not null default '[]'`.
    if (campos.volumes !== undefined) {
      const mapa = normalizarMapa(campos.volumes).map(({ v, de, ate }) => ({
        v: Number(v),
        de: Number(de),
        ate: Number(ate),
      }));
      sets.push("volumes = ?");
      valores.push(JSON.stringify(mapa));
      paraBanco.volumes = mapa.length ? mapa : null;
    }
    // O vínculo: só uuid, ou null para desfazer. A web nunca manda o null
    // (trocar o tipo lá apaga o vínculo da tela, e o servidor o mantém);
    // aqui ele sobe, e a obra deixa de apontar para a mídia de outro tipo.
    if (campos.midiaId !== undefined) {
      const midia = ehUuid(campos.midiaId) ? (campos.midiaId as string) : null;
      sets.push("midia_id = ?");
      valores.push(midia);
      paraBanco.midia_id = midia;
    }
    return volta ? { sets, valores, paraBanco, volta } : { sets, valores, paraBanco };
  }

  // Dentro de uma transação já aberta (`comFila`).
  async function gravar(userId: string, id: string, plano: Plano): Promise<void> {
    await banco.executar(`update obras set ${plano.sets.join(", ")} where user_id = ? and id = ?`, [
      ...plano.valores,
      userId,
      id,
    ]);
    await fila.enfileirar(userId, { tipo: "update", id, campos: plano.paraBanco });
    marcarEstanteAlterada(userId);
  }

  async function mudarCampos(
    userId: string,
    id: string,
    campos: CamposEditaveis
  ): Promise<{ volta?: Volta }> {
    const recusa =
      (campos.name === undefined ? null : conferirNome(campos.name)) ??
      (campos.chapter === undefined ? null : conferirCapitulo(campos.chapter)) ??
      (campos.lastChapter === undefined || campos.lastChapter === null
        ? null
        : conferirCapitulo(campos.lastChapter, "capituloFinal")) ??
      (campos.rating === undefined ? null : conferirNota(campos.rating)) ??
      (campos.tags === undefined ? null : conferirTags(campos.tags)) ??
      (campos.serie === undefined || campos.serie === null ? null : conferirPasta(campos.serie)) ??
      (campos.primeiroCapitulo === undefined || campos.primeiroCapitulo === null
        ? null
        : conferirCapitulo(campos.primeiroCapitulo, "capituloInicial")) ??
      (campos.coverUrl === undefined || campos.coverUrl === null
        ? null
        : conferirCapa(campos.coverUrl)) ??
      (campos.link === undefined || campos.link === null ? null : conferirLink(campos.link)) ??
      (campos.temporada === undefined ? null : conferirTemporada(campos.temporada)) ??
      (campos.volumes === undefined ? null : conferirVolumes(campos.volumes));
    if (recusa) throw Object.assign(new Error(recusa.motivo), { campo: recusa.campo });

    const momento = agora();
    const antes = campos.status === undefined ? null : await porId(userId, id);
    const plano = planejar(antes, campos, momento);
    await comFila(() => gravar(userId, id, plano));
    return plano.volta ? { volta: plano.volta } : {};
  }

  // ---------- a mesma mudança em várias obras (Passo 9d, ADR 0030) ----------
  // O `aplicarEmLote` da web: cada obra ganha a SUA mudança — o carimbo de
  // fim e o salto até o total dependem do que já havia em cada uma —, e a
  // trava do status vale por obra. Aplica no que dá e conta o resto:
  // recusar as dez porque três estão travadas puniria as sete, e pular em
  // silêncio deixaria a pessoa achando que funcionou em todas. A trava só
  // entra quando a mudança MEXE no status; favoritar não tem nada com ela.
  //
  // Diferente da web, tudo numa transação só: ou as dez gravam (no SQLite e
  // na fila), ou nenhuma. Obra que sumiu entre marcar e aplicar (a descida
  // a apagou) é só ignorada.
  async function mudarEmLote(
    userId: string,
    ids: readonly string[],
    campos: Pick<CamposEditaveis, "status" | "favorite">
  ): Promise<{ feitas: number; barradas: number; voltas: { id: string; volta: Volta }[] }> {
    const momento = agora();
    const obras: Obra[] = [];
    for (const id of new Set(ids)) {
      const obra = await porId(userId, id);
      if (obra) obras.push(obra);
    }
    const alvos =
      campos.status === undefined ? obras : obras.filter((obra) => !statusTravado(obra));
    const planos = alvos.map((obra) => ({ id: obra.id, plano: planejar(obra, campos, momento) }));
    await comFila(async () => {
      for (const { id, plano } of planos) await gravar(userId, id, plano);
    });
    return {
      feitas: alvos.length,
      barradas: obras.length - alvos.length,
      voltas: planos.flatMap(({ id, plano }) => (plano.volta ? [{ id, volta: plano.volta }] : [])),
    };
  }

  // ---------- arquivar as marcadas ----------
  // O `arquivarSelecionadas` da web: só as que ainda não estão arquivadas,
  // e conta o que realmente foi arquivado. Uma diferença: obra que já tem
  // as 30 tags do teto não cabe a tag do arquivo — o banco a recusaria
  // (23514), a operação morreria na quarentena e a tela diria que
  // arquivou. Ela fica de fora, e é contada.
  async function arquivarEmLote(
    userId: string,
    ids: readonly string[]
  ): Promise<{ arquivadas: number; semEspaco: number }> {
    const momento = agora();
    const planos: { id: string; plano: Plano }[] = [];
    let semEspaco = 0;
    for (const id of new Set(ids)) {
      const obra = await porId(userId, id);
      if (!obra || estaArquivada(obra)) continue;
      const tags = alternarArquivo(obra);
      if (conferirTags(tags)) {
        semEspaco += 1;
        continue;
      }
      planos.push({ id, plano: planejar(obra, { tags }, momento) });
    }
    await comFila(async () => {
      for (const { id, plano } of planos) await gravar(userId, id, plano);
    });
    return { arquivadas: planos.length, semEspaco };
  }

  // ---------- organizar as marcadas: pasta e #tag ----------
  // `aplicarEmLote({ serie })` e `etiquetarEmLote` da web. Uma transação só
  // (ou todas gravam, na tabela e na fila, ou nenhuma); obra que sumiu entre
  // marcar e aplicar é ignorada. A tag SOMA à lista de cada obra, que é
  // diferente em cada uma; a que já tem não grava nada, e a que já está nas 30
  // do teto ficaria recusada pelo banco (23514) e morreria na quarentena: fica
  // de fora e é contada.
  async function pastaEmLote(
    userId: string,
    ids: readonly string[],
    pasta: string | null
  ): Promise<{ mudadas: number }> {
    const momento = agora();
    const planos: { id: string; plano: Plano }[] = [];
    for (const id of new Set(ids)) {
      const obra = await porId(userId, id);
      if (!obra || (obra.serie?.trim() || null) === pasta) continue;
      planos.push({ id, plano: planejar(obra, { serie: pasta }, momento) });
    }
    await comFila(async () => {
      for (const { id, plano } of planos) await gravar(userId, id, plano);
    });
    return { mudadas: planos.length };
  }

  async function etiquetarEmLote(
    userId: string,
    ids: readonly string[],
    tag: string
  ): Promise<{ etiquetadas: number; jaTinham: number; cheias: number }> {
    const momento = agora();
    const planos: { id: string; plano: Plano }[] = [];
    let jaTinham = 0;
    let cheias = 0;
    for (const id of new Set(ids)) {
      const obra = await porId(userId, id);
      if (!obra) continue;
      const soma = somarTag(obra.tags, tag);
      if ("ja" in soma) jaTinham += 1;
      else if ("cheia" in soma) cheias += 1;
      else planos.push({ id, plano: planejar(obra, { tags: soma.tags }, momento) });
    }
    await comFila(async () => {
      for (const { id, plano } of planos) await gravar(userId, id, plano);
    });
    return { etiquetadas: planos.length, jaTinham, cheias };
  }

  // ---------- a anotação privada (Passo 9c, ADR 0029) ----------
  // Na fila ela viaja como `notes`/`notes_publica`, os nomes da web: é a
  // subida (dados/obras.ts) que a tira da obra e a grava em `obras_notas`.
  // Texto vazio é "sem anotação" e apaga a linha no servidor. A marca de
  // publicar só vale com texto, e vem sempre de quem chamou: reescrever o
  // texto não renova sozinho uma permissão de publicar.
  async function mudarNota(
    userId: string,
    id: string,
    texto: string,
    publica: boolean
  ): Promise<void> {
    const limpo = texto.trim();
    const marca = limpo !== "" && publica;
    const momento = agora();
    await comFila(async () => {
      await banco.executar(
        "update obras set nota = ?, nota_publica = ?, updated_at = ? where user_id = ? and id = ?",
        [limpo || null, marca ? 1 : 0, momento, userId, id]
      );
      await fila.enfileirar(userId, {
        tipo: "update",
        id,
        campos: { notes: limpo || null, notes_publica: marca },
      });
    });
  }

  // ---------- as anotações em lote, no aparelho (Passo 12e, ADR 0041) ----------
  // Chamada DEPOIS de o banco confirmar (`notasEmLote.ts`), com a trava da
  // sincronização tomada. Muda a marca de toda obra com texto — sem mexer
  // no `updated_at`: nada foi editado, e a obra não sobe em "Recentes" — e
  // reescreve, na fila, cada edição de anotação ainda pendente com a marca
  // nova. Sem a reescrita, uma edição offline antiga subiria depois e
  // desfaria o lote. A reescrita leva o texto de agora: a fila funde com a
  // operação parada; a que já estava no ar ganha uma sucessora que sobe
  // depois dela.
  async function marcarNotas(userId: string, publica: boolean): Promise<number> {
    return comFila(async () => {
      const comTexto = await banco.todas<{ id: string; nota: string }>(
        "select id, nota from obras where user_id = ? and nota is not null and trim(nota) <> ''",
        [userId]
      );
      await banco.executar(
        "update obras set nota_publica = ? where user_id = ? and nota is not null and trim(nota) <> ''",
        [publica ? 1 : 0, userId]
      );
      const textos = new Map(comTexto.map((o) => [o.id, o.nota.trim()]));
      const pendentes = new Set<string>();
      for (const op of await fila.pendentesDe(userId)) {
        if (!("notes_publica" in op.campos)) continue;
        const id = op.tipo === "insert" ? op.tmp : op.tipo === "update" ? op.id : null;
        if (id) pendentes.add(id);
      }
      let reescritas = 0;
      for (const id of pendentes) {
        // Sem texto agora, a operação pendente já leva "sem anotação", e a
        // marca some junto: não há o que reescrever.
        const texto = textos.get(id);
        if (texto === undefined) continue;
        await fila.enfileirar(userId, {
          tipo: "update",
          id,
          campos: { notes: texto, notes_publica: publica },
        });
        reescritas += 1;
      }
      return reescritas;
    });
  }

  // ---------- a resenha ----------
  // Coluna de `obras` (resenhas.sql), editável. A recusa vem antes da fila:
  // vazia, acima de 2.000 caracteres (a constraint) ou com palavrão (o
  // filtro que a web aplica antes de salvar).
  async function mudarResenha(
    userId: string,
    id: string,
    texto: string,
    spoiler: boolean
  ): Promise<void> {
    const motivo = recusaDaResenha(texto);
    if (motivo) throw Object.assign(new Error(motivo), { campo: "resenha" });
    const limpo = texto.trim();
    const momento = agora();
    await comFila(async () => {
      await banco.executar(
        "update obras set resenha = ?, resenha_spoiler = ?, updated_at = ? where user_id = ? and id = ?",
        [limpo, spoiler ? 1 : 0, momento, userId, id]
      );
      await fila.enfileirar(userId, {
        tipo: "update",
        id,
        campos: { resenha: limpo, resenha_spoiler: spoiler },
      });
    });
  }

  // ---------- o Reler: recomeça e guarda a data ----------
  // Zera o capítulo (para antes do primeiro), devolve a obra para "Lendo" e
  // acrescenta a data à lista. Não mexe na meta nem nas leituras: recomeçar
  // não é ler. É a saída das duas travas.
  //
  // Devolve também o desfazer — que a web não tem. No celular o toque
  // errado é bem mais provável que o clique, e sem volta ele grava uma
  // releitura falsa no histórico (ADR 0028).
  async function reler(userId: string, id: string) {
    const obra = await porId(userId, id);
    if (!obra) throw new Error("obra não encontrada");
    const momento = agora();
    const mudanca = recomecar(obra, new Date(momento));
    await comFila(async () => {
      await banco.executar(
        `update obras set chapter = ?, status = ?, releituras = ?, updated_at = ?
         where user_id = ? and id = ?`,
        [mudanca.chapter, mudanca.status, JSON.stringify(mudanca.releituras), momento, userId, id]
      );
      await fila.enfileirar(userId, { tipo: "update", id, campos: { ...mudanca } });
    });
    marcarEstanteAlterada(userId);
    const volta: Volta = {
      status: obra.status,
      chapter: obra.chapter,
      releituras: obra.releituras,
    };
    return { mudanca, volta };
  }

  // ---------- desfazer o fim, o salto ou o Reler ----------
  // Volta a obra a EXATAMENTE o que era — o status e o que mais a mudança
  // tocou (capítulo, lista de términos, lista de releituras). Passa por
  // fora das regras de propósito: depois do salto a obra está travada, e o
  // desfazer é justamente a saída que a trava não pode bloquear.
  function planoDaVolta(volta: Volta, momento: number): Plano {
    const paraBanco: Record<string, unknown> = { status: volta.status };
    const sets = ["status = ?"];
    const valores: unknown[] = [volta.status];
    if (volta.chapter !== undefined) {
      sets.push("chapter = ?");
      valores.push(volta.chapter);
      paraBanco.chapter = volta.chapter;
    }
    if (volta.finalizacoes !== undefined) {
      sets.push("finalizacoes = ?");
      valores.push(JSON.stringify(volta.finalizacoes));
      paraBanco.finalizacoes = volta.finalizacoes;
    }
    if (volta.releituras !== undefined) {
      sets.push("releituras = ?");
      valores.push(JSON.stringify(volta.releituras));
      paraBanco.releituras = volta.releituras;
    }
    sets.push("updated_at = ?");
    valores.push(momento);
    return { sets, valores, paraBanco };
  }

  async function desfazer(userId: string, id: string, volta: Volta): Promise<void> {
    await desfazerTodas(userId, [{ id, volta }]);
  }

  // O desfazer do lote: as obras que saltaram até o total voltam juntas,
  // na mesma transação, como saíram.
  async function desfazerTodas(
    userId: string,
    voltas: readonly { id: string; volta: Volta }[]
  ): Promise<void> {
    const momento = agora();
    await comFila(async () => {
      for (const { id, volta } of voltas) await gravar(userId, id, planoDaVolta(volta, momento));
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
  //
  // ---------- e as regras de fim valem aqui, para as quatro telas ----------
  // Estante, detalhe, Pilha e Ler chamam este mesmo `avancar` (o
  // `mudarCap` da web): obra finalizada não mexe; o + não passa do total
  // (sem rebaixar quem já passou); e atravessar o último capítulo finaliza
  // a obra, com a data, na MESMA gravação do capítulo.
  async function avancar(userId: string, id: string, quanto = 1): Promise<ResultadoDoAvanco> {
    const obra = await porId(userId, id);
    if (!obra) throw new Error("obra não encontrada");
    const antes = obra.chapter;
    if (capTravado(obra)) return { capitulo: antes, mudou: false, travada: true };
    if (quanto === 0) return { capitulo: antes, mudou: false };

    const pedido = Math.max(0, antes + quanto);
    const novo = limitarAoTotal(obra, pedido);
    const andou = novo - antes;
    if (andou === 0) {
      return pedido > novo
        ? { capitulo: antes, mudou: false, teto: avisoDeTeto(obra) }
        : { capitulo: antes, mudou: false };
    }

    const momento = agora();
    const carimbo = new Date(momento).toISOString();
    const devolver =
      andou < 0
        ? -Math.min(await leituras.saldoDaSemana(userId, id, new Date(momento)), -andou)
        : 0;

    const fim = chegouAoFim(obra, novo)
      ? carimbarFim(obra, { status: "finalizado" }, new Date(momento))
      : null;

    await comFila(async () => {
      if (fim) {
        await banco.executar(
          `update obras set chapter = ?, status = ?, finalizacoes = ?, updated_at = ?
           where user_id = ? and id = ?`,
          [novo, fim.status, JSON.stringify(fim.finalizacoes), momento, userId, id]
        );
        await fila.enfileirar(userId, {
          tipo: "update",
          id,
          campos: { chapter: novo, status: fim.status, finalizacoes: fim.finalizacoes },
        });
      } else {
        await banco.executar(
          "update obras set chapter = ?, updated_at = ? where user_id = ? and id = ?",
          [novo, momento, userId, id]
        );
        await fila.enfileirar(userId, { tipo: "update", id, campos: { chapter: novo } });
      }

      if (andou > 0) {
        // Ler é ver: o selo de capítulo novo some, como o `verNovidade` que
        // a web chama no + (ADR 0032).
        await banco.executar(
          "update conferidas set novos = 0 where user_id = ? and obra_id = ? and novos > 0",
          [userId, id]
        );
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
    marcarEstanteAlterada(userId);

    return fim
      ? { capitulo: novo, mudou: true, fim: { volta: semCarimbo(obra, obra.status) } }
      : { capitulo: novo, mudou: true };
  }

  // ---------- a conferida de capítulos novos (Passo 9f, ADR 0032) ----------
  // QUEM é conferida é a regra da web (`emConferida`): mangá e anime — os
  // dois tipos com fonte boa —, fora do arquivo, lendo, ou finalizados
  // cuja PUBLICAÇÃO continua (sem isso, a trava do status de quem acabou
  // os capítulos nunca destravaria: `last_chapter` só cresce por aqui).
  //
  // QUANTAS, por rodada, é decisão do app: no máximo `limite`, as conferidas
  // há mais tempo primeiro (as nunca conferidas antes de todas). A web
  // confere todas de uma vez — e uma conta de produção tem 598 obras nesse
  // recorte, que seriam 598 consultas seguidas no celular, todo dia.
  async function alvoDaConferida(
    userId: string,
    limite: number
  ): Promise<{ obras: Obra[]; conhecidos: Record<string, number> }> {
    const linhas = await banco.todas<
      LinhaDeObra & { conhecido: number | null; conferida_em: number | null }
    >(
      `select o.*, c.conhecido as conhecido, c.conferida_em as conferida_em
         from obras o
         left join conferidas c on c.user_id = o.user_id and c.obra_id = o.id
        where o.user_id = ? and o.tipo in ('manga', 'anime')
        order by c.conferida_em is not null, c.conferida_em, o.id`,
      [userId]
    );
    const obras: Obra[] = [];
    const conhecidos: Record<string, number> = {};
    for (const l of linhas) {
      const obra = paraObra(l);
      const emConferida =
        obra.status === "lendo" ||
        (obra.status === "finalizado" && obra.pubStatus === "lancamento");
      if (!emConferida || estaArquivada(obra)) continue;
      obras.push(obra);
      if (l.conhecido !== null) conhecidos[obra.id] = l.conhecido;
      if (obras.length >= limite) break;
    }
    return { obras, conhecidos };
  }

  // Grava o que a conferida achou, numa transação: o total que subiu e a
  // situação que mudou vão para a obra e para a fila (como qualquer edição,
  // pela porta única); o selo soma ao que ainda não foi visto; e TODA obra
  // da leva ganha a data, achando ou não — é isso que faz a próxima rodada
  // começar pelas outras.
  async function registrarConferida(
    userId: string,
    obras: readonly Obra[],
    resultados: Readonly<Record<string, ResultadoDaFonte | null | undefined>>,
    conhecidosAntes: Readonly<Record<string, number>>
  ): Promise<{ comNovidade: number; atualizadas: number }> {
    const momento = agora();
    const { novidades, atualizar, conhecidos } = aplicarConferida(
      obras.map((o) => ({ id: o.id, lastChapter: o.lastChapter, pubStatus: o.pubStatus })),
      resultados,
      conhecidosAntes
    );
    const porId = new Map(obras.map((o) => [o.id, o]));
    const planos: { id: string; plano: Plano }[] = [];
    for (const a of atualizar) {
      const campos: CamposEditaveis = {};
      // O total da fonte passa pelo mesmo limite do banco que a tela usa.
      if (a.last_chapter !== undefined && !conferirCapitulo(a.last_chapter, "capituloFinal")) {
        campos.lastChapter = a.last_chapter;
      }
      if (a.pub_status !== undefined && ehPublicacao(a.pub_status)) campos.pubStatus = a.pub_status;
      if (Object.keys(campos).length) {
        planos.push({ id: a.id, plano: planejar(porId.get(a.id) ?? null, campos, momento) });
      }
    }
    await comFila(async () => {
      for (const { id, plano } of planos) await gravar(userId, id, plano);
      for (const o of obras) {
        await banco.executar(
          `insert into conferidas (user_id, obra_id, conhecido, novos, conferida_em)
           values (?, ?, ?, ?, ?)
           on conflict(user_id, obra_id) do update set
             conhecido = excluded.conhecido,
             novos = conferidas.novos + excluded.novos,
             conferida_em = excluded.conferida_em`,
          [userId, o.id, conhecidos[o.id] ?? null, novidades[o.id] ?? 0, momento]
        );
      }
    });
    return { comNovidade: Object.keys(novidades).length, atualizadas: planos.length };
  }

  // O selo de cada obra: quantos capítulos saíram e ainda não foram vistos.
  async function novidades(userId: string): Promise<Record<string, number>> {
    const linhas = await banco.todas<{ obra_id: string; novos: number }>(
      "select obra_id, novos from conferidas where user_id = ? and novos > 0",
      [userId]
    );
    return Object.fromEntries(linhas.map((l) => [l.obra_id, l.novos]));
  }

  async function apagar(userId: string, id: string): Promise<void> {
    await comFila(async () => {
      await banco.executar("delete from obras where user_id = ? and id = ?", [userId, id]);
      await banco.executar("delete from conferidas where user_id = ? and obra_id = ?", [
        userId,
        id,
      ]);
      await leituras.apagarDaObra(userId, id);
      await fila.enfileirar(userId, { tipo: "delete", id });
    });
    marcarEstanteAlterada(userId);
  }

  // ---------- trocar de conta não apaga a estante da outra ----------
  // A tabela é por conta, como a fila. Quem sai e volta encontra o que
  // deixou, inclusive o que ainda não subiu.
  async function limparConta(userId: string): Promise<void> {
    await banco.executar("delete from obras where user_id = ?", [userId]);
    await banco.executar("delete from conferidas where user_id = ?", [userId]);
    await leituras.limparConta(userId);
    marcarEstanteAlterada(userId);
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
    await banco.executar("update conferidas set obra_id = ? where user_id = ? and obra_id = ?", [
      para,
      userId,
      de,
    ]);
    await leituras.remapear(userId, de, para);
    marcarEstanteAlterada(userId);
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
              rating, tags, serie, first_chapter, releituras, finalizacoes, created_at,
              resenha, resenha_spoiler, nota, nota_publica, temporada, volumes, midia_id,
              pub_status, link, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict(id, user_id) do update set
             name = excluded.name, chapter = excluded.chapter,
             last_chapter = excluded.last_chapter, status = excluded.status,
             tipo = excluded.tipo, cover_url = excluded.cover_url,
             favorite = excluded.favorite, rating = excluded.rating,
             tags = excluded.tags, serie = excluded.serie,
             first_chapter = excluded.first_chapter, releituras = excluded.releituras,
             finalizacoes = excluded.finalizacoes, created_at = excluded.created_at,
             resenha = excluded.resenha, resenha_spoiler = excluded.resenha_spoiler,
             nota = excluded.nota, nota_publica = excluded.nota_publica,
             temporada = excluded.temporada, volumes = excluded.volumes,
             midia_id = excluded.midia_id, pub_status = excluded.pub_status,
             link = excluded.link, updated_at = excluded.updated_at`,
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
            o.primeiroCapitulo,
            JSON.stringify(o.releituras),
            JSON.stringify(o.finalizacoes),
            o.criadaEm,
            o.resenha,
            o.resenhaSpoiler ? 1 : 0,
            o.nota,
            o.notaPublica ? 1 : 0,
            o.temporada,
            JSON.stringify(o.volumes),
            o.midiaId,
            o.pubStatus,
            o.link,
            o.atualizadaEm,
          ]
        );
      }
      // Apagada no servidor, as leituras dela foram junto (a chave
      // estrangeira é `on delete cascade`). Aqui também, senão a meta da
      // semana contaria capítulos de uma obra que não existe mais.
      for (const id of plano.apagar) {
        await banco.executar("delete from obras where user_id = ? and id = ?", [userId, id]);
        await banco.executar("delete from conferidas where user_id = ? and obra_id = ?", [
          userId,
          id,
        ]);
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
    importar,
    mudarCampos,
    mudarEmLote,
    arquivarEmLote,
    pastaEmLote,
    etiquetarEmLote,
    alvoDaConferida,
    registrarConferida,
    novidades,
    avancar,
    reler,
    desfazer,
    desfazerTodas,
    mudarNota,
    marcarNotas,
    mudarResenha,
    apagar,
    limparConta,
    remapear,
    receberDoServidor,
    leituras,
  };
}

export type Repositorio = ReturnType<typeof criarRepositorio>;
