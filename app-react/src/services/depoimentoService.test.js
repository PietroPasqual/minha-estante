import { beforeEach, describe, expect, it, vi } from "vitest";

// Um construtor de consulta magro, com os métodos que o serviço
// encadeia. Cada chamada guarda o que foi pedido — colunas, filtros e o
// corpo do insert/update —, que é o que estes testes olham.
const { from, chamadas, fila } = vi.hoisted(() => {
  const chamadas = [];
  const fila = [];
  const construtor = (tabela) => {
    const registro = { tabela };
    chamadas.push(registro);
    const q = {
      select: (c) => ((registro.select = c), q),
      insert: (v) => ((registro.insert = v), q),
      update: (v) => ((registro.update = v), q),
      delete: () => ((registro.delete = true), q),
      eq: (col, val) => ((registro.eq = [col, val]), q),
      order: (col, opts) => ((registro.order = [col, opts]), q),
      single: () => q,
      then: (ok, falha) =>
        Promise.resolve(fila.length ? fila.shift() : { data: [], error: null }).then(ok, falha),
    };
    return q;
  };
  return { from: vi.fn(construtor), chamadas, fila };
});
vi.mock("../lib/supabase", () => ({ sb: { from } }));

import {
  DepoimentosIndisponiveis,
  apagar,
  doPerfil,
  editar,
  escrever,
  moderar,
} from "./depoimentoService";

const ultima = () => chamadas[chamadas.length - 1];
const linha = { id: "d1", autor_id: "b", dono_id: "a", texto: "oi", status: "pendente" };

beforeEach(() => {
  chamadas.length = 0;
  fila.length = 0;
  from.mockClear();
});

describe("ler os depoimentos de um perfil", () => {
  it("pede colunas nomeadas, filtra pelo dono e vem do mais novo", async () => {
    fila.push({ data: [linha], error: null });
    expect(await doPerfil("a")).toEqual([linha]);
    expect(ultima().tabela).toBe("depoimentos");
    expect(ultima().select).not.toBe("*");
    expect(ultima().eq).toEqual(["dono_id", "a"]);
    expect(ultima().order).toEqual(["created_at", { ascending: false }]);
  });

  // "Ninguém rodou o SQL" não pode derrubar o perfil: o bloco some.
  it("sem a tabela devolve vazio, e não erro", async () => {
    fila.push({ data: null, error: { code: "PGRST205", message: "schema cache" } });
    expect(await doPerfil("a")).toEqual([]);
  });

  it("erro de verdade continua sendo erro, traduzido", async () => {
    fila.push({ data: null, error: { code: "PGRST301", message: "JWT expired" } });
    await expect(doPerfil("a")).rejects.toThrow(/Não foi possível/);
  });
});

describe("escrever", () => {
  it("manda autor, dono e o texto aparado — e NÃO manda status", async () => {
    fila.push({ data: linha, error: null });
    expect(await escrever("b", "a", "  oi  ")).toEqual(linha);
    expect(ultima().insert).toEqual({ autor_id: "b", dono_id: "a", texto: "oi" });
    expect(Object.keys(ultima().insert)).not.toContain("status");
  });

  it("barra o texto vazio antes de ir ao banco", async () => {
    await expect(escrever("b", "a", "   ")).rejects.toThrow(/Escreva/);
    expect(chamadas).toHaveLength(0);
  });

  // A escrita, ao contrário da leitura, precisa DIZER que falta a
  // migração: a tela mostra a frase com o nome do arquivo.
  it("distingue tabela ausente de gravação recusada", async () => {
    fila.push({ data: null, error: { code: "42P01", message: "relation does not exist" } });
    await expect(escrever("b", "a", "oi")).rejects.toBeInstanceOf(DepoimentosIndisponiveis);
  });

  it("traduz a recusa do gatilho em vez de vazar o texto cru", async () => {
    fila.push({ data: null, error: { code: "42501", message: "so_amigos" } });
    await expect(escrever("b", "a", "oi")).rejects.toThrow(/Só amigos/);
  });
});

describe("editar e moderar", () => {
  it("editar manda só o texto, pelo id", async () => {
    fila.push({ data: { ...linha, texto: "novo" }, error: null });
    await editar("d1", " novo ");
    expect(ultima().update).toEqual({ texto: "novo" });
    expect(ultima().eq).toEqual(["id", "d1"]);
  });

  // Só o status: qualquer outra coluna vinda do dono é recusada pelo
  // gatilho, e o serviço nem tenta.
  it("moderar manda só o status", async () => {
    fila.push({ data: { ...linha, status: "aprovado" }, error: null });
    const r = await moderar("d1", "aprovado");
    expect(r.status).toBe("aprovado");
    expect(ultima().update).toEqual({ status: "aprovado" });
  });

  it("apagar vai pelo id e não devolve nada", async () => {
    fila.push({ data: null, error: null });
    await expect(apagar("d1")).resolves.toBeUndefined();
    expect(ultima().delete).toBe(true);
    expect(ultima().eq).toEqual(["id", "d1"]);
  });
});
