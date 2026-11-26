import { DatabaseSync } from "node:sqlite";

import {
  MAXIMO,
  MINIMO,
  VALIDADE,
  chaveDeBusca,
  podar,
  valeCachear,
  venceu,
} from "@/nucleo/catalogo/cache";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import vetores from "@/nucleo/vetores/cache.json";
import { criarCacheDeBusca } from "@/recursos/catalogo/cache";
import type { BancoLocal } from "@/sync/fila";

function bancoDeTeste(): BancoLocal & { fechar(): void } {
  const db = new DatabaseSync(":memory:");
  return {
    async executar(sql, params = []) {
      db.prepare(sql).run(...(params as never[]));
    },
    async primeira<T>(sql: string, params: readonly unknown[] = []) {
      return ((db.prepare(sql).get(...(params as never[])) as T) ?? null) as T | null;
    },
    async todas<T>(sql: string, params: readonly unknown[] = []) {
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    async transacao<T>(tarefa: () => Promise<T>) {
      return tarefa();
    },
    fechar: () => db.close(),
  };
}

const sug = (titulo: string, extra: Partial<SugestaoComNota> = {}): SugestaoComNota => ({
  id: titulo,
  titulo,
  total: 0,
  pub: "lancamento",
  capa: null,
  ano: null,
  sinopse: "",
  generos: [],
  altTitles: [],
  adulto: false,
  ids: {},
  ...extra,
});

describe("as regras do cache batem com a web", () => {
  it("as constantes são as mesmas", () => {
    expect({ VALIDADE, MINIMO, MAXIMO }).toEqual(vetores.constantes);
  });

  it.each(
    vetores.chaveDeBusca.map(
      (c) => [`${c.nome} | ${String(c.tipo)} | ${String(c.limite)}`, c] as const
    )
  )("chaveDeBusca(%s)", (_r, caso) => {
    const feita =
      caso.tipo === null && caso.limite === null
        ? chaveDeBusca(caso.nome)
        : chaveDeBusca(caso.nome, caso.tipo ?? undefined, caso.limite ?? undefined);
    expect(feita).toBe(caso.saida);
  });

  // O mesmo nome procurado como anime e como mangá vai a fontes diferentes e
  // devolve totais diferentes. Foi assim que a web um dia gravou contagem de
  // capítulo como total de episódios.
  it("o tipo e o limite entram na chave", () => {
    expect(chaveDeBusca("x y z", "manga", 5)).not.toBe(chaveDeBusca("x y z", "anime", 5));
    expect(chaveDeBusca("x y z", "manga", 5)).not.toBe(chaveDeBusca("x y z", "manga", 20));
  });

  // Mesma limitação do `melhorTitulo`, e vem da mesma função: `normalizar`
  // joga fora tudo que não é a-z0-9.
  it("título só em coreano não tem chave, e portanto não tem cache", () => {
    expect(chaveDeBusca("외모지상주의")).toBe(null);
  });

  it.each(vetores.valeCachear.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "valeCachear(%s)",
    (_r, caso) => {
      expect(valeCachear(caso.entrada)).toBe(caso.saida);
    }
  );

  it.each(vetores.venceu.map((c) => [c.nome, c] as const))("venceu: %s", (_r, caso) => {
    expect(venceu(caso.entrada, Date.parse("2026-09-15T12:00:00Z"))).toBe(caso.saida);
  });

  // O relógio do aparelho volta de verdade (fuso, correção automática), e sem
  // isto a entrada ficaria válida por 24h a partir de uma data que ainda não
  // chegou.
  it("carimbo no futuro também vence", () => {
    expect(venceu({ em: 2_000 }, 1_000)).toBe(true);
  });

  it.each(vetores.podar.map((c) => [c.nome, c] as const))("podar: %s", (_r, caso) => {
    expect(podar(caso.entradas as never, caso.maximo)).toEqual(caso.saida);
  });
});

describe("o cache no banco local", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let relogio = Date.parse("2026-09-15T12:00:00Z");
  let cache: ReturnType<typeof criarCacheDeBusca>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = Date.parse("2026-09-15T12:00:00Z");
    cache = criarCacheDeBusca(banco, () => relogio);
    await cache.preparar();
  });

  afterEach(() => banco.fechar());

  it("o esquema pode ser aplicado duas vezes", async () => {
    await expect(cache.preparar()).resolves.toBeUndefined();
  });

  it("o que entra é o que sai", async () => {
    await cache.gravar("solo leveling", "manga", 5, [sug("Solo Leveling", { total: 201 })]);
    const lida = await cache.ler("solo leveling", "manga", 5);
    expect(lida).toEqual([sug("Solo Leveling", { total: 201 })]);
  });

  it("a mesma pergunta escrita de outro jeito acha a mesma entrada", async () => {
    await cache.gravar("Solo Leveling", "manga", 5, [sug("Solo Leveling")]);
    expect(await cache.ler("  solo  leveling!  ", "manga", 5)).toHaveLength(1);
  });

  it("outro tipo é outra pergunta", async () => {
    await cache.gravar("solo leveling", "manga", 5, [sug("Solo Leveling")]);
    expect(await cache.ler("solo leveling", "anime", 5)).toBe(null);
  });

  // ---------- guardar lista vazia trancaria a busca por 24h ----------
  // Lista vazia é justamente o que uma fonte fora do ar devolve: o "buscar de
  // novo" devolveria a mesma lista vazia sem tocar na rede.
  it("lista vazia não é guardada", async () => {
    expect(await cache.gravar("solo leveling", "manga", 5, [])).toBe(false);
    expect(await cache.quantas()).toBe(0);
  });

  it("termo curto não é guardado", async () => {
    expect(await cache.gravar("so", "manga", 5, [sug("X")])).toBe(false);
    expect(await cache.quantas()).toBe(0);
  });

  it("termo sem chave não é guardado nem lido", async () => {
    expect(await cache.gravar("외모지상주의", "manga", 5, [sug("X")])).toBe(false);
    expect(await cache.ler("외모지상주의", "manga", 5)).toBe(null);
  });

  it("depois de 24h a entrada vence e sai do banco", async () => {
    await cache.gravar("solo leveling", "manga", 5, [sug("X")]);
    relogio += VALIDADE + 1;

    expect(await cache.ler("solo leveling", "manga", 5)).toBe(null);
    expect(await cache.quantas()).toBe(0);
  });

  it("antes de 24h ela continua valendo", async () => {
    await cache.gravar("solo leveling", "manga", 5, [sug("X")]);
    relogio += VALIDADE - 1_000;
    expect(await cache.ler("solo leveling", "manga", 5)).toHaveLength(1);
  });

  it("gravar de novo atualiza a entrada e renova o carimbo", async () => {
    await cache.gravar("solo leveling", "manga", 5, [sug("Velho")]);
    relogio += 1_000;
    await cache.gravar("solo leveling", "manga", 5, [sug("Novo")]);

    expect(await cache.quantas()).toBe(1);
    expect((await cache.ler("solo leveling", "manga", 5))?.[0]?.titulo).toBe("Novo");
  });

  // Linha ilegível é linha que não existe: estourar tiraria a busca do ar por
  // causa de um JSON torto guardado por uma versão anterior.
  it("entrada ilegível é apagada, e a busca segue", async () => {
    await banco.executar("insert into busca_cache (chave, lista, em) values (?, ?, ?)", [
      "solo leveling|manga|5",
      "{isso não é json",
      relogio,
    ]);
    expect(await cache.ler("solo leveling", "manga", 5)).toBe(null);
    expect(await cache.quantas()).toBe(0);
  });

  it("entrada que é JSON mas não é lista também", async () => {
    await banco.executar("insert into busca_cache (chave, lista, em) values (?, ?, ?)", [
      "solo leveling|manga|5",
      '{"nao":"lista"}',
      relogio,
    ]);
    expect(await cache.ler("solo leveling", "manga", 5)).toBe(null);
  });

  // Mais velho primeiro: numa lista de buscas o que se repete é o que se
  // acabou de digitar.
  it("passando do teto, o mais velho sai", async () => {
    for (const nome of ["aaa", "bbb", "ccc", "ddd"]) {
      relogio += 1_000;
      await cache.gravar(nome, "manga", 5, [sug(nome)]);
    }
    expect(await cache.aparar(2)).toEqual(["aaa|manga|5", "bbb|manga|5"]);
    expect(await cache.quantas()).toBe(2);
    expect(await cache.ler("ddd", "manga", 5)).toHaveLength(1);
  });

  it("limpar apaga tudo", async () => {
    await cache.gravar("solo leveling", "manga", 5, [sug("X")]);
    await cache.limpar();
    expect(await cache.quantas()).toBe(0);
  });
});
