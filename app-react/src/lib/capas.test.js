import { describe, it, expect } from "vitest";
import { semCapa, porTipo, aplicarCapas, resumoDasCapas } from "./capas";
import { TAG_ARQUIVO } from "./arquivo";

const obra = (extra = {}) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  cover_url: null,
  tags: [],
  ...extra,
});

describe("quem entra na varredura", () => {
  it("só a obra sem capa", () => {
    const lista = [
      obra({ id: "a" }),
      obra({ id: "b", cover_url: "https://x/capa.jpg" }),
      obra({ id: "c" }),
    ];
    expect(semCapa(lista).map((o) => o.id)).toEqual(["a", "c"]);
  });

  // ---------- e a ARQUIVADA entra ----------
  // Quase toda varredura do app usa `soAtivas` e pula a arquivada. Aqui
  // seria errado: a importação TEM opção de arquivar tudo, então parte
  // das 700 obras do dono pode ter entrado já arquivada — e pulá-las
  // faria o lote ignorar justamente o caso que ele existe para resolver.
  it("a arquivada também, porque a importação pode ter arquivado tudo", () => {
    const lista = [obra({ id: "a" }), obra({ id: "b", tags: [TAG_ARQUIVO] })];
    expect(semCapa(lista).map((o) => o.id)).toEqual(["a", "b"]);
  });

  // Sem nome não há o que procurar: a busca é POR TÍTULO.
  it("obra sem nome fica de fora", () => {
    const lista = [obra({ id: "a" }), obra({ id: "b", name: "" }), obra({ id: "c", name: "   " })];
    expect(semCapa(lista).map((o) => o.id)).toEqual(["a"]);
  });

  it("capa vazia conta como sem capa", () => {
    expect(semCapa([obra({ cover_url: "" })])).toHaveLength(1);
  });

  it("lista ausente não derruba", () => {
    expect(semCapa(null)).toEqual([]);
    expect(semCapa(undefined)).toEqual([]);
  });

  it("URL antiga do MangaDex entra mesmo preenchida", () => {
    const antiga = obra({
      id: "m",
      cover_url: "https://uploads.mangadex.org/covers/abc/capa.jpg",
    });
    expect(semCapa([antiga]).map((o) => o.id)).toEqual(["m"]);
  });

  it("URL que o navegador marcou como quebrada entra, mas uma URL nova não", () => {
    const atual = obra({ id: "a", cover_url: "https://x/quebrada.jpg" });
    expect(semCapa([atual], { a: "https://x/quebrada.jpg" })).toHaveLength(1);
    expect(semCapa([atual], { a: "https://x/antiga.jpg" })).toHaveLength(0);
  });
});

describe("a conta por tipo", () => {
  it("agrupa e ordena do mais numeroso para o menos", () => {
    const lista = [
      obra({ id: "a", tipo: "manga" }),
      obra({ id: "b", tipo: "livro" }),
      obra({ id: "c", tipo: "manga" }),
      obra({ id: "d", tipo: "manga" }),
      obra({ id: "e", tipo: "anime", cover_url: "tem.jpg" }),
    ];
    expect(porTipo(lista).map((t) => [t.tipo, t.n])).toEqual([
      ["manga", 3],
      ["livro", 1],
    ]);
  });

  // O `TIPOS` é a fonte dos rótulos; um tipo desconhecido no banco não
  // pode derrubar a tela de Configurações inteira.
  it("tipo que não existe cai em mangá, sem quebrar", () => {
    const t = porTipo([obra({ tipo: "gibi-marciano" })]);
    expect(t).toHaveLength(1);
    expect(t[0].tipo).toBe("manga");
    expect(t[0].label).toBeTruthy();
  });
});

describe("o que vai para o banco", () => {
  it("só a obra que ganhou capa", () => {
    const lista = [obra({ id: "a" }), obra({ id: "b" })];
    expect(aplicarCapas(lista, { a: { capa: "https://x/a.jpg" } })).toEqual([
      { id: "a", cover_url: "https://x/a.jpg" },
    ]);
  });

  // ---------- o guarda que importa ----------
  // Um lote de 700 leva minutos. Nesse tempo o dono pode ter posto a
  // capa à mão, ou outro aparelho pode ter posto (`useRealtimeObras`).
  // Gravar por cima desfaria a escolha mais nova com um palpite mais
  // velho — e a pessoa veria a capa que escolheu ser trocada sozinha.
  it("não escreve por cima de capa que apareceu durante o lote", () => {
    const agora = [obra({ id: "a", cover_url: "https://x/escolhida.jpg" })];
    expect(aplicarCapas(agora, { a: { capa: "https://x/achada.jpg" } })).toEqual([]);
  });

  it("troca URL quebrada somente enquanto ela continua igual à do início", () => {
    const velha = "https://x/quebrada.jpg";
    const resultado = { a: { capa: "https://x/recuperada.jpg" } };

    expect(aplicarCapas([obra({ id: "a", cover_url: velha })], resultado, { a: velha })).toEqual([
      { id: "a", cover_url: "https://x/recuperada.jpg" },
    ]);
    expect(
      aplicarCapas([obra({ id: "a", cover_url: velha })], { a: { capa: velha } }, { a: velha })
    ).toEqual([]);

    expect(
      aplicarCapas(
        [obra({ id: "a", cover_url: "https://x/escolhida-depois.jpg" })],
        resultado,
        { a: velha }
      )
    ).toEqual([]);
  });

  it("resultado vazio ou em branco não vira gravação", () => {
    const lista = [obra({ id: "a" }), obra({ id: "b" }), obra({ id: "c" })];
    expect(aplicarCapas(lista, { a: { capa: "" }, b: { capa: "   " }, c: {} })).toEqual([]);
  });

  it("obra que saiu da estante no meio do lote é ignorada", () => {
    expect(aplicarCapas([obra({ id: "a" })], { sumida: { capa: "x.jpg" } })).toEqual([]);
  });
});

describe("o resumo do fim", () => {
  // "40 de 700" esconderia que 660 foram procuradas e não existem em
  // base nenhuma — e quem lê precisa saber se vale tentar de novo.
  it("diz quantas continuam sem, e não só quantas achou", () => {
    const txt = resumoDasCapas({ achadas: 40, tentadas: 700 });
    expect(txt).toContain("40");
    expect(txt).toContain("660");
  });

  it("quando acha todas, não sobra frase de resto", () => {
    const txt = resumoDasCapas({ achadas: 5, tentadas: 5 });
    expect(txt).toContain("5");
    expect(txt).not.toMatch(/continuam? sem/);
  });

  it("nenhuma achada aponta o caminho da mão", () => {
    expect(resumoDasCapas({ achadas: 0, tentadas: 12 })).toMatch(/à mão/);
  });

  it("parado no meio diz que parou, e conta o que deu tempo", () => {
    const txt = resumoDasCapas({ achadas: 3, tentadas: 20, parou: true });
    expect(txt).toMatch(/^Parado/);
    expect(txt).toContain("3");
    expect(txt).toContain("20");
  });

  it("singular e plural", () => {
    expect(resumoDasCapas({ achadas: 1, tentadas: 1 })).toContain("1 capa");
    expect(resumoDasCapas({ achadas: 2, tentadas: 2 })).toContain("2 capas");
  });
});
