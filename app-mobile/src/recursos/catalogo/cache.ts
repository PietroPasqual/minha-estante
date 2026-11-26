import {
  MAXIMO,
  VALIDADE,
  chaveDeBusca,
  podar,
  valeCachear,
  venceu,
} from "@/nucleo/catalogo/cache";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import type { NomeDeTipo } from "@/nucleo/tipos";
import { registrar } from "@/seguranca/logger";
import type { BancoLocal } from "@/sync/fila";

// ---------- o cache mora no SQLite, e não na memória ----------
// A web guarda no `localStorage`, que sobrevive ao recarregamento. O
// equivalente aqui é o banco local: um cache de memória some ao trocar de
// aba e voltar, que é justamente quando a pessoa refaz a mesma busca.
//
// A tabela NÃO é por conta, ao contrário de tudo o mais. O que está guardado
// é resposta de catálogo público sobre uma obra — não é dado de ninguém, e
// separar por conta faria quem troca de conta pagar a mesma busca de novo.
// O que NUNCA entra aqui é o termo cru: a chave é o termo normalizado, que é
// o mesmo que a web guarda, e nada disso vai para log (ver `registrar`).
export const ESQUEMA_DO_CACHE = [
  `create table if not exists busca_cache (
     chave text primary key,
     lista text not null,
     em integer not null
   )`,
  `create index if not exists busca_cache_por_idade on busca_cache (em)`,
];

type Linha = { chave: string; lista: string; em: number };

export function criarCacheDeBusca(banco: BancoLocal, agora: () => number = Date.now) {
  async function preparar(): Promise<void> {
    for (const sql of ESQUEMA_DO_CACHE) await banco.executar(sql);
  }

  async function ler(
    nome: string,
    tipo: NomeDeTipo,
    limite: number
  ): Promise<SugestaoComNota[] | null> {
    const chave = chaveDeBusca(nome, tipo, limite);
    if (!chave) return null;

    const linha = await banco.primeira<Linha>(
      "select chave, lista, em from busca_cache where chave = ?",
      [chave]
    );
    if (!linha) return null;

    if (venceu({ em: linha.em }, agora(), VALIDADE)) {
      await banco.executar("delete from busca_cache where chave = ?", [chave]);
      return null;
    }

    // Linha ilegível é linha que não existe: apagar e ir à rede é sempre o
    // pior caso aceitável. Estourar aqui tiraria a busca do ar por causa de
    // um JSON torto guardado por uma versão anterior.
    try {
      const lista = JSON.parse(linha.lista) as unknown;
      if (!Array.isArray(lista)) throw new Error("não é lista");
      return lista as SugestaoComNota[];
    } catch (erro) {
      registrar.aviso("entrada de cache ilegível; indo à rede", erro);
      await banco.executar("delete from busca_cache where chave = ?", [chave]);
      return null;
    }
  }

  // ---------- só resposta BOA entra ----------
  // Guardar a lista vazia faria o "buscar de novo" devolver a mesma lista
  // vazia por 24 horas sem tocar na rede — e lista vazia é justamente o que
  // uma fonte fora do ar devolve.
  async function gravar(
    nome: string,
    tipo: NomeDeTipo,
    limite: number,
    lista: readonly SugestaoComNota[]
  ): Promise<boolean> {
    if (!valeCachear(nome) || lista.length === 0) return false;
    const chave = chaveDeBusca(nome, tipo, limite);
    if (!chave) return false;

    await banco.executar(
      `insert into busca_cache (chave, lista, em) values (?, ?, ?)
         on conflict(chave) do update set lista = excluded.lista, em = excluded.em`,
      [chave, JSON.stringify(lista), agora()]
    );
    await aparar();
    return true;
  }

  async function aparar(maximo = MAXIMO): Promise<string[]> {
    const linhas = await banco.todas<{ chave: string; em: number }>(
      "select chave, em from busca_cache"
    );
    const mapa = Object.fromEntries(linhas.map((l) => [l.chave, { em: l.em }]));
    const fora = podar(mapa, maximo);
    for (const chave of fora)
      await banco.executar("delete from busca_cache where chave = ?", [chave]);
    return fora;
  }

  async function limpar(): Promise<void> {
    await banco.executar("delete from busca_cache");
  }

  async function quantas(): Promise<number> {
    const r = await banco.primeira<{ n: number }>("select count(*) as n from busca_cache");
    return r?.n ?? 0;
  }

  return { preparar, ler, gravar, aparar, limpar, quantas };
}

export type CacheDeBusca = ReturnType<typeof criarCacheDeBusca>;
