import {
  CAMPOS_DA_OBRA,
  NadaParaExportar,
  TAMANHO_MAX,
  VERSAO,
  listaDoArquivo,
  limparObra,
  montarBackup,
  nomeDoBackup,
  obraParaBackup,
  paraImportada,
  previaDoBackup,
  problemaNaObra,
  problemaNoArquivo,
  problemaNoTamanho,
  relatorio,
  repartir,
  resumo,
  textoDoBackup,
  type LinhaDoBackup,
} from "@/nucleo/backup";
import vetores from "@/nucleo/vetores/backup.json";
import { juntarNotas, peneirarObras } from "@/recursos/estante/baixar";

// ---------- o arquivo de backup, contra a web (ADR 0007 e 0042) ----------
const AGORA = Date.parse("2026-10-02T15:00:00.000Z");

// O caminho do app: a obra desce do servidor (peneirar + juntar as notas)
// e sai para o arquivo. Tem de sair o mesmo `limparObra` da web.
function peloApp(linha: Record<string, unknown>) {
  const [obra] = juntarNotas(peneirarObras([linha], AGORA), [
    { obra_id: linha.id, texto: linha.notes, publica: linha.notes_publica },
  ]);
  if (!obra) throw new Error("a obra do vetor não desceu");
  return obraParaBackup(obra);
}

describe("as regras", () => {
  it("os mesmos campos, na mesma ordem, a mesma versão e o mesmo limite", () => {
    expect([...CAMPOS_DA_OBRA]).toEqual(vetores.CAMPOS_DA_OBRA);
    expect(VERSAO).toBe(vetores.VERSAO);
    expect(TAMANHO_MAX).toBe(vetores.TAMANHO_MAX);
  });

  it.each(vetores.obras.map((c) => [c.obra.name, c] as const))(
    "%s sai do aparelho como sai da web",
    (_n, caso) => {
      const saida = peloApp(caso.obra);
      expect(saida).toEqual(caso.limpa);
      // e na mesma ordem de campos
      expect(Object.keys(saida)).toEqual(Object.keys(caso.limpa));
    }
  );

  it("a marca de publicar não viaja: reimportada, a anotação nasce privada", () => {
    const publicada = vetores.obras.find((c) => c.obra.notes_publica)?.obra;
    expect(publicada).toBeTruthy();
    const saida = peloApp(publicada as Record<string, unknown>);
    expect(saida).not.toHaveProperty("notes_publica");
    expect(saida.notes).toBe("lida no ônibus");
  });
});

describe("o arquivo", () => {
  const obras = vetores.obras.map((c) => {
    const [o] = juntarNotas(peneirarObras([c.obra], AGORA), []);
    return o as NonNullable<typeof o>;
  });

  it("o envelope da web, com o total e a hora", () => {
    const b = montarBackup(obras, new Date(AGORA));
    expect(Object.keys(b)).toEqual(["app", "versao", "exportado_em", "total", "obras"]);
    expect(b).toMatchObject({
      app: "Estanty",
      versao: 1,
      exportado_em: "2026-10-02T15:00:00.000Z",
      total: 5,
    });
    expect(b.obras).toHaveLength(5);
  });

  it("indentado como o da web, e volta igual", () => {
    const b = montarBackup(obras, new Date(AGORA));
    const texto = textoDoBackup(b);
    expect(texto.split("\n")[1]).toBe('  "app": "Estanty",');
    expect(JSON.parse(texto)).toEqual(b);
  });

  it("estante vazia não vira arquivo", () => {
    expect(() => montarBackup([], new Date(AGORA))).toThrow(NadaParaExportar);
    expect(() => montarBackup([], new Date(AGORA))).toThrow("Nada para exportar ainda.");
  });

  it("o nome do arquivo é o da web, com a data em UTC", () => {
    expect(nomeDoBackup(new Date("2026-10-02T23:30:00-03:00"))).toBe("estanty-2026-10-03.json");
    expect(nomeDoBackup(new Date(AGORA))).toBe("estanty-2026-10-02.json");
  });
});

// ---------- a importação, contra a web (Passo 12g, ADR 0043) ----------
const imp = vetores.importacao;

// O JSON não leva `undefined` nem NaN: o gerador os marca.
function desfazer(v: unknown): unknown {
  if (v && typeof v === "object" && "indefinido" in v) return undefined;
  if (v && typeof v === "object" && "especial" in v)
    return Number((v as { especial: string }).especial);
  return v;
}

describe("a importação, contra a web", () => {
  it.each(imp.tamanhos.map((c) => [JSON.stringify(c.tamanho), c] as const))(
    "o tamanho %s",
    (_n, c) => {
      expect(problemaNoTamanho(desfazer(c.tamanho))).toBe(c.problema);
    }
  );

  it(`os ${imp.arquivos.length} arquivos: o que há de errado com cada um`, () => {
    expect(imp.arquivos.length).toBeGreaterThanOrEqual(30);
    for (const c of imp.arquivos) {
      expect([c.dados, c.tamanho, problemaNoArquivo(c.dados, c.tamanho)]).toEqual([
        c.dados,
        c.tamanho,
        c.problema,
      ]);
    }
  });

  it(`as ${imp.problemas.length} obras: o que há de errado com cada uma`, () => {
    for (const c of imp.problemas) {
      expect([c.obra, problemaNaObra(c.obra)]).toEqual([c.obra, c.problema]);
    }
  });

  it("a partilha em novas, repetidas e com problema", () => {
    const r = repartir(imp.particao.lista, imp.particao.atuais as { name?: unknown }[]);
    expect(r).toEqual(imp.particao.resultado);
    // e o que passa leva só os campos conhecidos, na ordem da lista
    r.validas.forEach((v, i) =>
      expect(Object.keys(v.obra)).toEqual(
        Object.keys(imp.particao.resultado.validas[i]?.obra ?? {})
      )
    );
    expect(r.validas.some((v) => "extra" in v.obra)).toBe(false);
  });

  it("sem estante e sem lista", () => {
    expect(repartir([{ name: "A" }], null)).toEqual(imp.particaoSemAtuais);
    expect(repartir(null, [])).toEqual(imp.particaoVazia);
  });

  it.each(imp.resumos.map((c) => [JSON.stringify(c.contas), c] as const))(
    "a frase de %s",
    (_n, c) => {
      expect(resumo(c.contas)).toBe(c.frase);
    }
  );

  it("o relatório", () => {
    for (const c of imp.relatorios) {
      expect(relatorio(c.entrada, new Date(imp.quando))).toBe(c.texto);
    }
  });

  it("a forma antiga (um array solto) e a de agora", () => {
    expect(listaDoArquivo([{ name: "A" }])).toEqual([{ name: "A" }]);
    expect(listaDoArquivo({ versao: 1, obras: [{ name: "B" }] })).toEqual([{ name: "B" }]);
  });
});

// ---------- a linha do arquivo vira a obra do aparelho (só do app) ----------
const BASE = { name: "Obra" } as Partial<LinhaDoBackup>;
const conv = (campos: Record<string, unknown>) =>
  paraImportada({ ...BASE, ...campos } as Partial<LinhaDoBackup>);
const motivo = (campos: Record<string, unknown>) => {
  const c = conv(campos);
  return "motivo" in c ? c.motivo : null;
};

describe("o backup exportado volta igual", () => {
  // O caminho inteiro: a obra desce do servidor, sai para o arquivo, o
  // arquivo vira texto e volta, e a prévia o lê.
  const voltas = vetores.obras.map((c) => {
    const linha = JSON.parse(JSON.stringify(peloApp(c.obra))) as LinhaDoBackup;
    return { nome: c.obra.name, previa: previaDoBackup({ versao: 1, obras: [linha] }, []) };
  });

  it("as cinco obras do vetor entram, nenhuma recusada", () => {
    for (const v of voltas) {
      expect([v.nome, v.previa.prontas.length, v.previa.invalidas, v.previa.recusadas]).toEqual([
        v.nome,
        1,
        [],
        [],
      ]);
    }
  });

  it("a obra completa leva tudo, menos a marca de publicar", () => {
    const berserk = voltas.find((v) => v.nome === "Berserk")?.previa.prontas[0]?.obra;
    expect(berserk).toEqual({
      name: "Berserk",
      tipo: "manga",
      chapter: 364,
      status: "finalizado",
      lastChapter: 374,
      tags: ["seinen", "fantasia"],
      rating: 10,
      coverUrl: "https://exemplo.invalid/capa.jpg",
      pubStatus: "lancamento",
      nota: "lida no ônibus",
      link: "https://exemplo.invalid/berserk",
      favorite: true,
      primeiroCapitulo: 1,
      serie: "Clássicos",
      temporada: null,
      volumes: [
        { v: 1, de: 1, ate: 9 },
        { v: 2, de: 10, ate: 20 },
      ],
      releituras: ["2025-01-02"],
      finalizacoes: ["2024-12-30", "2025-06-01"],
      resenha: "Uma obra-prima.",
      resenhaSpoiler: true,
    });
  });

  it("a arquivada volta arquivada, e a série com a temporada", () => {
    const bb = voltas.find((v) => v.nome === "Breaking Bad")?.previa.prontas[0]?.obra;
    expect(bb).toMatchObject({
      tipo: "serie",
      temporada: 3,
      status: "em_pausa",
      tags: ["_arquivada"],
      nota: "anotação privada",
    });
  });

  it("a nota quebrada e o dropado", () => {
    const duna = voltas.find((v) => v.nome === "Duna")?.previa.prontas[0]?.obra;
    expect(duna).toMatchObject({ tipo: "livro", rating: 7.5, status: "comecar" });
    const akira = voltas.find((v) => v.nome === "Akira")?.previa.prontas[0]?.obra;
    expect(akira).toMatchObject({ tipo: "filme", status: "dropado", chapter: 124 });
  });
});

describe("paraImportada: o que falta vira o padrão", () => {
  it("só o nome", () => {
    expect(paraImportada({ name: "  Só nome  " })).toEqual({
      obra: {
        name: "Só nome",
        tipo: "manga",
        chapter: 0,
        status: "lendo",
        lastChapter: null,
        tags: [],
        favorite: false,
        primeiroCapitulo: null,
        temporada: null,
        volumes: [],
        releituras: [],
        finalizacoes: [],
        resenhaSpoiler: false,
      },
    });
  });

  it("números em texto viram números; vazio e nulo viram nada", () => {
    const c = conv({ chapter: "12", last_chapter: "", rating: null, first_chapter: null });
    expect(c).toMatchObject({ obra: { chapter: 12, lastChapter: null, primeiroCapitulo: null } });
    expect("obra" in c && "rating" in c.obra).toBe(false);
    expect(conv({ chapter: null })).toMatchObject({ obra: { chapter: 0 } });
    expect(conv({ chapter: "" })).toMatchObject({ obra: { chapter: 0 } });
    expect(conv({ rating: "8" })).toMatchObject({ obra: { rating: 8 } });
    expect(conv({ rating: 0 })).toMatchObject({ obra: { rating: 0 } });
    expect(conv({ temporada: "2" })).toMatchObject({ obra: { temporada: 2 } });
  });

  // Diferença deliberada (ADR 0043): na web, `null` num campo obrigatório do
  // banco vai ao insert e falha; aqui vale o padrão do banco. Um arquivo
  // exportado nunca traz esses nulos — só um editado à mão.
  it("nulo em tipo e status vale o padrão do banco", () => {
    expect(conv({ tipo: null, status: null })).toMatchObject({
      obra: { tipo: "manga", status: "lendo" },
    });
  });

  it("etiqueta que não é texto sai; o resto fica", () => {
    expect(conv({ tags: ["a", 1, null, "b"] })).toMatchObject({ obra: { tags: ["a", "b"] } });
  });

  it("anotação, link, pasta e resenha em branco não entram", () => {
    const c = conv({ notes: "   ", link: " ", serie: "", resenha: "  " });
    expect(c).toHaveProperty("obra");
    const o = "obra" in c ? c.obra : {};
    for (const k of ["nota", "link", "serie", "resenha"]) expect(o).not.toHaveProperty(k);
    expect(conv({ notes: " lida ", serie: " Pasta " })).toMatchObject({
      obra: { nota: "lida", serie: "Pasta" },
    });
  });

  it("favorita e spoiler só com true de verdade", () => {
    expect(conv({ favorite: "true", resenha_spoiler: 1 })).toMatchObject({
      obra: { favorite: false, resenhaSpoiler: false },
    });
    expect(conv({ favorite: true, resenha_spoiler: true })).toMatchObject({
      obra: { favorite: true, resenhaSpoiler: true },
    });
  });

  it("situação da publicação e capa que não são reconhecidas ficam de fora", () => {
    const c = conv({ pub_status: "zzz", cover_url: 5 });
    expect("obra" in c && "pubStatus" in c.obra).toBe(false);
    expect("obra" in c && "coverUrl" in c.obra).toBe(false);
    expect(conv({ cover_url: "" })).not.toHaveProperty("obra.coverUrl");
    expect(conv({ pub_status: "finalizada" })).toMatchObject({ obra: { pubStatus: "finalizada" } });
  });

  it("todos os tipos do app entram", () => {
    for (const tipo of ["manga", "serie", "dorama", "anime", "filme", "livro"]) {
      expect(motivo({ tipo })).toBeNull();
    }
  });
});

describe("paraImportada: o que o banco recusaria aparece ANTES, com o motivo", () => {
  it.each<[string, Record<string, unknown>, string]>([
    ["tipo desconhecido", { tipo: "revista" }, "tipo desconhecido (revista)"],
    ["tipo que não é texto", { tipo: 5 }, "tipo desconhecido (5)"],
    ["capítulo final", { last_chapter: "abc" }, "capítulo final não é número"],
    ["capítulo inicial", { first_chapter: "x" }, "capítulo inicial não é número"],
    ["nota", { rating: "dez" }, "nota não é número"],
    ["temporada", { temporada: "x" }, "temporada não é número"],
    ["releituras em texto", { releituras: "2025" }, "releituras em formato errado"],
    ["releituras com número", { releituras: [1] }, "releituras em formato errado"],
    ["finalizações em objeto", { finalizacoes: {} }, "finalizações em formato errado"],
    [
      "mais de 100 releituras",
      { releituras: Array.from({ length: 101 }, () => "2025-01-01") },
      "releituras: mais de 100",
    ],
    [
      "mais de 100 finalizações",
      { finalizacoes: Array.from({ length: 101 }, () => "2025-01-01") },
      "finalizações: mais de 100",
    ],
    ["volumes em texto", { volumes: "x" }, "volumes em formato errado"],
    ["capítulo acima do teto", { chapter: 1_000_000 }, "O máximo é 999999."],
    ["capítulo negativo", { chapter: -1 }, "Não existe capítulo negativo."],
    ["capítulo final negativo", { last_chapter: -1 }, "Não existe capítulo negativo."],
    ["capítulo inicial acima do teto", { first_chapter: 1_000_000 }, "O máximo é 999999."],
    ["nota acima de 10", { rating: 11 }, "A nota vai de 0 a 10."],
    ["31 etiquetas", { tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }, "No máximo 30 tags."],
    ["etiqueta longa", { tags: ["x".repeat(61)] }, "Cada tag cabe em 60 caracteres."],
    ["temporada zero", { temporada: 0 }, "A temporada é um número de 1 a 99."],
    ["temporada quebrada", { temporada: 1.5 }, "A temporada é um número de 1 a 99."],
    ["link longo", { link: "x".repeat(2001) }, "O link cabe em 2000 caracteres."],
    ["pasta longa", { serie: "x".repeat(201) }, "O nome da pasta cabe em 200 caracteres."],
    ["resenha longa", { resenha: "x".repeat(2001) }, "a resenha passa de 2000 caracteres"],
  ])("%s", (_n, campos, esperado) => {
    expect(motivo(campos)).toBe(esperado);
  });

  it("no limite, entra", () => {
    expect(motivo({ chapter: 999_999, rating: 10, temporada: 99 })).toBeNull();
    expect(motivo({ tags: Array.from({ length: 30 }, (_, i) => `t${i}`) })).toBeNull();
    expect(motivo({ releituras: Array.from({ length: 100 }, () => "2025-01-01") })).toBeNull();
    expect(motivo({ link: "x".repeat(2000), serie: "x".repeat(200) })).toBeNull();
    expect(motivo({ resenha: "x".repeat(2000) })).toBeNull();
  });

  it("mais de 500 faixas de volume", () => {
    const faixas = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ v: i + 1, de: i + 1, ate: i + 1 }));
    expect(motivo({ volumes: faixas(500) })).toBeNull();
    expect(motivo({ volumes: faixas(501) })).toBe("O mapa cabe em 500 faixas.");
  });
});

describe("a prévia", () => {
  it("separa o que entra, o que já estava aqui, o que veio errado e o que o banco recusaria", () => {
    const p = previaDoBackup(
      {
        versao: 1,
        obras: [
          { name: "Nova", chapter: 3, notes: "minha nota" },
          { name: "" },
          { name: "já tenho" },
          { name: "Nota onze", rating: 11 },
          { name: "Outra", tipo: "livro", extra: "campo estranho" },
          { name: "NOVA" },
        ],
      },
      [{ name: "Já Tenho" }]
    );
    expect(p.prontas.map((x) => [x.linha, x.obra.name])).toEqual([
      [1, "Nova"],
      [5, "Outra"],
    ]);
    expect(p.prontas[0]?.obra.nota).toBe("minha nota");
    expect(p.duplicadas).toBe(2);
    expect(p.invalidas).toEqual([{ linha: 2, nome: "(sem nome)", motivo: "sem nome" }]);
    expect(p.recusadas).toEqual([{ linha: 4, nome: "Nota onze", motivo: "A nota vai de 0 a 10." }]);
  });

  it("a forma antiga, um array solto, também entra", () => {
    expect(previaDoBackup([{ name: "A" }], []).prontas).toHaveLength(1);
  });

  it("o nome da recusada aparece aparado e cortado em 80", () => {
    const p = previaDoBackup({ obras: [{ name: `  ${"n".repeat(120)}  `, rating: 99 }] }, []);
    expect(p.recusadas[0]?.nome).toBe("n".repeat(80));
  });

  it("um campo estranho não chega à obra", () => {
    expect(limparObra({ name: "A", midia_id: "x", user_id: "y" })).toEqual({ name: "A" });
  });
});
