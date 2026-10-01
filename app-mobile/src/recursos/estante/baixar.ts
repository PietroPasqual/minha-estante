import type { ColunaDe } from "@/dados/esquema";
import type { Tabelas } from "@/dados/obras";
import type { ObraDoServidor } from "@/nucleo/conciliar";
import { ehUuid } from "@/nucleo/ids";
import { TIPO_PADRAO } from "@/nucleo/tipos";
import { ehPublicacao } from "@/nucleo/publicacao";
import { faixasDoMapa } from "@/nucleo/volumes";

// ---------- só o que a estante local guarda ----------
// Colunas explícitas (regra 3), e só as que a tabela `obras` do SQLite tem:
// o que não tem onde morar no aparelho (`compartilhada_de`), baixá-lo
// seria gastar rede de quem está no 4G para jogar fora. O `satisfies` faz
// um nome errado estourar no `tsc`, e o teste confere que cada uma tem
// coluna no SQLite.
export const COLUNAS_DA_ESTANTE = [
  "id",
  "name",
  "chapter",
  "last_chapter",
  "status",
  "tipo",
  "cover_url",
  "favorite",
  "rating",
  "tags",
  "serie",
  "first_chapter",
  "releituras",
  "finalizacoes",
  "created_at",
  "resenha",
  "resenha_spoiler",
  "temporada",
  "volumes",
  "midia_id",
  "pub_status",
  "link",
  "updated_at",
] as const satisfies readonly ColunaDe<"obras">[];

// ---------- a anotação desce de outra tabela (Passo 9c, ADR 0029) ----------
// `obras_notas` tem RLS só do dono, e a chave é `obra_id` — é ela o cursor
// da paginação. A marca `publica` vem junto do texto, na mesma leitura: duas
// consultas poderiam discordar no meio (o motivo da web, `comNotas`).
export const COLUNAS_DAS_NOTAS = [
  "obra_id",
  "texto",
  "publica",
] as const satisfies readonly ColunaDe<"obras_notas">[];

// O mesmo tamanho do `lerPaginas` da web.
export const TAMANHO_DA_PAGINA = 500;

type Bruta = Record<string, unknown>;

const finito = (valor: unknown): number | null => {
  if (valor === null || valor === undefined || valor === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
};

// As duas listas de datas (releituras, finalizacoes) só guardam texto: o
// CHECK do banco garante, e a peneira não confia.
const textos = (valor: unknown): string[] =>
  Array.isArray(valor) ? valor.filter((d): d is string => typeof d === "string") : [];

// `temporada` é inteiro de 1 a 99 no banco (`obras_temporada_check`).
const temporadaDe = (valor: unknown): number | null => {
  const n = finito(valor);
  return n !== null && Number.isInteger(n) && n >= 1 ? n : null;
};

// ---------- o que chega do servidor é dado, e não promessa ----------
// Mesmo desenho do `peneirarLeituras`. Linha sem id UUID ou sem nome não
// entra — o id é o que casa a obra com a fila e com as leituras, e uma
// obra sem nome é uma linha vazia na tela. O resto ganha um valor seguro
// em vez de derrubar a descida inteira por causa de uma linha.
//
// `status` e `tipo` passam CRUS: quem interpreta é a leitura (ADR 0023). A
// descida não pode trocar um status que o app não conhece por "lendo" no
// SQLite, senão uma alteração qualquer subiria o "lendo" por cima dele.
export function peneirarObras(linhas: readonly Bruta[] | null, agora: number): ObraDoServidor[] {
  const saida: ObraDoServidor[] = [];
  for (const l of linhas ?? []) {
    if (!ehUuid(l.id) || typeof l.name !== "string" || !l.name) continue;
    const atualizadaEm = typeof l.updated_at === "string" ? Date.parse(l.updated_at) : NaN;
    saida.push({
      id: l.id,
      name: l.name,
      chapter: Math.max(0, finito(l.chapter) ?? 0),
      lastChapter: finito(l.last_chapter),
      status: typeof l.status === "string" && l.status ? l.status : "lendo",
      tipo: typeof l.tipo === "string" && l.tipo ? l.tipo : TIPO_PADRAO,
      coverUrl: typeof l.cover_url === "string" && l.cover_url ? l.cover_url : null,
      favorite: l.favorite === true,
      rating: finito(l.rating),
      tags: Array.isArray(l.tags) ? l.tags.filter((t): t is string => typeof t === "string") : [],
      serie: typeof l.serie === "string" && l.serie ? l.serie : null,
      primeiroCapitulo: finito(l.first_chapter),
      releituras: textos(l.releituras),
      finalizacoes: textos(l.finalizacoes),
      criadaEm:
        typeof l.created_at === "string" && !Number.isNaN(Date.parse(l.created_at))
          ? l.created_at
          : null,
      resenha: typeof l.resenha === "string" && l.resenha.trim() ? l.resenha : null,
      resenhaSpoiler: l.resenha_spoiler === true,
      // A anotação não vem desta linha: quem a junta é `juntarNotas`.
      nota: null,
      notaPublica: false,
      volumes: faixasDoMapa(l.volumes),
      temporada: temporadaDe(l.temporada),
      // Só uuid: é chave estrangeira, e é o que a Descobrir compara.
      midiaId: ehUuid(l.midia_id) ? l.midia_id : null,
      // Só os três valores do banco; o resto é "não disse".
      pubStatus: ehPublicacao(l.pub_status) ? l.pub_status : null,
      // Texto livre (Passo 9h): vazio é "sem link".
      link: typeof l.link === "string" && l.link.trim() ? l.link : null,
      atualizadaEm: Number.isFinite(atualizadaEm) ? atualizadaEm : agora,
    });
  }
  return saida;
}

// ---------- página por página até vir uma vazia ----------
// O PostgREST corta a resposta (1.000 linhas no Supabase), e uma estante
// maior que isso chegaria pela metade, sem erro nenhum — a segunda metade
// seria APAGADA do aparelho pela conciliação, como se tivesse sido apagada
// em outro lugar. Por isso o laço, e por isso ele para só na página vazia,
// e não na página "menor que o limite": o servidor pode impor um limite
// menor que o pedido. O cursor tem de andar; se não andar, é erro, e não
// um laço infinito.
async function lerPaginas(
  tabelas: Tabelas,
  tabela: string,
  colunas: string,
  chave: string,
  userId: string,
  limite: number
): Promise<Bruta[]> {
  const linhas: Bruta[] = [];
  let cursor: string | null = null;
  for (;;) {
    const r = await tabelas.pagina(tabela, colunas, userId, cursor, limite, chave);
    if (r.error) throw Object.assign(new Error(r.error.message ?? "erro"), { code: r.error.code });
    const pagina = r.data ?? [];
    if (!pagina.length) return linhas;
    const proximo = pagina[pagina.length - 1]?.[chave];
    if (typeof proximo !== "string" || (cursor !== null && proximo <= cursor)) {
      throw new Error(`a leitura de ${tabela} não avançou`);
    }
    linhas.push(...pagina);
    cursor = proximo;
  }
}

export const lerEstante = (tabelas: Tabelas, userId: string, limite = TAMANHO_DA_PAGINA) =>
  lerPaginas(tabelas, "obras", COLUNAS_DA_ESTANTE.join(","), "id", userId, limite);

// Uma página que falha estoura a descida inteira, como nas obras: uma
// leitura incompleta não prova que as outras anotações estão vazias, e
// conciliar com ela APAGARIA do aparelho o texto que a pessoa escreveu.
export const lerNotas = (tabelas: Tabelas, userId: string, limite = TAMANHO_DA_PAGINA) =>
  lerPaginas(tabelas, "obras_notas", COLUNAS_DAS_NOTAS.join(","), "obra_id", userId, limite);

// Junta as anotações às obras que desceram. Texto vazio não é anotação; a
// marca de publicar só vale com texto (a mesma regra da subida).
export function juntarNotas(
  obras: readonly ObraDoServidor[],
  notas: readonly Bruta[]
): ObraDoServidor[] {
  const porObra = new Map<string, Bruta>();
  for (const n of notas) if (typeof n.obra_id === "string") porObra.set(n.obra_id, n);
  return obras.map((o) => {
    const n = porObra.get(o.id);
    const texto = typeof n?.texto === "string" && n.texto.trim() ? n.texto : null;
    return { ...o, nota: texto, notaPublica: texto !== null && n?.publica === true };
  });
}
