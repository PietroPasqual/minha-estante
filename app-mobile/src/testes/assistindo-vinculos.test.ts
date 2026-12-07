import type { Local } from "@/dados/local";
import type { Assistindo } from "@/nucleo/assistindo";
import { casarComEstante, gravacaoDe, type ObraParaCasar } from "@/nucleo/casarComEstante";
import {
  chaveDoVinculo,
  guardarVinculos,
  lerVinculos,
  ligar,
  MAXIMO_DE_EPISODIOS,
  SEM_VINCULOS,
  type Vinculos,
} from "@/nucleo/vinculos";
import { gravarNaConta, lerDaConta } from "@/recursos/assistindo/vinculos";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a marca do anime do Crunchyroll (ADR 0077) ----------
// O que o Crunchyroll publicou de verdade, no Galaxy S25 Ultra: o título do
// episódio e o id, sem o anime — e, às vezes, só "Episódio 11".
function crunchy(extra: Partial<Assistindo> = {}): Assistindo {
  return {
    streaming: "crunchyroll",
    estado: "tocando",
    tipo: null,
    filme: null,
    serie: null,
    temporada: null,
    episodio: 11,
    tituloDoEpisodio: null,
    posicaoMs: 0,
    duracaoMs: 1_420_000,
    fracao: 0,
    idNoStreaming: "GE00385447PTBR",
    ...extra,
  };
}

function anime(id: string, extra: Partial<ObraParaCasar> = {}): ObraParaCasar {
  return {
    id,
    name: `Anime ${id}`,
    tipo: "anime",
    status: "lendo",
    chapter: 10,
    lastChapter: 12,
    temporada: null,
    volumes: [],
    ...extra,
  };
}

describe("o que fica gravado, lido sem confiar", () => {
  it("o que se grava é o que se lê", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    expect(lerVinculos(guardarVinculos(v))).toEqual(v);
    expect(v).toEqual({
      porEpisodio: { "crunchyroll#GE00385447PTBR": "a1" },
      ultimo: { crunchyroll: { obraId: "a1", episodio: 11 } },
    });
  });

  it.each([
    ["nada", null],
    ["lixo", "não é json"],
    ["json de outro tipo", "[1,2]"],
    ["versão que não é esta", JSON.stringify({ versao: 99, porEpisodio: { x: "a" } })],
  ])("%s vira sem marcas, sem quebrar", (_, texto) => {
    expect(lerVinculos(texto)).toEqual(SEM_VINCULOS);
  });

  it("descarta campo torto um a um e mantém o resto", () => {
    const texto = JSON.stringify({
      versao: 1,
      porEpisodio: { "crunchyroll#A": "a1", "crunchyroll#B": 7, "crunchyroll#C": "" },
      ultimo: {
        crunchyroll: { obraId: "a1", episodio: "11" },
        netflix: { obraId: 3 },
        outro: { obraId: "a9", episodio: 1 },
      },
    });
    expect(lerVinculos(texto)).toEqual({
      porEpisodio: { "crunchyroll#A": "a1" },
      ultimo: { crunchyroll: { obraId: "a1", episodio: null } },
    });
  });

  it("guarda no máximo os últimos episódios, descartando os mais antigos", () => {
    let v: Vinculos = SEM_VINCULOS;
    for (let i = 0; i < MAXIMO_DE_EPISODIOS + 5; i++) {
      v = ligar(v, crunchy({ idNoStreaming: `E${i}`, episodio: i }), "a1");
    }
    const chaves = Object.keys(v.porEpisodio);
    expect(chaves).toHaveLength(MAXIMO_DE_EPISODIOS);
    expect(chaves[0]).toBe("crunchyroll#E5");
    expect(chaves.at(-1)).toBe(`crunchyroll#E${MAXIMO_DE_EPISODIOS + 4}`);
  });

  it("religar o mesmo episódio a outro anime troca a marca, sem duplicar", () => {
    const v = ligar(ligar(SEM_VINCULOS, crunchy(), "a1"), crunchy(), "a2");
    expect(v.porEpisodio).toEqual({ "crunchyroll#GE00385447PTBR": "a2" });
    expect(v.ultimo.crunchyroll?.obraId).toBe("a2");
  });

  it("ligar não mexe no que já estava guardado (cópia)", () => {
    const antes = ligar(SEM_VINCULOS, crunchy(), "a1");
    const copia = JSON.parse(JSON.stringify(antes));
    ligar(antes, crunchy({ idNoStreaming: "OUTRO" }), "a2");
    expect(antes).toEqual(copia);
  });
});

describe("casar com a marca", () => {
  const obras = [anime("a1"), anime("a2", { chapter: 3 })];

  it("sem marca, o Crunchyroll sem o nome do anime segue sem achar", () => {
    expect(casarComEstante(crunchy(), obras, SEM_VINCULOS)).toEqual({
      situacao: "sem-nome",
      motivo: "o app não publica o nome da obra",
    });
    expect(casarComEstante(crunchy(), obras)).toMatchObject({ situacao: "sem-nome" });
  });

  it("o mesmo episódio, ligado antes, casa pela marca e diz o que muda", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    expect(casarComEstante(crunchy(), obras, v)).toMatchObject({
      situacao: "casou",
      certeza: "marca",
      obra: { id: "a1" },
      avanco: { tipo: "episodio", de: 10, para: 11 },
    });
  });

  it("o episódio seguinte ao ligado é palpite — e o anterior ou o mesmo número, não", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    const seguinte = crunchy({ idNoStreaming: "GE2", episodio: 12 });
    expect(casarComEstante(seguinte, obras, v)).toMatchObject({
      situacao: "casou",
      certeza: "palpite",
      obra: { id: "a1" },
      avanco: { tipo: "episodio", de: 10, para: 12 },
    });
    expect(
      casarComEstante(crunchy({ idNoStreaming: "GE3", episodio: 13 }), obras, v).situacao
    ).toBe("sem-nome");
    expect(casarComEstante(crunchy({ idNoStreaming: "GE4", episodio: 3 }), obras, v).situacao).toBe(
      "sem-nome"
    );
    // sem o número do episódio não há seguinte para adivinhar
    expect(
      casarComEstante(crunchy({ idNoStreaming: "GE5", episodio: null }), obras, v).situacao
    ).toBe("sem-nome");
  });

  it("palpite não vale para quem ligou sem saber o número do episódio", () => {
    const v = ligar(SEM_VINCULOS, crunchy({ episodio: null }), "a1");
    expect(casarComEstante(crunchy({ idNoStreaming: "GE2", episodio: 1 }), obras, v).situacao).toBe(
      "sem-nome"
    );
  });

  it("a marca vale só para o streaming dela", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    expect(casarComEstante(crunchy({ streaming: "netflix" }), obras, v).situacao).toBe("sem-nome");
  });

  it("obra que saiu da estante, ou que não é anime, é ignorada", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "apagada");
    expect(casarComEstante(crunchy(), obras, v).situacao).toBe("sem-nome");
    const dorama = ligar(SEM_VINCULOS, crunchy(), "d1");
    expect(casarComEstante(crunchy(), [anime("d1", { tipo: "dorama" })], dorama).situacao).toBe(
      "sem-nome"
    );
  });

  it("filme nunca vai pela marca, e o nome que o app publica manda sobre ela", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    expect(
      casarComEstante(crunchy({ tipo: "filme", filme: "Outro Filme", episodio: null }), obras, v)
    ).toMatchObject({ situacao: "fora-da-estante" });
    expect(
      casarComEstante(crunchy({ serie: "Anime a2" }), [anime("a2", { name: "Anime a2" })], v)
    ).toMatchObject({ certeza: "nome", obra: { id: "a2" } });
  });

  it("o título do episódio que não casou com nada também cai na marca", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    expect(
      casarComEstante(crunchy({ tituloDoEpisodio: "Gerente Oji e as coisas fofinhas" }), obras, v)
    ).toMatchObject({ situacao: "casou", certeza: "marca" });
  });

  it("o que a marca achou oferece o mesmo Marcar do resto", () => {
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    expect(gravacaoDe(casarComEstante(crunchy(), obras, v))).toEqual({
      tipo: "avancar",
      obraId: "a1",
      quanto: 1,
      para: 11,
      rotulo: "Marcar o ep. 11",
    });
  });
});

describe("guardada no aparelho", () => {
  function armazem(): Local & { dados: Map<string, string> } {
    const dados = new Map<string, string>();
    return {
      dados,
      ler: async (k) => dados.get(k) ?? null,
      gravar: async (k, v) => void dados.set(k, v),
      apagar: async (k) => void dados.delete(k),
    };
  }

  it("grava e lê de volta, uma gaveta por conta", async () => {
    const a = armazem();
    const v = ligar(SEM_VINCULOS, crunchy(), "a1");
    await gravarNaConta("ana", v, a);
    expect(a.dados.has(chaveDoVinculo("ana"))).toBe(true);
    expect(await lerDaConta("ana", a)).toEqual(v);
    expect(await lerDaConta("bruno", a)).toEqual(SEM_VINCULOS);
  });

  it("ler que falha é sem marcas; gravar que falha SOBE", async () => {
    const quebrado: Local = {
      ler: () => Promise.reject(new Error("banco")),
      gravar: () => Promise.reject(new Error("disco")),
      apagar: jest.fn(),
    };
    expect(await lerDaConta("ana", quebrado)).toEqual(SEM_VINCULOS);
    await expect(gravarNaConta("ana", SEM_VINCULOS, quebrado)).rejects.toThrow("disco");
  });

  it("lerDaConta não devolve o objeto compartilhado (ninguém muda o padrão)", async () => {
    const quebrado: Local = {
      ler: () => Promise.reject(new Error("banco")),
      gravar: jest.fn(),
      apagar: jest.fn(),
    };
    const a = await lerDaConta("ana", quebrado);
    a.porEpisodio.x = "y";
    expect(SEM_VINCULOS.porEpisodio).toEqual({});
  });
});

// ---------- o Marcar grava de verdade ----------
// A tela chama `gravacaoDe` e o repositório. Aqui o repositório é o de
// verdade, no SQLite: o que a tela diz que ficou na estante tem de estar no
// banco e na fila que sobe ao servidor — e o desfazer tem de devolver.
describe("o Marcar do anime ligado, no banco de verdade", () => {
  const ANA = "ana";
  const AGORA = Date.parse("2026-12-07T05:00:00.000Z");
  const ID = uuidDeTeste(900);
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;

  async function semear(campos: Record<string, unknown> = {}) {
    await repo.receberDoServidor(ANA, [
      {
        id: ID,
        name: "Gerente Oji",
        chapter: 10,
        lastChapter: 12,
        status: "lendo",
        tipo: "anime",
        coverUrl: null,
        favorite: false,
        rating: null,
        tags: [],
        serie: null,
        primeiroCapitulo: null,
        releituras: [],
        finalizacoes: [],
        criadaEm: "2026-11-01T10:00:00.000Z",
        resenha: null,
        resenhaSpoiler: false,
        nota: null,
        notaPublica: false,
        volumes: [],
        temporada: null,
        midiaId: null,
        pubStatus: null,
        link: null,
        atualizadaEm: 1_000,
        ...campos,
      },
    ]);
  }

  beforeEach(async () => {
    banco = bancoDeTeste();
    let n = 0;
    fila = criarFila(banco, () => AGORA);
    repo = criarRepositorio(
      banco,
      fila,
      () => AGORA,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });
  afterEach(() => banco.fechar());

  it("marcar o ep. 11 grava o capítulo, entra na fila e na meta da semana", async () => {
    await semear();
    const v = ligar(SEM_VINCULOS, crunchy(), ID);
    const g = gravacaoDe(casarComEstante(crunchy(), await repo.todas(ANA), v));
    expect(g).toMatchObject({ tipo: "avancar", quanto: 1, para: 11 });

    const r = await repo.avancar(ANA, ID, g?.tipo === "avancar" ? g.quanto : 0);
    expect(r).toEqual({ capitulo: 11, mudou: true });
    expect(await repo.porId(ANA, ID)).toMatchObject({ chapter: 11, status: "lendo" });
    const ops = await fila.pendentesDe(ANA);
    expect(ops.find((o) => o.tipo === "update")?.campos).toMatchObject({ chapter: 11 });
    expect(ops.find((o) => o.tipo === "leitura")?.campos).toMatchObject({ delta: 1 });
  });

  it("o palpite do ep. 12 chega ao fim do anime, finaliza, e o desfazer devolve tudo", async () => {
    await semear({ chapter: 11 });
    const v = ligar(SEM_VINCULOS, crunchy(), ID);
    const toca = crunchy({ idNoStreaming: "GE2", episodio: 12 });
    const c = casarComEstante(toca, await repo.todas(ANA), v);
    expect(c).toMatchObject({ certeza: "palpite", avanco: { de: 11, para: 12 } });

    const antes = await repo.porId(ANA, ID);
    const r = await repo.avancar(ANA, ID, 1);
    expect(r.fim).toBeDefined();
    expect(await repo.porId(ANA, ID)).toMatchObject({
      chapter: 12,
      status: "finalizado",
      finalizacoes: [new Date(AGORA).toISOString()],
    });

    await repo.desfazer(ANA, ID, {
      status: antes!.status,
      chapter: antes!.chapter,
      finalizacoes: antes!.finalizacoes,
    });
    expect(await repo.porId(ANA, ID)).toMatchObject({
      chapter: 11,
      status: "lendo",
      finalizacoes: [],
    });
  });

  it("o mesmo episódio marcado duas vezes não anda de novo", async () => {
    await semear();
    await repo.avancar(ANA, ID, 1);
    const c = casarComEstante(crunchy(), await repo.todas(ANA), ligar(SEM_VINCULOS, crunchy(), ID));
    expect(c).toMatchObject({ avanco: { tipo: "ja-esta", em: 11 } });
    expect(gravacaoDe(c)).toBeNull();
  });
});
