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
  for (const metodo of ["select", "filter", "order", "limit", "gte", "single"]) {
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
