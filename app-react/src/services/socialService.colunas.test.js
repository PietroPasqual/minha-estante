import { describe, it, expect, vi, beforeEach } from "vitest";

// Um construtor de consulta bem magro, só com os métodos que o serviço
// encadeia. Cada chamada guarda a lista de colunas pedida, que é
// justamente o que estes testes olham.
const { pedidos, fila, filaRpc, rpc, from } = vi.hoisted(() => {
  const pedidos = [];
  // Fila, e não um valor só: trocar a resposta entre as tentativas
  // corria contra o microtask e a primeira já pegava a segunda.
  const fila = [];
  const construtor = () => {
    const q = {
      select: (colunas) => {
        pedidos.push(colunas);
        return q;
      },
      eq: () => q,
      in: () => q,
      order: () => q,
      then: (ok, falha) =>
        Promise.resolve(fila.length ? fila.shift() : { data: [], error: null }).then(ok, falha),
    };
    return q;
  };
  // A `estante_do_perfil` responde "não existe" por padrão: o que este
  // arquivo cobre é a leitura direta da tabela, que é o caminho de
  // recuo enquanto o supabase/estante-visivel.sql não foi rodado. Os
  // testes do caminho da função põem a resposta em `filaRpc`.
  const filaRpc = [];
  const rpc = vi.fn(() =>
    Promise.resolve(
      filaRpc.length
        ? filaRpc.shift()
        : {
            data: null,
            error: { code: "PGRST202", message: "Could not find the function" },
          }
    )
  );
  return { pedidos, fila, filaRpc, rpc, from: vi.fn(construtor) };
});
vi.mock("../lib/supabase", () => ({ sb: { from, rpc } }));

import { obrasDoAmigo, obrasDeVarios } from "./socialService";

const erroDeColuna = { code: "42703", message: "column obras.midia_id does not exist" };

beforeEach(() => {
  pedidos.length = 0;
  fila.length = 0;
  filaRpc.length = 0;
  rpc.mockClear();
});

// O vínculo com o catálogo é o que vai deixar a trilha comparar obras
// por identidade em vez de adivinhar pelo nome.
describe("estante do amigo pede o vínculo com o catálogo", () => {
  it("inclui midia_id na consulta", async () => {
    await obrasDoAmigo("u2");
    expect(pedidos[0]).toContain("midia_id");
  });

  it("continua sem o campo privado `notes`", async () => {
    await obrasDoAmigo("u2");
    expect(pedidos[0]).not.toContain("notes");
  });

  it("a trilha também pede", async () => {
    await obrasDeVarios(["u2", "u3"]);
    expect(pedidos[0]).toContain("midia_id");
  });

  it("sem amigo nenhum não consulta nada", async () => {
    await obrasDeVarios([]);
    expect(pedidos).toHaveLength(0);
  });

  // ---------- a nota faltava, e a tela emudecia ----------
  // O `NotasCard` compara a sua média de notas com a dos seus amigos
  // lendo `o.rating` de cada obra em `obrasAmigos`. Esta consulta não
  // pedia a coluna: a média dava `null`, o `contraAmigos` devolvia
  // `null`, e a linha nunca era desenhada. Nada de errado na tela —
  // apenas uma comparação que não existia.
  //
  // Não abre nada novo: `rating` já está em `COLUNAS_VISIVEIS`, ou seja,
  // a nota do amigo já aparece ao abrir a estante dele.
  it("a trilha pede a nota, que é o que a comparação de notas lê", async () => {
    await obrasDeVarios(["u2", "u3"]);
    expect(pedidos[0]).toContain("rating");
  });

  // A anotação continua fora, e é o ponto do COLUNAS_VISIVEIS: pedir
  // `rating` não pode virar porta para pedir o resto.
  it("e continua sem o campo privado `notes`", async () => {
    await obrasDeVarios(["u2", "u3"]);
    expect(pedidos[0]).not.toContain("notes");
  });
});

// Pedir coluna que não existe faz o PostgREST recusar a consulta
// INTEIRA. Sem este cuidado, a estante do amigo e a trilha ficariam
// vazias até alguém rodar o supabase/midias.sql no painel.
describe("banco ainda sem a coluna: tenta de novo sem ela", () => {
  it("a segunda tentativa vem sem midia_id, e devolve os dados", async () => {
    fila.push({ data: null, error: erroDeColuna }, { data: [{ id: "o1" }], error: null });
    expect(await obrasDoAmigo("u2")).toEqual([{ id: "o1" }]);

    expect(pedidos).toHaveLength(2);
    expect(pedidos[0]).toContain("midia_id");
    expect(pedidos[1]).not.toContain("midia_id");
  });

  // Uma tentativa perdida por sessão, não uma por consulta.
  it("depois de descobrir, não tenta de novo", async () => {
    await obrasDoAmigo("u2");
    await obrasDeVarios(["u3"]);
    expect(pedidos.every((p) => !p.includes("midia_id"))).toBe(true);
  });

  it("erro de verdade continua sendo erro", async () => {
    fila.push({ data: null, error: { code: "PGRST301", message: "JWT expired" } });
    await expect(obrasDoAmigo("u2")).rejects.toMatchObject({ code: "PGRST301" });
    expect(pedidos).toHaveLength(1);
  });
});

