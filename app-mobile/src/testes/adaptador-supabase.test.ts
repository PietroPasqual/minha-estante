import { tabelasDoSupabase } from "@/dados/obras";

// ---------- o adaptador é a única parte que fala a língua do Supabase ----------
// Todo o resto do sync é testado contra o contrato `Tabelas`, e por isso o
// que o adaptador faz com ele não era conferido por ninguém. O filtro do
// dono na descida mora AQUI: sem ele, a RLS de `obras` entregaria também a
// estante dos amigos, e a conciliação a gravaria como se fosse da pessoa.
type Chamada = [string, ...unknown[]];

function clienteQueAnota(resposta: { data: unknown; error: unknown }) {
  const chamadas: Chamada[] = [];
  const consulta: Record<string, unknown> = {};
  for (const metodo of [
    "select",
    "filter",
    "order",
    "limit",
    "gte",
    "single",
    "upsert",
    "delete",
    "eq",
  ]) {
    consulta[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, ...args]);
      return consulta;
    };
  }
  consulta.then = (resolver: (r: unknown) => unknown) => Promise.resolve(resposta).then(resolver);
  const cliente = {
    from(tabela: string) {
      chamadas.push(["from", tabela]);
      return consulta;
    },
  };
  return { cliente: cliente as unknown as Parameters<typeof tabelasDoSupabase>[0], chamadas };
}

describe("a página da descida", () => {
  it("filtra pelo dono, ordena pelo id e limita — na primeira página", async () => {
    const { cliente, chamadas } = clienteQueAnota({ data: [], error: null });
    await tabelasDoSupabase(cliente).pagina("obras", "id,name", "ana", null, 500);

    expect(chamadas).toEqual([
      ["from", "obras"],
      ["select", "id,name"],
      ["filter", "user_id", "eq", "ana"],
      ["order", "id", { ascending: true }],
      ["limit", 500],
    ]);
  });

  it("e a partir do cursor nas seguintes", async () => {
    const { cliente, chamadas } = clienteQueAnota({ data: [], error: null });
    await tabelasDoSupabase(cliente).pagina("obras", "id", "ana", "abc", 500);

    expect(chamadas).toContainEqual(["filter", "id", "gt", "abc"]);
    expect(chamadas).toContainEqual(["filter", "user_id", "eq", "ana"]);
  });

  it("devolve o que o servidor respondeu, erro incluído", async () => {
    const { cliente } = clienteQueAnota({ data: null, error: { code: "57014", message: "t" } });
    const r = await tabelasDoSupabase(cliente).pagina("obras", "id", "ana", null, 500);
    expect(r.error).toEqual({ code: "57014", message: "t" });
  });
});

// ---------- a anotação (Passo 9c, ADR 0029) ----------
describe("obras_notas", () => {
  it("a página anda pelo obra_id quando a chave é obra_id", async () => {
    const { cliente, chamadas } = clienteQueAnota({ data: [], error: null });
    await tabelasDoSupabase(cliente).pagina("obras_notas", "obra_id", "ana", "x", 500, "obra_id");
    expect(chamadas).toEqual([
      ["from", "obras_notas"],
      ["select", "obra_id"],
      ["filter", "user_id", "eq", "ana"],
      ["filter", "obra_id", "gt", "x"],
      ["order", "obra_id", { ascending: true }],
      ["limit", 500],
    ]);
  });

  it("grava por upsert na chave de conflito pedida", async () => {
    const { cliente, chamadas } = clienteQueAnota({ data: null, error: null });
    await tabelasDoSupabase(cliente).gravar("obras_notas", { obra_id: "o" }, "obra_id");
    expect(chamadas).toEqual([
      ["from", "obras_notas"],
      ["upsert", { obra_id: "o" }, { onConflict: "obra_id" }],
    ]);
  });

  it("apaga pela coluna pedida, e não pelo id", async () => {
    const { cliente, chamadas } = clienteQueAnota({ data: null, error: null });
    await tabelasDoSupabase(cliente).apagarPor("obras_notas", "obra_id", "o");
    expect(chamadas).toEqual([["from", "obras_notas"], ["delete"], ["eq", "obra_id", "o"]]);
  });
});
