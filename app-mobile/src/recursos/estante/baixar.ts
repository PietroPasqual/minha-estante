import type { ColunaDe } from "@/dados/esquema";
import type { Tabelas } from "@/dados/obras";
import type { ObraDoServidor } from "@/nucleo/conciliar";
import { ehUuid } from "@/nucleo/ids";
import { TIPO_PADRAO } from "@/nucleo/tipos";

// ---------- só o que a estante local guarda ----------
// Colunas explícitas (regra 3), e só as que a tabela `obras` do SQLite tem:
// resenha, link e o resto não têm onde morar no aparelho ainda, e baixá-los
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
  "updated_at",
] as const satisfies readonly ColunaDe<"obras">[];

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
export async function lerEstante(
  tabelas: Tabelas,
  userId: string,
  limite = TAMANHO_DA_PAGINA
): Promise<Bruta[]> {
  const colunas = COLUNAS_DA_ESTANTE.join(",");
  const linhas: Bruta[] = [];
  let cursor: string | null = null;
  for (;;) {
    const r = await tabelas.pagina("obras", colunas, userId, cursor, limite);
    if (r.error) throw Object.assign(new Error(r.error.message ?? "erro"), { code: r.error.code });
    const pagina = r.data ?? [];
    if (!pagina.length) return linhas;
    const proximo = pagina[pagina.length - 1]?.id;
    if (typeof proximo !== "string" || (cursor !== null && proximo <= cursor)) {
      throw new Error("a leitura da estante não avançou");
    }
    linhas.push(...pagina);
    cursor = proximo;
  }
}
