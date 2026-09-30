import { describe, it, expect, vi, beforeEach } from "vitest";

// ---------- a anotação saiu da tabela que os amigos leem ----------
// `obras.notes` era a anotação privada, e a RLS é por LINHA: as políticas
// "amigos podem ver obras" e "colegas de grupo veem obras" entregam a
// linha INTEIRA para quem passa por elas. O app nunca pedia esse campo
// para outra pessoa, mas o app não é a regra — bastava um amigo montar
// `?select=notes` na mão.
//
// Agora ela mora na `obras_notas`, que só tem política para o dono. Estes
// testes guardam a COSTURA: de fora, `obra.notes` continua existindo
// igual, e é esta camada que junta e separa.

const chamadas = [];

// Um dublê do PostgREST que registra o que foi pedido de cada tabela.
const criarTabela = (nome) => {
  const req = { tabela: nome, filtros: {} };
  chamadas.push(req);
  const eu = {
    select(cols) {
      req.select = cols;
      return eu;
    },
    insert(v) {
      req.insert = v;
      return eu;
    },
    update(v) {
      req.update = v;
      return eu;
    },
    upsert(v, o) {
      req.upsert = v;
      req.conflito = o;
      return eu;
    },
    delete() {
      req.delete = true;
      return eu;
    },
    eq(c, v) {
      req.filtros[c] = v;
      return eu;
    },
    order() {
      return eu;
    },
    limit(n) {
      req.limite = n;
      return eu;
    },
    gt(c, v) {
      req.cursor = { c, v };
      return eu;
    },
    single: async () => resposta(req),
    maybeSingle: async () => resposta(req),
    then: (ok, err) => Promise.resolve(resposta(req)).then(ok, err),
  };
  return eu;
};

let dados = {};
const resposta = (req) => {
  const r = (req.tabela === "obras_notas" ? dados.notas : dados.obras) ?? { data: [], error: null };
  if (!Array.isArray(r.data) || r.error) return r;
  const chave = req.tabela === "obras_notas" ? "obra_id" : "id";
  const data = r.data
    .filter((v) => !req.cursor || v[req.cursor.c] > req.cursor.v)
    .sort((a, b) => a[chave].localeCompare(b[chave]))
    .slice(0, Math.min(req.limite || Infinity, dados.teto || Infinity));
  if (req.cursor && dados.falhaDepois === req.tabela) {
    return { data: null, error: new Error("falha na página seguinte") };
  }
  return { ...r, data };
};

vi.mock("../lib/supabase", () => ({ sb: { from: (n) => criarTabela(n) } }));

const svc = await import("./estanteService");

const daTabela = (n) => chamadas.filter((c) => c.tabela === n);

beforeEach(() => {
  chamadas.length = 0;
  dados = {};
});

describe("listar a estante", () => {
  it("lê todas as obras e notas mesmo com teto menor no servidor", async () => {
    dados.teto = 2;
    dados.obras = {
      data: [1, 2, 3, 4, 5].map((n) => ({
        id: `o${n}`,
        updated_at: `2026-01-0${n}`,
      })),
      error: null,
    };
    dados.notas = {
      data: [1, 2, 3, 4, 5].map((n) => ({
        obra_id: `o${n}`,
        texto: `nota ${n}`,
      })),
      error: null,
    };
    const obras = await svc.listarObras("u1");
    expect(obras.map((o) => o.id)).toEqual(["o5", "o4", "o3", "o2", "o1"]);
    expect(obras.map((o) => o.notes)).toEqual(["nota 5", "nota 4", "nota 3", "nota 2", "nota 1"]);
    expect(chamadas.every((c) => c.filtros.user_id === "u1")).toBe(true);
  });

  it("falha depois da primeira página não devolve estante incompleta", async () => {
    dados.teto = 1;
    dados.obras = { data: [{ id: "o1" }, { id: "o2" }], error: null };
    dados.falhaDepois = "obras";
    await expect(svc.listarObras("u1")).rejects.toThrow("falha na página seguinte");
  });

  it("falha na paginação de notas não transforma as restantes em nulo", async () => {
    dados.teto = 1;
    dados.obras = { data: [{ id: "o1" }, { id: "o2" }], error: null };
    dados.notas = { data: [{ obra_id: "o1", texto: "privado" }], error: null };
    dados.falhaDepois = "obras_notas";
    const obras = await svc.listarObras("u1");
    expect(obras).toHaveLength(2);
    expect(obras.every((o) => !("notes" in o))).toBe(true);
  });
  it("junta a anotação vinda da tabela do dono", async () => {
    dados.obras = { data: [{ id: "o1", name: "Berserk" }], error: null };
    dados.notas = { data: [{ obra_id: "o1", texto: "parei aqui" }], error: null };
    const obras = await svc.listarObras("u1");
    expect(obras[0].notes).toBe("parei aqui");
  });

  it("obra sem anotação vem com nulo, e não sem o campo", async () => {
    dados.obras = { data: [{ id: "o1", name: "Berserk" }], error: null };
    dados.notas = { data: [], error: null };
    const obras = await svc.listarObras("u1");
    expect(obras[0].notes).toBeNull();
  });

  it("pede só as anotações do dono", async () => {
    dados.obras = { data: [{ id: "o1" }], error: null };
    dados.notas = { data: [], error: null };
    await svc.listarObras("u1");
    expect(daTabela("obras_notas")[0].filtros.user_id).toBe("u1");
  });

  // ---------- a estante não pode sumir por causa de uma anotação ----------
  // Antes de a parte 1 do SQL rodar, a tabela não existe e o PostgREST
  // responde 42P01. Sem a guarda, a estante inteira sumiria da tela.
  it("tabela ainda não criada: devolve a estante mesmo assim", async () => {
    dados.obras = { data: [{ id: "o1", name: "Berserk" }], error: null };
    dados.notas = { data: null, error: { code: "42P01" } };
    const obras = await svc.listarObras("u1");
    expect(obras).toHaveLength(1);
    expect(obras[0].name).toBe("Berserk");
  });

  // ---------- a janela entre a parte 1 e a parte 2 ----------
  // Enquanto a coluna velha ainda existe, ela vem preenchida no
  // `select("*")`. Se a consulta à tabela nova falhar, o certo é DEIXAR
  // o que veio de lá — sobrescrever com nulo apagaria da tela todas as
  // anotações de uma vez, e a pessoa acharia que perdeu.
  it("falhando a tabela nova, a anotação da coluna velha sobrevive", async () => {
    dados.obras = { data: [{ id: "o1", name: "Berserk", notes: "da coluna velha" }], error: null };
    dados.notas = { data: null, error: { code: "42P01" } };
    const obras = await svc.listarObras("u1");
    expect(obras[0].notes).toBe("da coluna velha");
  });

  it("estante vazia não vai buscar anotação nenhuma", async () => {
    dados.obras = { data: [], error: null };
    await svc.listarObras("u1");
    expect(daTabela("obras_notas")).toHaveLength(0);
  });
});

describe("criar obra", () => {
  it("a anotação NÃO vai no insert da obras", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    await svc.criarObra({ name: "Berserk", user_id: "u1", notes: "segredo" });
    expect(daTabela("obras")[0].insert).not.toHaveProperty("notes");
    expect(daTabela("obras")[0].insert.name).toBe("Berserk");
  });

  // A `obras_notas` tem chave estrangeira para a obra: gravar antes
  // falharia porque a obra ainda não existe.
  it("grava a anotação depois, com o id que o banco devolveu", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    await svc.criarObra({ name: "Berserk", user_id: "u1", notes: "segredo" });
    const nota = daTabela("obras_notas")[0];
    expect(nota.upsert).toMatchObject({ obra_id: "o1", user_id: "u1", texto: "segredo" });
  });

  it("sem anotação, não toca na tabela de notas", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    await svc.criarObra({ name: "Berserk", user_id: "u1" });
    expect(daTabela("obras_notas")).toHaveLength(0);
  });

  it("devolve a obra já com a anotação, como as telas esperam", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    const nova = await svc.criarObra({ name: "Berserk", user_id: "u1", notes: "  segredo  " });
    expect(nova.notes).toBe("segredo");
  });
});

describe("atualizar obra", () => {
  it("a anotação não vai no update da obras", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    await svc.atualizarObra("o1", { chapter: 10, notes: "nova" });
    expect(daTabela("obras")[0].update).not.toHaveProperty("notes");
    expect(daTabela("obras")[0].update.chapter).toBe(10);
  });

  // `in` e não um teste de valor: quem manda `notes: ""` está APAGANDO, e
  // quem não manda o campo não quis mexer nela.
  it("mexer só no capítulo não apaga a anotação", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    await svc.atualizarObra("o1", { chapter: 10 });
    expect(daTabela("obras_notas")).toHaveLength(0);
  });

  it("anotação vazia APAGA a linha, em vez de guardar texto vazio", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    await svc.atualizarObra("o1", { notes: "   " });
    const nota = daTabela("obras_notas")[0];
    expect(nota.delete).toBe(true);
    expect(nota.filtros.obra_id).toBe("o1");
  });

  it("devolve a obra com a anotação nova", async () => {
    dados.obras = { data: { id: "o1", user_id: "u1" }, error: null };
    const obra = await svc.atualizarObra("o1", { notes: "outra" });
    expect(obra.notes).toBe("outra");
  });
});
