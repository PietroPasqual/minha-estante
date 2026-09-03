import { describe, expect, it } from "vitest";
import {
  agruparPorUsuario,
  avisarAparelhos,
  chaveDaObra,
  inscricaoMorta,
  novidadesDe,
  podeAvancar,
  textoDaChave,
  textoDoAviso,
  type Chave,
  type Inscricao,
  type Obra,
} from "./push";

const inc = (id: string, user_id: string): Inscricao => ({
  id,
  user_id,
  endpoint: `https://push/${id}`,
  p256dh: "p",
  auth: "a",
});

const obra = (id: string, name: string, last_chapter: number | null = null, midia_id?: string): Obra => ({
  id,
  name,
  last_chapter,
  midia_id,
});

// ---------- uma pessoa, vários aparelhos ----------
// A varredura era POR INSCRIÇÃO, e `push_inscricoes` tem uma linha por
// APARELHO. Quem lê no celular e no PC fazia o trabalho inteiro duas
// vezes — e recebia o aviso só uma vez, porque a primeira volta já
// gravava o `last_chapter` e a segunda via "nada novo".
describe("agrupar as inscrições por conta", () => {
  it("dois aparelhos da mesma pessoa viram uma entrada só", () => {
    const grupos = agruparPorUsuario([inc("d1", "u1"), inc("d2", "u1")]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0][0]).toBe("u1");
    expect(grupos[0][1], "o segundo aparelho ficaria sem aviso").toHaveLength(2);
  });

  it("contas diferentes continuam separadas", () => {
    const grupos = agruparPorUsuario([inc("d1", "u1"), inc("d2", "u2"), inc("d3", "u1")]);
    expect(grupos.map(([u, a]) => [u, a.length])).toEqual([
      ["u1", 2],
      ["u2", 1],
    ]);
  });

  it("linha sem dono é ignorada, e não estoura", () => {
    expect(agruparPorUsuario([{ ...inc("d1", ""), user_id: "" }])).toEqual([]);
  });

  it("lista vazia dá lista vazia", () => {
    expect(agruparPorUsuario([])).toEqual([]);
  });
});

// ---------- o palpite do catálogo virava verdade ----------
// A consulta era `title=<nome>&order[relevance]=desc&limit=1`: o
// primeiro resultado ia para a notificação E para a coluna
// `last_chapter`. Uma obra de nome parecido contaminava a estante.
describe("de onde sai o número do capítulo", () => {
  const ids = new Map([["m1", "abc-def"]]);

  it("com mídia ligada, usa o id do MangaDex", () => {
    expect(chaveDaObra(obra("o1", "Frieren", 0, "m1"), ids)).toEqual({
      tipo: "mangadex",
      id: "abc-def",
    });
  });

  it("sem mídia ligada, cai no título", () => {
    expect(chaveDaObra(obra("o1", "Frieren"), ids)).toEqual({ tipo: "titulo", termo: "Frieren" });
  });

  it("mídia sem id do MangaDex também cai no título", () => {
    expect(chaveDaObra(obra("o1", "Frieren", 0, "m-sem-id"), ids)).toEqual({
      tipo: "titulo",
      termo: "Frieren",
    });
  });

  it("obra sem nome nenhum não vira consulta", () => {
    expect(chaveDaObra(obra("o1", "   "), ids)).toBeNull();
  });

  // Duas pessoas lendo a mesma obra é UMA consulta ao catálogo, não duas.
  it("a mesma obra dá a mesma chave de cache", () => {
    const a = chaveDaObra(obra("o1", "Frieren", 0, "m1"), ids)!;
    const b = chaveDaObra(obra("o9", "Frieren", 12, "m1"), ids)!;
    expect(textoDaChave(a)).toBe(textoDaChave(b));
  });

  it("e id do MangaDex não colide com título igual", () => {
    expect(textoDaChave({ tipo: "mangadex", id: "x" } as Chave)).not.toBe(
      textoDaChave({ tipo: "titulo", termo: "x" } as Chave)
    );
  });
});

describe("o que conta como novidade", () => {
  const chaves = new Map<string, Chave>([["o1", { tipo: "titulo", termo: "Frieren" }]]);

  it("capítulo à frente do conhecido é novidade", () => {
    const n = novidadesDe([obra("o1", "Frieren", 10)], new Map([["t:Frieren", 14]]), chaves);
    expect(n).toHaveLength(1);
    expect(n[0].ganho).toBe(4);
  });

  it("mesmo número não é novidade", () => {
    expect(novidadesDe([obra("o1", "Frieren", 14)], new Map([["t:Frieren", 14]]), chaves)).toEqual(
      []
    );
  });

  it("catálogo sem resposta não inventa novidade", () => {
    expect(novidadesDe([obra("o1", "Frieren", 10)], new Map([["t:Frieren", 0]]), chaves)).toEqual(
      []
    );
  });

  // `last_chapter` nasce nulo: a primeira varredura não pode anunciar
  // "+312" para quem está no capítulo 5.
  it("last_chapter nulo conta como zero", () => {
    const n = novidadesDe([obra("o1", "Frieren", null)], new Map([["t:Frieren", 3]]), chaves);
    expect(n[0].ganho).toBe(3);
  });
});

// ---------- a ordem que faltava ----------
// `last_chapter` era gravado ANTES de o push sair. Um envio que
// falhasse por rede perdia o aviso para sempre: no dia seguinte a
// coluna já dizia que aquele capítulo era conhecido.
describe("quando a coluna pode avançar", () => {
  it("um aparelho aceitou: pode", () => {
    expect(podeAvancar([{ ok: false }, { ok: true }])).toBe(true);
  });

  it("nenhum aceitou: não pode, tenta amanhã", () => {
    expect(podeAvancar([{ ok: false }, { ok: false }])).toBe(false);
  });

  it("sem aparelho nenhum, não pode", () => {
    expect(podeAvancar([])).toBe(false);
  });
});

describe("inscrição que o serviço disse não existir mais", () => {
  it.each(["410 Gone", "Received unexpected response code: 404"])("reconhece %s", (e) => {
    expect(inscricaoMorta(e)).toBe(true);
  });

  // Erro de rede não é inscrição morta: apagar aqui tiraria o push de
  // quem só estava com a conexão ruim.
  it.each(["Failed to fetch", "500 Internal Server Error", "timeout"])("não é morta: %s", (e) => {
    expect(inscricaoMorta(e)).toBe(false);
  });
});

// ---------- o teste que o Bloco 4 pede pelo nome ----------
// "Usuário com dois dispositivos recebe nos dois."
describe("avisar todos os aparelhos da conta", () => {
  it("os dois aparelhos recebem", async () => {
    const recebidos: string[] = [];
    const entregas = await avisarAparelhos(
      [inc("celular", "u1"), inc("pc", "u1")],
      "carga",
      async (a) => {
        recebidos.push(a.id);
      }
    );
    expect(recebidos, "um dos aparelhos ficou sem o aviso").toEqual(["celular", "pc"]);
    expect(entregas.every((e) => e.ok)).toBe(true);
  });

  it("e recebem a MESMA carga", async () => {
    const cargas: string[] = [];
    await avisarAparelhos([inc("a", "u1"), inc("b", "u1")], "x", async (_a, c) => {
      cargas.push(c);
    });
    expect(cargas).toEqual(["x", "x"]);
  });

  // Era um `try` em volta de um envio só. Com vários, um aparelho que
  // recusa não pode interromper a fila dos outros.
  it("um aparelho que falha não impede o seguinte", async () => {
    const recebidos: string[] = [];
    const entregas = await avisarAparelhos(
      [inc("quebrado", "u1"), inc("bom", "u1")],
      "carga",
      async (a) => {
        if (a.id === "quebrado") throw new Error("500");
        recebidos.push(a.id);
      }
    );
    expect(recebidos).toEqual(["bom"]);
    expect(entregas.map((e) => e.ok)).toEqual([false, true]);
  });

  it("marca só a inscrição que o serviço disse não existir", async () => {
    const entregas = await avisarAparelhos(
      [inc("desinstalado", "u1"), inc("semRede", "u1")],
      "c",
      async (a) => {
        throw new Error(a.id === "desinstalado" ? "410 Gone" : "Failed to fetch");
      }
    );
    expect(entregas.map((e) => e.morta)).toEqual([true, false]);
  });

  // Com um aparelho vivo, a coluna avança; com nenhum, não — e amanhã
  // tenta de novo.
  it("basta um aparelho aceitar para a coluna poder avançar", async () => {
    const entregas = await avisarAparelhos([inc("a", "u1"), inc("b", "u1")], "c", async (a) => {
      if (a.id === "a") throw new Error("500");
    });
    expect(podeAvancar(entregas)).toBe(true);
  });

  it("todos recusando, a coluna não avança", async () => {
    const entregas = await avisarAparelhos([inc("a", "u1"), inc("b", "u1")], "c", async () => {
      throw new Error("500");
    });
    expect(podeAvancar(entregas)).toBe(false);
  });
});

describe("o texto do aviso", () => {
  const n = (nome: string, ganho: number) => ({ obra: obra("x", nome), total: ganho, ganho });

  it("uma obra: diz o nome", () => {
    expect(textoDoAviso([n("Frieren", 2)]).titulo).toBe("Capítulo novo de Frieren");
  });

  it("várias: diz quantas", () => {
    expect(textoDoAviso([n("A", 1), n("B", 2)]).titulo).toBe("2 obras com capítulos novos");
  });

  it("mais de três, o corpo corta com reticências", () => {
    const t = textoDoAviso([n("A", 1), n("B", 1), n("C", 1), n("D", 1)]);
    expect(t.corpo.endsWith("…")).toBe(true);
    expect(t.corpo).not.toMatch(/\bD\b/);
  });
});
