import { lerBuscaOpenLibrary } from "@/nucleo/catalogo/openlibrary";
import { limpar } from "@/nucleo/catalogo/sinopse";
import {
  capaDe,
  estadoDe,
  lerFilme,
  lerLista,
  lerSerie,
  mapaDeTemporadas,
} from "@/nucleo/catalogo/tmdb";
import { aOferecer, chaveDeGenero, generosConhecidos, nomeDeGenero } from "@/nucleo/generos";
import { criarPorteiro, segundosDeRetry } from "@/nucleo/limite";
import vetores from "@/nucleo/vetores/catalogo.json";
import generos from "@/nucleo/vetores/generos.json";

describe("o estado de publicação", () => {
  it.each(vetores.estadoDe.map((c) => [String(c.entrada), c] as const))(
    "estadoDe(%s)",
    (_r, caso) => {
      expect(estadoDe(caso.entrada)).toBe(caso.saida);
    }
  );

  // Os três que `obras_pub_status_check` aceita. Um quarto valor voltaria
  // 23514 — permanente — e a obra morreria na quarentena.
  it("nunca devolve nada fora dos três que a coluna aceita", () => {
    const fora = vetores.estadoDe
      .map((c) => c.saida)
      .filter((v) => !["lancamento", "finalizada", "pausada"].includes(v));
    expect(fora).toEqual([]);
  });
});

describe("a capa do TMDB", () => {
  it.each(vetores.capaDe.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "capaDe(%s)",
    (_r, caso) => {
      expect(capaDe(caso.entrada)).toBe(caso.saida);
    }
  );
});

describe("o mapa de temporadas", () => {
  it.each(vetores.mapaDeTemporadas.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(mapaDeTemporadas(caso.entrada)).toEqual(caso.saida);
  });

  // `season_number: 0` é "Especiais" no TMDB e entraria na frente da
  // primeira temporada; temporada anunciada vem com `episode_count: 0` e
  // bagunçaria a contagem de todas as seguintes.
  it("especiais e temporada anunciada ficam de fora", () => {
    const faixas = mapaDeTemporadas([
      { season_number: 0, episode_count: 8 },
      { season_number: 1, episode_count: 7 },
      { season_number: 2, episode_count: 0 },
    ]);
    expect(faixas).toEqual([{ v: 1, de: 1, ate: 7 }]);
  });

  it("a numeração é contínua entre temporadas", () => {
    const faixas = mapaDeTemporadas([
      { season_number: 1, episode_count: 12 },
      { season_number: 2, episode_count: 12 },
    ]);
    expect(faixas).toEqual([
      { v: 1, de: 1, ate: 12 },
      { v: 2, de: 13, ate: 24 },
    ]);
  });
});

describe("a leitura da série", () => {
  it.each(vetores.lerSerie.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(lerSerie(caso.entrada)).toEqual(caso.saida);
  });

  it("sem total oficial o número é somado das temporadas, e marcado como aproximado", () => {
    const caso = vetores.lerSerie.find((c) => c.nome.includes("sem total oficial"));
    expect(caso?.saida).toMatchObject({ aprox: true });
    expect(caso?.saida?.total).toBeGreaterThan(0);
  });
});

describe("a leitura do filme", () => {
  it.each(vetores.lerFilme.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(lerFilme(caso.entrada)).toEqual(caso.saida);
  });

  // A coluna `chapter` guarda MINUTOS quando o tipo é filme.
  it("o total de um filme é a duração em minutos", () => {
    const normal = vetores.lerFilme.find((c) => c.nome === "normal");
    expect(normal?.saida?.total).toBe(148);
  });
});

describe("a lista de sugestões do TMDB", () => {
  it.each(vetores.lerLista.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(lerLista(caso.entrada, caso.tipo)).toEqual(caso.saida);
  });

  it("resultado sem título nenhum é descartado, e não vira linha vazia", () => {
    const daSerie = vetores.lerLista.find((c) => c.nome === "série");
    expect(daSerie?.entrada.resultados).toHaveLength(3);
    expect(daSerie?.saida).toHaveLength(2);
  });

  it("a lista não traz contagem — ela só existe no detalhe", () => {
    const totais = (vetores.lerLista.find((c) => c.nome === "série")?.saida ?? []).map(
      (s) => s.total
    );
    expect(totais.every((t) => t === 0)).toBe(true);
  });
});

describe("a busca da Open Library", () => {
  it.each(vetores.lerBuscaOpenLibrary.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(lerBuscaOpenLibrary(caso.entrada, caso.limite)).toEqual(caso.saida);
  });

  it("documento sem id de obra é descartado — não há o que catalogar depois", () => {
    expect(lerBuscaOpenLibrary({ docs: [{ title: "Sem chave" }] }, 5)).toEqual([]);
  });

  it("o total de um livro é a mediana de páginas, e 0 quando não veio", () => {
    const tres = vetores.lerBuscaOpenLibrary.find((c) => c.nome === "três documentos");
    expect(tres?.saida.map((s) => s.total)).toEqual([1216, 0]);
  });
});

// ---------- assunto de catalogação não é gênero ----------
// `subject` traz dezenas de coisas por livro ("Accessible book",
// "Protected DAISY"). Despejar isso na estante é o defeito que fez o
// `tags { … }` do AniList ficar de fora do importador.
describe("os gêneros", () => {
  it("a tabela veio inteira — nenhuma forma do MAPA ficou sem resposta", () => {
    expect(generos.nao_reconhecidas).toEqual([]);
  });

  it("são as 83 formas da web, e não as que eu lembrasse", () => {
    expect(Object.keys(generos.canonico).length).toBeGreaterThanOrEqual(80);
  });

  it.each(generos.chaves.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "chaveDeGenero(%s)",
    (_r, caso) => {
      expect(chaveDeGenero(caso.entrada)).toBe(caso.saida);
    }
  );

  // O que o editor oferece como tag (Passo 9h, ADR 0034).
  it.each(generos.oferecer.map((c, i) => [i, c] as const))("aOferecer %i", (_i, caso) => {
    expect(aOferecer(caso.generos, caso.tags)).toEqual(caso.oferecidos);
  });

  it.each(generos.recusadas.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "%s não é gênero",
    (_r, caso) => {
      expect(nomeDeGenero(caso.entrada)).toBe(caso.saida);
    }
  );

  it("toda forma da tabela se resolve no nome canônico", () => {
    const erradas = Object.entries(generos.canonico).filter(
      ([forma, nome]) => nomeDeGenero(forma) !== nome
    );
    expect(erradas).toEqual([]);
  });

  it("o canônico se resolve em si mesmo", () => {
    const nomes = [...new Set(Object.values(generos.canonico))];
    expect(nomes.filter((n) => nomeDeGenero(n) !== n)).toEqual([]);
  });

  it("a lista de assuntos vira gênero conhecido, sem repetir", () => {
    expect(generosConhecidos(["Fantasy", "fantasia", "Protected DAISY", "Adventure"])).toEqual([
      "Fantasia",
      "Aventura",
    ]);
  });

  it("lista nula ou com coisa que não é texto não estoura", () => {
    expect(generosConhecidos(null)).toEqual([]);
    expect(generosConhecidos([null, 42, {}, "Fantasy"])).toEqual(["Fantasia"]);
  });
});

// ---------- o spoiler some inteiro ----------
// Revelar o final de uma obra que a pessoa está prestes a adicionar é o
// pior erro possível nesta tela.
describe("a limpeza da sinopse", () => {
  it.each(vetores.limpar.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "limpar(%s)",
    (_r, caso) => {
      expect(limpar(caso.entrada)).toBe(caso.saida);
    }
  );

  it("o texto escondido do AniList não sobra em pedaço nenhum", () => {
    expect(limpar("Antes ~!o vilão morre no fim!~ depois")).not.toContain("vilão");
  });

  // ---------- o que a ordem das etapas NÃO faz ----------
  // O comentário do `lib/sinopse.js` da web diz que tirar as tags antes de
  // decodificar impede que `&lt;script&gt;` "saia inteiro do outro lado".
  // Não impede: não há tag nenhuma para o passo 4 remover, e o passo 5
  // decodifica a entidade. Medido, a saída é `<script>alerta</script>`.
  //
  // Isso não é brecha aqui nem lá: no React é nó de texto e no React
  // Native o `<Text>` não interpreta marcação. É feio, não é perigoso — e
  // o porte segue o vetor em vez de divergir da web por conta própria.
  it("a entidade decodificada volta como texto, e o comentário da web erra sobre isso", () => {
    expect(limpar("&lt;script&gt;alerta&lt;/script&gt;")).toBe("<script>alerta</script>");
  });

  it("e uma tag de verdade some mesmo", () => {
    expect(limpar("<b>negrito</b> e <i>itálico</i>")).toBe("negrito e itálico");
  });

  it("nulo e não-texto não estouram", () => {
    expect(limpar(null)).toBe("");
    expect(limpar(undefined)).toBe("");
  });
});

describe("o limite de requisição", () => {
  it.each(vetores.segundosDeRetry.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "segundosDeRetry(%s)",
    (_r, caso) => {
      expect(segundosDeRetry(caso.entrada, vetores.porteiro.agora)).toBe(caso.saida);
    }
  );

  it("null é 'não sei', e é diferente de 0, que é 'pode ir agora'", () => {
    expect(segundosDeRetry(null)).toBe(null);
    expect(segundosDeRetry("0")).toBe(0);
  });

  it("o porteiro segue os mesmos passos da web", () => {
    const { agora, passos } = vetores.porteiro;
    const porteiro = criarPorteiro({ padrao: 60, teto: 300 });
    const feito = [
      { o: "espera inicial", valor: porteiro.espera(agora) },
      { o: "barrado inicial", valor: porteiro.barrado(agora) },
      { o: "barrar sem cabeçalho", valor: porteiro.barrar(null, agora) },
      { o: "espera depois", valor: porteiro.espera(agora) },
      { o: "barrado depois", valor: porteiro.barrado(agora) },
      { o: "barrar com 30", valor: porteiro.barrar("30", agora + 60_000) },
      { o: "barrar acima do teto", valor: porteiro.barrar("86400", agora + 200_000) },
    ];
    expect(feito).toEqual(passos);
  });

  // Sem o teto, um cabeçalho errado de 86400 tiraria a busca do ar por um
  // dia inteiro, e a pessoa não teria como destravar.
  it("o teto limita o que se aceita obedecer", () => {
    const porteiro = criarPorteiro({ teto: 300 });
    expect(porteiro.barrar("86400", 0)).toBe(300);
    expect(porteiro.espera(0)).toBe(300);
  });

  it("uma pausa curta não encurta uma pausa longa que já vale", () => {
    const porteiro = criarPorteiro();
    porteiro.barrar("300", 0);
    porteiro.barrar("10", 0);
    expect(porteiro.espera(0)).toBe(300);
  });
});
