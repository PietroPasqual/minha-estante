import { beforeEach, describe, expect, it, vi } from "vitest";

const from = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase", () => ({ sb: { from } }));

import { atualizarObra, criarObra, listarObras } from "../estanteService";

// ---------- publicar uma anotação é um ato, não um efeito ----------
// A `obras_notas` nasceu fechada de propósito: é onde mora "parei aqui
// porque enjoei" e coisa bem mais pessoal (ver o cabeçalho do
// `notas-em-tabela-propria.sql`). A marca `publica` é a única porta para
// aquele texto sair, e estes testes guardam a porta — um `false` que vira
// `undefined` no caminho, ou uma marca que sobrevive a um texto novo, não
// é bug de tela: é texto privado publicado sem ninguém mandar.

// O que subiu para cada tabela, na ordem.
let upserts = [];
let apagou = [];

const obraOk = (linha) => ({
  insert: () => ({ select: () => ({ single: async () => ({ data: linha, error: null }) }) }),
  update: () => ({
    eq: () => ({ select: () => ({ single: async () => ({ data: linha, error: null }) }) }),
  }),
  upsert: async (l) => {
    upserts.push({ tabela: "obras", linha: l });
    return { error: null };
  },
});

// `erroPorTentativa` é uma lista: a primeira posição responde ao primeiro
// upsert, a segunda ao segundo. É assim que se exercita o banco sem a
// coluna — 42703 na ida com `publica`, sucesso na ida sem ela.
const notasCom = (erroPorTentativa) => ({
  delete: () => ({
    eq: async (_col, valor) => {
      apagou.push(valor);
      return { error: null };
    },
  }),
  upsert: async (linha) => {
    const erro = erroPorTentativa[upserts.filter((u) => u.tabela === "obras_notas").length] ?? null;
    upserts.push({ tabela: "obras_notas", linha });
    return { error: erro };
  },
});

const montar = (linha, erroPorTentativa = []) => {
  from.mockImplementation((tabela) =>
    tabela === "obras" ? obraOk(linha) : notasCom(erroPorTentativa)
  );
};

const notaSalva = (i = 0) => upserts.filter((u) => u.tabela === "obras_notas")[i].linha;

beforeEach(() => {
  from.mockReset();
  upserts = [];
  apagou = [];
});

describe("a marca viaja junto com o texto", () => {
  it("obra nova sem marca sobe com publica false, e não ausente", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" });
    await criarObra({ name: "Obra", notes: "só para mim" });
    expect(notaSalva().publica).toBe(false);
  });

  it("marcada, sobe com publica true", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" });
    await criarObra({ name: "Obra", notes: "pode ler", notes_publica: true });
    expect(notaSalva().publica).toBe(true);
  });

  // O valor vem sempre de quem chamou, nunca do que estava na linha: quem
  // apagou a anotação e escreveu outra não renovou permissão nenhuma.
  it("editar sem mandar a marca não deixa uma marca antiga de pé", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" });
    await atualizarObra("o1", { notes: "texto novo" });
    expect(notaSalva().publica).toBe(false);
  });

  it("apagar o texto apaga a linha inteira, e com ela a marca", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" });
    await atualizarObra("o1", { notes: "" });
    expect(apagou).toContain("o1");
    expect(upserts.filter((u) => u.tabela === "obras_notas")).toHaveLength(0);
  });

  // A marca mora na `obras_notas`. Mandá-la para a `obras` daria 42703 e
  // derrubaria o salvamento inteiro, num caminho que ninguém testava.
  it("a marca nunca chega à tabela obras", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" });
    await criarObra({ name: "Obra", notes: "x", notes_publica: true });
    expect(upserts.filter((u) => u.tabela === "obras")).toHaveLength(0);
  });
});

// ---------- o banco sem o SQL rodado ----------
// A coluna `publica` só existe depois do `notas-no-perfil.sql`. Até lá o
// PostgREST recusa a escrita inteira (42703) — o mesmo tropeço que o
// `midia_id` já ensinou. O texto da pessoa não pode se perder por isso.
describe("antes de alguém rodar o notas-no-perfil.sql", () => {
  const erro42703 = { code: "42703", message: 'column "publica" does not exist' };

  it("o texto ainda salva, na segunda ida, sem a marca", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" }, [erro42703, null]);
    await atualizarObra("o1", { notes: "não posso sumir", notes_publica: true });

    const idas = upserts.filter((u) => u.tabela === "obras_notas");
    expect(idas).toHaveLength(2);
    expect("publica" in idas[0].linha).toBe(true);
    expect("publica" in idas[1].linha).toBe(false);
    expect(idas[1].linha.texto).toBe("não posso sumir");
  });

  // Um erro que NÃO é a coluna ausente continua sendo erro: engolir tudo
  // traria de volta exatamente a falha silenciosa que o
  // `anotacao-privada.test.js` existe para impedir.
  it("outro erro do banco continua chegando a quem chamou", async () => {
    montar({ id: "o1", user_id: "u1", name: "Obra" }, [{ code: "42501", message: "denied" }]);
    await expect(atualizarObra("o1", { notes: "t", notes_publica: true })).rejects.toBeTruthy();
  });
});

// ---------- o que a estante do dono recebe ----------
// Texto e marca vêm da MESMA linha, numa consulta só: duas consultas
// poderiam discordar no meio, e a tela diria "no perfil" sobre um texto
// que ela ainda não tem.
describe("a leitura junta texto e marca", () => {
  // Páginas: a primeira com conteúdo, a segunda vazia para encerrar o
  // cursor do `lerPaginas`.
  const paginando = (obras, notas) => {
    const pagina = { obras: 0, obras_notas: 0 };
    // O `lerPaginas` encadeia `.limit(...)` e SÓ DEPOIS `.gt(...)`, quando
    // há cursor — então cada elo devolve a própria consulta, e é o
    // `await` (o `then`) que entrega a página. Um dublê em que `limit`
    // já resolvesse quebraria na segunda volta, que é justamente a que
    // encerra o laço.
    from.mockImplementation((tabela) => ({
      select: () => {
        const q = {
          eq: () => q,
          order: () => q,
          gt: () => q,
          limit: () => q,
          then: (resolve) => {
            const dados = pagina[tabela]++ === 0 ? (tabela === "obras" ? obras : notas) : [];
            return resolve({ data: dados, error: null });
          },
        };
        return q;
      },
    }));
  };

  it("texto e marca chegam juntos, cada um na sua obra", async () => {
    paginando(
      [
        { id: "o1", user_id: "u1" },
        { id: "o2", user_id: "u1" },
      ],
      [
        { obra_id: "o1", texto: "publicada", publica: true },
        { obra_id: "o2", texto: "minha", publica: false },
      ]
    );
    const obras = await listarObras("u1");
    expect(obras.find((o) => o.id === "o1").notes_publica).toBe(true);
    expect(obras.find((o) => o.id === "o2").notes_publica).toBe(false);
  });

  it("obra sem anotação fica com marca falsa, e não indefinida", async () => {
    paginando([{ id: "o9", user_id: "u1" }], []);
    const obras = await listarObras("u1");
    expect(obras[0].notes).toBeNull();
    expect(obras[0].notes_publica).toBe(false);
  });
});
