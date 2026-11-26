import {
  alternarArquivo,
  chaveDoContexto,
  combinaComBusca,
  contarFiltros,
  criarOrdemEstavel,
  estaArquivada,
  filtrarObras,
  tagsVisiveis,
  type Criterios,
  type ObraFiltravel,
} from "@/nucleo/filtros";
import vetores from "@/nucleo/vetores/filtros.json";

// ---------- o porte contra a web (ADR 0007 e 0027) ----------
// O vetor é o que `lib/filtros.js`, `lib/arquivo.js` e
// `lib/ordem-estavel.js` respondem. As obras vêm na forma da web e viram a
// forma do app aqui — a mesma conversão que o repositório faz ao ler do
// SQLite.
type ObraDaWeb = (typeof vetores.obras)[number];

const paraApp = (o: ObraDaWeb): ObraFiltravel => ({
  id: o.id,
  name: o.name,
  status: o.status,
  tipo: o.tipo,
  favorite: o.favorite,
  rating: o.rating,
  tags: o.tags,
  serie: o.serie,
  chapter: o.chapter,
  lastChapter: o.last_chapter,
  atualizadaEm: Date.parse(o.updated_at),
});

const OBRAS = vetores.obras.map(paraApp);

describe("filtrarObras responde o que a web responde", () => {
  it("o vetor tem casos de verdade", () => {
    expect(vetores.filtros.length).toBeGreaterThan(40);
    // Se todo caso desse lista vazia, a comparação passaria sem provar nada.
    expect(vetores.filtros.filter((f) => f.ids.length > 1).length).toBeGreaterThan(25);
  });

  it.each(vetores.filtros.map((f) => [f.nome, f] as const))("%s", (_nome, caso) => {
    const ids = filtrarObras(OBRAS, caso.criterios as Criterios).map((o) => o.id);
    expect(ids).toEqual(caso.ids);
  });

  it("não mexe na lista recebida", () => {
    const antes = OBRAS.map((o) => o.id);
    filtrarObras(OBRAS, { ordem: "az" });
    expect(OBRAS.map((o) => o.id)).toEqual(antes);
  });
});

describe("contarFiltros", () => {
  it.each(vetores.contagens.map((c) => [JSON.stringify(c.criterios), c] as const))(
    "%s",
    (_nome, caso) => {
      expect(contarFiltros(caso.criterios)).toBe(caso.total);
    }
  );
});

describe("a tag reservada do arquivo", () => {
  it.each(vetores.arquivo.map((c) => [JSON.stringify(c.tags), c] as const))("%s", (_nome, caso) => {
    expect(estaArquivada({ tags: caso.tags })).toBe(caso.arquivada);
    expect(tagsVisiveis({ tags: caso.tags })).toEqual(caso.visiveis);
    expect(alternarArquivo({ tags: caso.tags })).toEqual(caso.alternada);
  });
});

describe("a ordem estável", () => {
  it("a chave do contexto é a da web", () => {
    for (const { criterios, chave } of vetores.chaves) {
      expect(chaveDoContexto(criterios as Criterios)).toBe(chave);
    }
  });

  it("cada passo da sequência responde o que a web respondeu", () => {
    const ordem = criarOrdemEstavel();
    for (const passo of vetores.ordem_estavel) {
      if (passo.esquecer) ordem.esquecer();
      const saida = ordem.aplicar(
        passo.entrada.map((id) => ({ id })),
        passo.chave
      );
      expect(saida.map((o) => o.id)).toEqual(passo.saida);
    }
  });

  // Na web o retrato é um só, do módulo. Aqui cada tela tem o seu: uma
  // instância não pode congelar a lista de outra.
  it("duas instâncias não dividem o retrato", () => {
    const a = criarOrdemEstavel();
    const b = criarOrdemEstavel();
    const chave = chaveDoContexto({});
    a.aplicar([{ id: "x" }, { id: "y" }], chave);
    expect(b.aplicar([{ id: "y" }, { id: "x" }], chave).map((o) => o.id)).toEqual(["y", "x"]);
  });
});

describe("o que não está no vetor", () => {
  // A web confia no sort estável do navegador; o porte desempata pela
  // posição de entrada, para não depender do motor. Com todas empatadas, a
  // saída tem de ser a entrada.
  it("empate total mantém a ordem de entrada, em toda ordenação", () => {
    const iguais = ["c", "a", "b"].map((id) => ({ ...OBRAS[0]!, id, name: "Mesmo nome" }));
    for (const ordem of ["recent", "az", "nota", "behind"] as const) {
      expect(filtrarObras(iguais, { ordem }).map((o) => o.id)).toEqual(["c", "a", "b"]);
    }
  });

  it("a busca por pasta não confunde pasta vazia com texto", () => {
    expect(combinaComBusca({ ...OBRAS[0]!, serie: null }, "null")).toBe(false);
  });
});
