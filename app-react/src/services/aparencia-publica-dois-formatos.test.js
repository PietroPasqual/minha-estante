import { describe, it, expect, vi } from "vitest";

// ---------- por que este arquivo existe ----------
// A `aparencia_publica` nasceu `returns table (titulo, cor_destaque,
// destaques)` e vira `returns jsonb` na migração da Fase 2. O motivo da
// troca está no .sql; o motivo de o APP aceitar os dois formatos é a
// ordem em que as duas coisas chegam ao ar.
//
// `create or replace` NÃO muda o tipo de retorno de uma função no
// Postgres: é preciso `drop` e `create`. Entre os dois há uma janela de
// segundos em que a estante pública de todo mundo quebra. E o deploy do
// app e a execução do SQL no painel são gestos separados, feitos por
// gente, em ordem que ninguém garante.
//
// Com este código no ar ANTES da migração as duas ordens funcionam. Este
// teste é o que impede alguém de "limpar" o ramo do array antes de a
// migração estar rodada em todo lugar.
const criarSb = (resposta) => ({ rpc: () => Promise.resolve(resposta) });

const carregar = async (resposta) => {
  vi.resetModules();
  vi.doMock("../lib/supabase", () => ({ sb: criarSb(resposta) }));
  return import("./publicaService");
};

const SHARE = "11111111-1111-1111-1111-111111111111";

describe("a função velha, que devolve uma linha", () => {
  it("lê o array de uma linha", async () => {
    const { aparenciaPublica } = await carregar({
      data: [{ titulo: "Maratonista", cor_destaque: "jade", destaques: ["o1", "o2"] }],
      error: null,
    });
    const a = await aparenciaPublica(SHARE);
    expect(a.titulo).toBe("Maratonista");
    expect(a.cor).toBe("jade");
    expect(a.destaques).toEqual(["o1", "o2"]);
  });

  // O que a função velha não devolve tem de virar vazio, e não
  // `undefined`: quem lê isto DESENHA, e uma tela não trata ausência.
  // É isto que faz um banco sem a migração desenhar exatamente o que
  // desenhava antes, sem um `if` de versão em lugar nenhum.
  it("os campos da Fase 2 vêm vazios, e não indefinidos", async () => {
    const { aparenciaPublica } = await carregar({
      data: [{ titulo: null, cor_destaque: "jade", destaques: [] }],
      error: null,
    });
    const a = await aparenciaPublica(SHARE);
    expect(a.banner).toBeNull();
    expect(a.moldura).toBeNull();
    expect(a.insignias).toEqual([]);
    expect(a.statusEmoji).toBeNull();
    expect(a.ordemModulos).toEqual([]);
  });

  // Link desligado: a função velha devolve zero linhas.
  it("array vazio vira nulo", async () => {
    const { aparenciaPublica } = await carregar({ data: [], error: null });
    expect(await aparenciaPublica(SHARE)).toBeNull();
  });
});

describe("a função nova, que devolve um objeto", () => {
  it("lê o objeto direto", async () => {
    const { aparenciaPublica } = await carregar({
      data: {
        titulo: "Coruja",
        cor_destaque: "ameixa",
        destaques: ["o1"],
        banner_url: "https://x.supabase.co/storage/v1/object/public/banners/u1/b.jpg",
        moldura: "anel-duplo",
        insignias: ["coruja", "critico"],
        status_emoji: "📖",
        status_texto: "lendo Berserk",
        lendo_agora: "obra-1",
        obra_da_vez: "obra-2",
        lista_destaque: "share-1",
        ordem_modulos: ["diario", "favoritos"],
      },
      error: null,
    });
    const a = await aparenciaPublica(SHARE);
    expect(a.moldura).toBe("anel-duplo");
    expect(a.insignias).toEqual(["coruja", "critico"]);
    expect(a.statusEmoji).toBe("📖");
    expect(a.statusTexto).toBe("lendo Berserk");
    expect(a.lendoAgora).toBe("obra-1");
    expect(a.obraDaVez).toBe("obra-2");
    expect(a.listaDestaque).toBe("share-1");
    expect(a.ordemModulos).toEqual(["diario", "favoritos"]);
  });

  // Link desligado: a função nova devolve `null` em vez de zero linhas.
  it("nulo vira nulo", async () => {
    const { aparenciaPublica } = await carregar({ data: null, error: null });
    expect(await aparenciaPublica(SHARE)).toBeNull();
  });

  // ---------- o status já vem filtrado pelo BANCO ----------
  // Quem decide se um status ainda vale é a consulta, e não o relógio de
  // quem está olhando — esse relógio é de outra pessoa, e pode estar
  // errado ou adiantado de propósito. Do lado de cá, status vencido
  // simplesmente não chega: as chaves vêm nulas.
  it("status vencido chega como nulo, sem o app precisar conferir", async () => {
    const { aparenciaPublica } = await carregar({
      data: { titulo: null, cor_destaque: null, status_emoji: null, status_texto: null },
      error: null,
    });
    const a = await aparenciaPublica(SHARE);
    expect(a.statusEmoji).toBeNull();
    expect(a.statusTexto).toBeNull();
  });
});

// A função não existe (PGRST202) num banco onde nem o
// `aparencia-perfil.sql` foi rodado. A estante pública tem de abrir do
// mesmo jeito — só sem cor e sem vitrine, que é como ela sempre foi.
describe("banco sem função nenhuma", () => {
  it("vira nulo em silêncio", async () => {
    const { aparenciaPublica } = await carregar({
      data: null,
      error: { code: "PGRST202", message: "sem função" },
    });
    expect(await aparenciaPublica(SHARE)).toBeNull();
  });
});
