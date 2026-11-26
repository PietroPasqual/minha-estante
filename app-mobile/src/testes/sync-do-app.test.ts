import { DatabaseSync } from "node:sqlite";

import type { Resposta, Tabelas } from "@/dados/obras";
import { ehUuid } from "@/nucleo/ids";
import { ouvirEstante } from "@/recursos/estante/avisos";
import { esquecerDescidas } from "@/recursos/estante/descer";
import { criarRepositorio, type Repositorio } from "@/recursos/estante/repositorio";
import { contextoDoApp } from "@/sync/doApp";
import { criarFila, type BancoLocal, type Fila } from "@/sync/fila";
import type { Ambiente } from "@/sync/gatilhos";
import { criarSincronizador, type Sincronizador } from "@/sync/ligar";
import { geradorDeUuid, uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- o sincronizador do app inteiro, contra um servidor que recusa ----------
// Os testes de cada peça usavam um dublê que aceitava qualquer coisa: id
// "id-1", `user_id: ""`, um select sem dono. O Postgres recusa os três, e
// por isso quatro defeitos chegaram até aqui sem nenhum teste vermelho —
// a leitura com id que não é UUID (22P02), o dono congelado na montagem,
// o remapeamento que ninguém chamava, e uma descida que traria a estante
// dos amigos. Este servidor de mentira recusa o que o banco recusaria, e o
// sincronizador é montado pelo MESMO `contextoDoApp` que o app usa.

function bancoDeTeste(): BancoLocal & { fechar(): void } {
  const db = new DatabaseSync(":memory:");
  let dentro = false;
  return {
    async executar(sql, params = []) {
      db.prepare(sql).run(...(params as never[]));
    },
    async primeira<T>(sql: string, params: readonly unknown[] = []) {
      return ((db.prepare(sql).get(...(params as never[])) as T) ?? null) as T | null;
    },
    async todas<T>(sql: string, params: readonly unknown[] = []) {
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    async transacao<T>(tarefa: () => Promise<T>) {
      if (dentro) return tarefa();
      dentro = true;
      db.exec("begin immediate");
      try {
        const r = await tarefa();
        db.exec("commit");
        return r;
      } catch (e) {
        db.exec("rollback");
        throw e;
      } finally {
        dentro = false;
      }
    },
    fechar: () => db.close(),
  };
}

const ANA = uuidDeTeste(9001);
const BRUNO = uuidDeTeste(9002);

type Linha = Record<string, unknown> & { id: string; user_id: string };
type Erro = { code: string; message: string };

const erro = (code: string, message: string): Erro => ({ code, message });

// ---------- o servidor de mentira ----------
// `sessao` é quem o Auth diz que está logado; `amigos` é o que a RLS de
// `obras` também entrega ("amigos podem ver obras"). `falharAtualizacao`
// simula a rede caindo no meio de uma subida.
function servidorDeMentira() {
  const obras = new Map<string, Linha>();
  const leituras = new Map<string, Linha>();
  // `obras_notas`: chave em `obra_id`, RLS só do dono (nem amigo lê), e
  // chave estrangeira para `obras` com cascade.
  const notas = new Map<string, Linha>();
  const estado = {
    sessao: ANA as string | null,
    amigos: new Set<string>(),
    falharAtualizacao: false,
    falharNota: false,
    paginasPedidas: [] as { userId: string; colunas: string }[],
  };
  let relogio = Date.parse("2026-09-30T12:00:00.000Z");
  const carimbo = () => new Date((relogio += 1000)).toISOString();
  const ok = <T>(data: T): Resposta<T> => ({ data, error: null });
  const nao = <T>(e: Erro): Resposta<T> => ({ data: null, error: e });

  const tabelas: Tabelas = {
    async inserir(tabela, linha, devolver) {
      if (!estado.sessao) return nao(erro("42501", "sem sessão"));
      if (!ehUuid(linha.user_id)) return nao(erro("22P02", "invalid input syntax for type uuid"));
      if (linha.user_id !== estado.sessao) return nao(erro("42501", "row-level security"));
      if (linha.id !== undefined && !ehUuid(linha.id)) {
        return nao(erro("22P02", "invalid input syntax for type uuid"));
      }
      const id = (linha.id as string | undefined) ?? uuidDeTeste(50_000 + obras.size);
      const destino = tabela === "obras" ? obras : leituras;
      if (destino.has(id)) return nao(erro("23505", "duplicate key"));
      if (tabela === "leituras" && !obras.has(linha.obra_id as string)) {
        return nao(erro("23503", "foreign key"));
      }
      destino.set(id, { ...linha, id, user_id: linha.user_id as string, updated_at: carimbo() });
      return ok(devolver ? { id } : null) as Resposta<Record<string, unknown>>;
    },
    async atualizar(_tabela, id, campos) {
      if (estado.falharAtualizacao) return nao(erro("", "Network request failed"));
      if (!ehUuid(id)) return nao(erro("22P02", "invalid input syntax for type uuid"));
      const atual = obras.get(id);
      // A RLS esconde a linha de outra conta: o update afeta zero linhas e
      // não dá erro, que é o que o PostgREST faz.
      if (atual && atual.user_id === estado.sessao) {
        obras.set(id, { ...atual, ...campos, updated_at: carimbo() });
      }
      return ok(null);
    },
    async apagar(_tabela, id) {
      if (!ehUuid(id)) return nao(erro("22P02", "invalid input syntax for type uuid"));
      const atual = obras.get(id);
      if (atual && atual.user_id === estado.sessao) {
        obras.delete(id);
        for (const [lid, l] of leituras) if (l.obra_id === id) leituras.delete(lid);
        notas.delete(id);
      }
      return ok(null);
    },
    async gravar(tabela, linha, conflito) {
      if (tabela !== "obras_notas" || conflito !== "obra_id") {
        return nao(erro("", "o teste só conhece o upsert da anotação"));
      }
      if (estado.falharNota) return nao(erro("", "Network request failed"));
      if (!estado.sessao || linha.user_id !== estado.sessao) {
        return nao(erro("42501", "row-level security"));
      }
      if (!obras.has(linha.obra_id as string)) return nao(erro("23503", "foreign key"));
      notas.set(linha.obra_id as string, {
        ...linha,
        id: linha.obra_id as string,
        user_id: linha.user_id as string,
      });
      return ok(null);
    },
    async apagarPor(tabela, coluna, valor) {
      if (tabela !== "obras_notas" || coluna !== "obra_id") {
        return nao(erro("", "o teste só conhece o apagar da anotação"));
      }
      if (estado.falharNota) return nao(erro("", "Network request failed"));
      const atual = notas.get(valor);
      if (atual && atual.user_id === estado.sessao) notas.delete(valor);
      return ok(null);
    },
    async desde() {
      return ok([]);
    },
    async uma() {
      return { data: null, error: null };
    },
    async pagina(tabela, colunas, userId, depoisDe, limite, chave = "id") {
      estado.paginasPedidas.push({ userId, colunas });
      if (colunas.includes("*")) return nao(erro("", "o teste proíbe select *"));
      if (tabela === "obras_notas") {
        if (chave !== "obra_id") return nao(erro("42703", "column obras_notas.id does not exist"));
        // A RLS de `obras_notas` é só do dono: amigo nenhum enxerga.
        const minhas = [...notas.values()]
          .filter((n) => n.user_id === estado.sessao && n.user_id === userId)
          .filter((n) => depoisDe === null || (n.obra_id as string) > depoisDe)
          .sort((a, b) => ((a.obra_id as string) < (b.obra_id as string) ? -1 : 1))
          .slice(0, Math.min(limite, 1000));
        const pedidas = colunas.split(",");
        return ok(minhas.map((n) => Object.fromEntries(pedidas.map((c) => [c, n[c] ?? null]))));
      }
      const visiveis = [...obras.values()]
        .filter((o) => o.user_id === estado.sessao || estado.amigos.has(o.user_id))
        .filter((o) => o.user_id === userId)
        .filter((o) => depoisDe === null || o.id > depoisDe)
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        // O Supabase corta em 1.000, mesmo pedindo mais.
        .slice(0, Math.min(limite, 1000));
      const pedidas = colunas.split(",");
      return ok(visiveis.map((o) => Object.fromEntries(pedidas.map((c) => [c, o[c] ?? null]))));
    },
  };

  // Uma obra criada "na web": direto no servidor, como o app web faria.
  const naWeb = (dono: string, n: number, extra: Record<string, unknown> = {}) => {
    const id = uuidDeTeste(n);
    obras.set(id, {
      id,
      user_id: dono,
      name: `obra ${n}`,
      chapter: 0,
      last_chapter: null,
      status: "lendo",
      tipo: "manga",
      cover_url: null,
      favorite: false,
      rating: null,
      tags: [],
      updated_at: carimbo(),
      ...extra,
    });
    return id;
  };

  // Uma anotação escrita "na web".
  const notaNaWeb = (dono: string, obraId: string, texto: string, publica = false) => {
    notas.set(obraId, { id: obraId, obra_id: obraId, user_id: dono, texto, publica });
  };

  return { tabelas, obras, leituras, notas, estado, naWeb, notaNaWeb };
}

describe("a sincronização do app, de ponta a ponta", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: Fila;
  let repo: Repositorio;
  let servidor: ReturnType<typeof servidorDeMentira>;
  let sessao: string | null;
  let sync: Sincronizador;

  const ambiente: Ambiente = { temRede: true, emPrimeiroPlano: true, temSessao: true };

  beforeEach(async () => {
    esquecerDescidas();
    banco = bancoDeTeste();
    fila = criarFila(banco, () => Date.now());
    repo = criarRepositorio(banco, fila, () => Date.now(), geradorDeUuid());
    await fila.preparar();
    await repo.preparar();
    servidor = servidorDeMentira();
    sessao = ANA;
    sync = criarSincronizador(
      contextoDoApp({
        fila,
        tabelas: servidor.tabelas,
        repo: async () => repo,
        userId: () => sessao,
        ambiente: () => ambiente,
        processo: "teste",
      })
    );
  });

  afterEach(() => banco.fechar());

  const nomes = async (dono = ANA) => (await repo.listar(dono)).map((o) => o.name).sort();

  describe("quem vem da web", () => {
    it("abre o app e a estante desce inteira, sem a dos amigos", async () => {
      servidor.naWeb(ANA, 1);
      servidor.naWeb(ANA, 2);
      servidor.naWeb(BRUNO, 3);
      servidor.estado.amigos.add(BRUNO);

      await sync.disparar("sessao-restaurada");

      expect(await nomes()).toEqual(["obra 1", "obra 2"]);
      expect(servidor.estado.paginasPedidas.every((p) => p.userId === ANA)).toBe(true);
    });

    it("uma estante maior que o corte de 1.000 do servidor desce inteira", async () => {
      for (let n = 1; n <= 1203; n += 1) servidor.naWeb(ANA, n);
      await sync.disparar("sessao-restaurada");
      expect(await repo.listar(ANA)).toHaveLength(1203);
    });

    it("a tela é avisada quando a estante muda", async () => {
      servidor.naWeb(ANA, 1);
      const avisos: string[] = [];
      const parar = ouvirEstante((dono) => avisos.push(dono));
      await sync.disparar("sessao-restaurada");
      parar();
      expect(avisos).toContain(ANA);
    });
  });

  describe("a obra criada no app (D1, D2 e D3)", () => {
    it("sobe com o próprio id, e a estante local troca o tmp_ pelo real", async () => {
      const criada = await repo.adicionar(ANA, { name: "Do celular" });
      await sync.disparar("manual");

      const real = criada.id.replace(/^tmp_/, "");
      expect(servidor.obras.get(real)?.name).toBe("Do celular");
      expect(await repo.porId(ANA, criada.id)).toBe(null);
      expect((await repo.porId(ANA, real))?.name).toBe("Do celular");
    });

    // A descida também cura o tmp_ (nucleo/conciliar.ts), e por isso o teste
    // acima passaria mesmo sem a subida avisar a estante. Aqui a descida está
    // dentro do espaçamento e não roda: quem troca o id é a subida.
    it("a troca de id vem da própria subida, sem esperar a descida", async () => {
      await sync.disparar("sessao-restaurada");
      const criada = await repo.adicionar(ANA, { name: "Sem descida" });
      sync.esquecerEspacamento();

      await sync.disparar("primeiro-plano");

      expect(sync.ultimoResultado()?.descida).toEqual({ feita: false, porque: "espacamento" });
      expect((await repo.porId(ANA, criada.id.replace(/^tmp_/, "")))?.name).toBe("Sem descida");
    });

    it("depois de subir, o +1 nela continua chegando ao servidor", async () => {
      const criada = await repo.adicionar(ANA, { name: "X", chapter: 3 });
      await sync.disparar("manual");
      const real = criada.id.replace(/^tmp_/, "");

      await repo.avancar(ANA, real);
      await sync.disparar("manual");

      expect(servidor.obras.get(real)?.chapter).toBe(4);
      expect(await fila.pendentesDe(ANA)).toEqual([]);
      const [leitura] = [...servidor.leituras.values()];
      expect(leitura?.obra_id).toBe(real);
      expect(ehUuid(leitura?.id)).toBe(true);
    });

    it("e apagá-la apaga no servidor, em vez de ser pulado como 'nunca existiu'", async () => {
      const criada = await repo.adicionar(ANA, { name: "X" });
      await sync.disparar("manual");
      const real = criada.id.replace(/^tmp_/, "");

      await repo.apagar(ANA, real);
      await sync.disparar("manual");

      expect(servidor.obras.has(real)).toBe(false);
    });

    it("um insert reenviado (a resposta se perdeu) não duplica a obra", async () => {
      await repo.adicionar(ANA, { name: "Uma só" });
      const insert = servidor.tabelas.inserir.bind(servidor.tabelas);
      let primeira = true;
      servidor.tabelas.inserir = async (t, l, d) => {
        const r = await insert(t, l, d);
        if (primeira && t === "obras") {
          primeira = false;
          return { data: null, error: { code: "", message: "Network request failed" } };
        }
        return r;
      };

      await sync.disparar("manual");
      await fila.soltarNoAr(ANA);
      await banco.executar("update fila set proxima_tentativa = null");
      await sync.disparar("manual");

      expect([...servidor.obras.values()].filter((o) => o.name === "Uma só")).toHaveLength(1);
      expect(await repo.listar(ANA)).toHaveLength(1);
    });
  });

  describe("o dono é o da sessão de agora (D4)", () => {
    it("o app abriu sem sessão e a pessoa entrou depois: a obra sobe com o dono certo", async () => {
      sessao = null;
      servidor.estado.sessao = null;
      await sync.disparar("primeiro-plano");

      sessao = ANA;
      servidor.estado.sessao = ANA;
      await repo.adicionar(ANA, { name: "Primeira" });
      await sync.disparar("manual");

      const [obra] = [...servidor.obras.values()];
      expect(obra?.user_id).toBe(ANA);
      expect((await fila.diagnostico(ANA)).quarentena).toBe(0);
    });

    it("depois de trocar de conta, a obra nova sobe com a conta nova", async () => {
      await sync.disparar("manual");
      sessao = BRUNO;
      servidor.estado.sessao = BRUNO;

      await repo.adicionar(BRUNO, { name: "Do Bruno" });
      await sync.disparar("manual");

      expect([...servidor.obras.values()].map((o) => o.user_id)).toEqual([BRUNO]);
    });
  });

  describe("o que mudou na web aparece no app", () => {
    it("uma edição na web substitui a cópia do aparelho", async () => {
      const id = servidor.naWeb(ANA, 1);
      await sync.disparar("sessao-restaurada");
      servidor.obras.set(id, { ...servidor.obras.get(id)!, name: "renomeada na web", chapter: 9 });

      await sync.disparar("manual");

      expect((await repo.porId(ANA, id))?.name).toBe("renomeada na web");
      expect((await repo.porId(ANA, id))?.chapter).toBe(9);
    });

    it("apagada na web, some do app — com as leituras dela", async () => {
      const id = servidor.naWeb(ANA, 1);
      await sync.disparar("sessao-restaurada");
      await repo.avancar(ANA, id);
      await sync.disparar("manual");
      expect(await repo.leituras.todasDaObra(ANA, id)).toHaveLength(1);

      servidor.obras.delete(id);
      await sync.disparar("manual");

      expect(await repo.porId(ANA, id)).toBe(null);
      const sobras = await banco.todas("select * from leituras where obra_id = ?", [id]);
      expect(sobras).toEqual([]);
    });

    it("um status que esta versão não conhece desce cru e aparece como Lendo", async () => {
      const id = servidor.naWeb(ANA, 1, { status: "abandonado" });
      await sync.disparar("sessao-restaurada");

      expect((await repo.porId(ANA, id))?.status).toBe("lendo");
      const linha = await banco.primeira<{ status: string }>(
        "select status from obras where id = ?",
        [id]
      );
      expect(linha?.status).toBe("abandonado");
    });
  });

  // ---------- pasta, lote e volumes (Passo 9d, ADR 0030) ----------
  describe("pasta, lote e volumes", () => {
    it("o mapa de volumes e a temporada da web descem para o aparelho", async () => {
      const id = servidor.naWeb(ANA, 1, {
        volumes: [
          { v: 2, de: 5, ate: 10 },
          { v: 1, de: 1, ate: 4 },
        ],
        temporada: 3,
      });
      await sync.disparar("sessao-restaurada");
      expect(await repo.porId(ANA, id)).toMatchObject({
        volumes: [
          { v: 1, de: 1, ate: 4 },
          { v: 2, de: 5, ate: 10 },
        ],
        temporada: 3,
      });
    });

    it("a pasta e o lote sobem como colunas de obras", async () => {
      const a = servidor.naWeb(ANA, 1);
      const b = servidor.naWeb(ANA, 2);
      await sync.disparar("sessao-restaurada");
      await repo.mudarCampos(ANA, a, { serie: "Fate" });
      await repo.mudarEmLote(ANA, [a, b], { favorite: true });
      await sync.disparar("manual");

      expect(servidor.obras.get(a)).toMatchObject({ serie: "Fate", favorite: true });
      expect(servidor.obras.get(b)).toMatchObject({ favorite: true });
      expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    });
  });

  describe("a descida não desfaz o que ainda não subiu", () => {
    it("com a subida falhando, a alteração do aparelho continua na tela", async () => {
      const id = servidor.naWeb(ANA, 1, { chapter: 5 });
      await sync.disparar("sessao-restaurada");

      servidor.estado.falharAtualizacao = true;
      await repo.mudarCampos(ANA, id, { chapter: 42 });
      await sync.disparar("manual");

      expect(servidor.obras.get(id)?.chapter).toBe(5);
      expect((await repo.porId(ANA, id))?.chapter).toBe(42);
      expect(await fila.pendentesDe(ANA)).toHaveLength(1);
    });

    it("e quando ela sobe, a próxima descida já traz o servidor com ela", async () => {
      const id = servidor.naWeb(ANA, 1, { chapter: 5 });
      await sync.disparar("sessao-restaurada");
      await repo.mudarCampos(ANA, id, { chapter: 42 });

      await sync.disparar("manual");

      expect(servidor.obras.get(id)?.chapter).toBe(42);
      expect((await repo.porId(ANA, id))?.chapter).toBe(42);
    });
  });

  describe("o diagnóstico conta a descida", () => {
    it("o resultado diz quantas desceram", async () => {
      servidor.naWeb(ANA, 1);
      servidor.naWeb(ANA, 2);
      await sync.disparar("sessao-restaurada");
      expect(sync.ultimoResultado()?.descida).toEqual({
        feita: true,
        recebidas: 2,
        gravadas: 2,
        apagadas: 0,
        remapeadas: 0,
      });
    });

    it("dentro do espaçamento, o primeiro plano não desce de novo", async () => {
      await sync.disparar("sessao-restaurada");
      sync.esquecerEspacamento();
      await sync.disparar("primeiro-plano");
      expect(sync.ultimoResultado()?.descida).toEqual({ feita: false, porque: "espacamento" });
    });

    it("uma descida que falha não derruba a subida nem o sincronizador", async () => {
      await repo.adicionar(ANA, { name: "Sobe mesmo assim" });
      servidor.tabelas.pagina = async () => ({
        data: null,
        error: { code: "57014", message: "timeout" },
      });

      const d = await sync.disparar("manual");

      expect(d.feito).toBe(true);
      expect(sync.ultimoResultado()?.descida).toEqual({ feita: false, porque: "erro" });
      expect(servidor.obras.size).toBe(1);
    });
  });

  // ---------- a anotação privada, de ponta a ponta (Passo 9c, ADR 0029) ----------
  describe("a anotação privada", () => {
    it("escrita offline numa obra nova sobe para obras_notas com o id real", async () => {
      const criada = await repo.adicionar(ANA, { name: "Do celular" });
      await repo.mudarNota(ANA, criada.id, "  lida no ônibus  ", true);
      await sync.disparar("manual");

      const real = criada.id.replace(/^tmp_/, "");
      expect(servidor.notas.get(real)).toMatchObject({
        obra_id: real,
        user_id: ANA,
        texto: "lida no ônibus",
        publica: true,
      });
      expect(await repo.porId(ANA, real)).toMatchObject({
        nota: "lida no ônibus",
        notaPublica: true,
      });
    });

    it("apagar o texto apaga a linha no servidor", async () => {
      const criada = await repo.adicionar(ANA, { name: "X" });
      await repo.mudarNota(ANA, criada.id, "rascunho", true);
      await sync.disparar("manual");
      const real = criada.id.replace(/^tmp_/, "");
      expect(servidor.notas.has(real)).toBe(true);

      await repo.mudarNota(ANA, real, "   ", true);
      await sync.disparar("manual");
      expect(servidor.notas.has(real)).toBe(false);
      expect(await repo.porId(ANA, real)).toMatchObject({ nota: null, notaPublica: false });
    });

    it("a escrita na web desce, com a marca", async () => {
      const id = servidor.naWeb(ANA, 1);
      servidor.notaNaWeb(ANA, id, "da web", true);
      await sync.disparar("sessao-restaurada");
      expect(await repo.porId(ANA, id)).toMatchObject({ nota: "da web", notaPublica: true });
    });

    it("editada na web depois, a descida seguinte traz o texto novo e a marca nova", async () => {
      const id = servidor.naWeb(ANA, 1);
      servidor.notaNaWeb(ANA, id, "primeira", true);
      await sync.disparar("sessao-restaurada");
      servidor.notaNaWeb(ANA, id, "segunda", false);
      await sync.disparar("manual");
      expect(await repo.porId(ANA, id)).toMatchObject({ nota: "segunda", notaPublica: false });
    });

    it("a anotação do amigo nunca desce — nem a obra dele", async () => {
      const dele = servidor.naWeb(BRUNO, 7);
      servidor.notaNaWeb(BRUNO, dele, "privada do Bruno");
      servidor.estado.amigos.add(BRUNO);
      await sync.disparar("sessao-restaurada");
      expect(await repo.todas(ANA)).toEqual([]);
      expect(servidor.estado.paginasPedidas.every((p) => p.userId === ANA)).toBe(true);
    });

    // A edição local que ainda não subiu é protegida pela fila: a descida
    // não a troca pelo texto antigo do servidor.
    it("o texto escrito no aparelho e ainda não enviado não é desfeito pela descida", async () => {
      const id = servidor.naWeb(ANA, 1);
      servidor.notaNaWeb(ANA, id, "antigo");
      await sync.disparar("sessao-restaurada");
      await repo.mudarNota(ANA, id, "novo", false);

      servidor.estado.falharNota = true;
      await sync.disparar("manual");
      expect((await repo.porId(ANA, id))?.nota).toBe("novo");
      expect(servidor.notas.get(id)?.texto).toBe("antigo");
    });

    // A obra subiu, a nota falhou: a operação fica na fila COM o texto,
    // para a próxima rodada (o 23505 do insert repetido vira "segue para a
    // nota" — ver obras.test.ts).
    it("se a nota falha depois do insert, a operação fica na fila com o texto", async () => {
      const criada = await repo.adicionar(ANA, { name: "Nova" });
      await repo.mudarNota(ANA, criada.id, "não se perde", false);
      servidor.estado.falharNota = true;
      await sync.disparar("manual");

      const real = criada.id.replace(/^tmp_/, "");
      expect(servidor.obras.has(real)).toBe(true);
      expect(servidor.notas.has(real)).toBe(false);
      const pendentes = await fila.pendentesDe(ANA);
      expect(pendentes).toHaveLength(1);
      expect(pendentes[0]?.campos).toMatchObject({ notes: "não se perde" });
    });
  });
});
