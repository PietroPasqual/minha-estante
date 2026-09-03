import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- por que um arquivo só para isto ----------
// `temFuncaoEstante` é estado de MÓDULO: descoberto uma vez que a
// função não existe, o serviço não pergunta de novo na mesma sessão. É
// o comportamento certo — e é o que impede este teste de morar no meio
// de um arquivo que já chamou `obrasDoAmigo` antes. Registro de módulo
// próprio, estado limpo.
const { filaRpc, filaTabela, pedidos, rpc, from } = vi.hoisted(() => {
  const filaRpc = [];
  const filaTabela = [];
  const pedidos = [];
  const construtor = () => {
    const q = {
      select: (colunas) => {
        pedidos.push(colunas);
        return q;
      },
      eq: () => q,
      order: () => q,
      then: (ok, falha) =>
        Promise.resolve(
          filaTabela.length ? filaTabela.shift() : { data: [], error: null }
        ).then(ok, falha),
    };
    return q;
  };
  const rpc = vi.fn(() =>
    Promise.resolve(
      filaRpc.length
        ? filaRpc.shift()
        : { data: null, error: { code: "PGRST202", message: "Could not find the function" } }
    )
  );
  return { filaRpc, filaTabela, pedidos, rpc, from: vi.fn(construtor) };
});
vi.mock("../lib/supabase", () => ({ sb: { from, rpc } }));

import { obrasDoAmigo } from "./socialService";

beforeEach(() => {
  filaRpc.length = 0;
  filaTabela.length = 0;
  pedidos.length = 0;
  rpc.mockClear();
});

// ---------- a função vem antes da tabela ----------
// Quem sabe de `perfis.estante_visivel` é a `estante_do_perfil`, e não
// a RLS de `obras` — ensinar a coluna à política abriria a LINHA
// INTEIRA, com `resenha` e `link` dentro. Ver o cabeçalho do
// supabase/estante-visivel.sql.
describe("a estante alheia passa pela função", () => {
  it("pergunta pela função, e nem toca na tabela quando ela responde", async () => {
    filaRpc.push({ data: [{ id: "o1" }], error: null });
    expect(await obrasDoAmigo("u2")).toEqual([{ id: "o1" }]);
    expect(rpc).toHaveBeenCalledWith("estante_do_perfil", { dono: "u2" });
    expect(pedidos).toHaveLength(0);
  });

  it("erro que não é `função ausente` sobe, e não vira leitura de tabela", async () => {
    filaRpc.push({ data: null, error: { code: "PGRST301", message: "JWT expired" } });
    await expect(obrasDoAmigo("u2")).rejects.toMatchObject({ code: "PGRST301" });
    expect(pedidos).toHaveLength(0);
  });

  // Este é o último de propósito: ele desliga a pergunta para o resto
  // do arquivo, que é justamente o comportamento sob teste.
  it("função ausente: recua para a tabela, e não pergunta de novo", async () => {
    filaTabela.push({ data: [{ id: "o1" }], error: null });
    expect(await obrasDoAmigo("u2")).toEqual([{ id: "o1" }]);
    expect(pedidos).toHaveLength(1);

    rpc.mockClear();
    await obrasDoAmigo("u3");
    expect(rpc).not.toHaveBeenCalled();
  });
});

// ---------- a lista branca mora no SQL, então é lá que se confere ----------
// A garantia "a estante do outro não desce com `resenha`" saiu do
// cliente e virou o `returns table` da função. Ganhou força (o servidor
// é quem recusa) e perdeu o teste que existia — este arquivo devolve o
// teste, lendo o SQL como texto. É o mesmo caminho do
// `instalacao-limpa.test.js`, que também confere repositório em vez de
// comportamento.
describe("estante_do_perfil() não devolve o que é pessoal", () => {
  const sql = readFileSync(
    resolve(import.meta.dirname, "../../../supabase/estante-visivel.sql"),
    "utf8"
  );

  // Só a assinatura: o corpo cita `perfis` e `amizades` para autorizar,
  // e é o `returns table` que decide o que DESCE.
  const assinatura = sql
    .slice(sql.indexOf("create function public.estante_do_perfil"))
    .split("as $$")[0];

  for (const proibida of ["resenha", "notes", "link", "serie"]) {
    it(`sem \`${proibida}\``, () => {
      expect(assinatura).not.toContain(proibida);
    });
  }

  it("com o que as telas de amigo desenham", () => {
    for (const c of [
      "name",
      "chapter",
      "status",
      "tipo",
      "cover_url",
      "favorite",
      "rating",
      "tags",
      "midia_id",
    ]) {
      expect(assinatura).toContain(c);
    }
  });

  // O `security definer` desliga a RLS: sem `auth.uid() is not null`, a
  // chave anon (que está no bundle) leria a estante de qualquer um.
  it("exige estar logado", () => {
    expect(sql).toContain("auth.uid() is not null");
  });

  it("e é revogada do anon explicitamente", () => {
    expect(sql).toContain("revoke execute on function %s from anon");
  });
});
