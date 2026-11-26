import { DatabaseSync } from "node:sqlite";

import {
  SESSAO_ANTIGA_MS,
  SESSAO_DESCARTAVEL_MS,
  aplicar,
  criarSessaoLeitura,
  criarTimer,
  maquinaVazia,
  pausarTimer,
  type Sessao,
} from "@/nucleo/sessaoLeitura";
import { planoDeAvisos, type Aviso, type PortaDeAvisos } from "@/recursos/sessao/avisos";
import { criarControleDaSessao } from "@/recursos/sessao/controle";
import { PREFERENCIAS_PADRAO, criarRepositorioDaSessao } from "@/recursos/sessao/repositorio";
import type { BancoLocal } from "@/sync/fila";

function bancoDeTeste(): BancoLocal & { fechar(): void } {
  const db = new DatabaseSync(":memory:");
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
      return tarefa();
    },
    fechar: () => db.close(),
  };
}

const ANA = "ana";
const MIN = 60_000;

describe("a sessão guardada no aparelho", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let repo: ReturnType<typeof criarRepositorioDaSessao>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    repo = criarRepositorioDaSessao(banco);
    await repo.preparar();
  });

  afterEach(() => banco.fechar());

  const comLimite = (minutos: number, inicio: number): Sessao => ({
    ...criarSessaoLeitura("obra-1", inicio, ANA),
    limiteLeitura: criarTimer(minutos, inicio)!,
  });

  it("sem sessão, volta nada", async () => {
    expect(await repo.ler(ANA, 0)).toEqual({ sessao: null, antiga: false });
  });

  it("depois de o app morrer, o tempo continua certo — é derivado do instante", async () => {
    await repo.gravar(ANA, comLimite(25, 0));
    const { sessao } = await repo.ler(ANA, 10 * MIN);
    expect(sessao?.limiteLeitura.endsAt).toBe(25 * MIN);
  });

  it("o que venceu com o app fechado volta finalizado", async () => {
    await repo.gravar(ANA, comLimite(25, 0));
    const { sessao } = await repo.ler(ANA, 30 * MIN);
    expect(sessao?.limiteLeitura.estado).toBe("finalizado");
  });

  it("pausado continua pausado com o mesmo restante, horas depois", async () => {
    const s = comLimite(25, 0);
    await repo.gravar(ANA, {
      ...s,
      estado: "pausado",
      limiteLeitura: pausarTimer(s.limiteLeitura, 5 * MIN),
    });
    const { sessao } = await repo.ler(ANA, 5 * 60 * MIN);
    expect(sessao?.limiteLeitura.restantePausadoMs).toBe(20 * MIN);
  });

  it("com mais de 24 h volta perguntando", async () => {
    await repo.gravar(ANA, comLimite(25, 0));
    expect((await repo.ler(ANA, SESSAO_ANTIGA_MS + 1)).antiga).toBe(true);
  });

  it("com mais de 7 dias some — e a linha é apagada", async () => {
    await repo.gravar(ANA, comLimite(25, 0));
    expect((await repo.ler(ANA, SESSAO_DESCARTAVEL_MS + 1)).sessao).toBe(null);
    expect(await banco.todas("select * from sessao_leitura")).toEqual([]);
  });

  it("JSON quebrado não derruba nada: some, e a linha é apagada", async () => {
    await banco.executar("insert into sessao_leitura (user_id, dados) values (?, ?)", [
      ANA,
      "{quebrado",
    ]);
    expect((await repo.ler(ANA, 0)).sessao).toBe(null);
    expect(await banco.todas("select * from sessao_leitura")).toEqual([]);
  });

  it("encerrar apaga a linha", async () => {
    await repo.gravar(ANA, comLimite(25, 0));
    await repo.gravar(ANA, null);
    expect((await repo.ler(ANA, 0)).sessao).toBe(null);
  });

  it("a sessão é por conta", async () => {
    await repo.gravar(ANA, comLimite(25, 0));
    expect((await repo.ler("bruno", MIN)).sessao).toBe(null);
  });

  it("o que a máquina grava é o que a leitura devolve", async () => {
    let m = aplicar(maquinaVazia(), { tipo: "abrirFoco" }, 0, ANA).maquina;
    m = aplicar(m, { tipo: "iniciarLimiteLeitura", minutos: 25 }, 1_000, ANA).maquina;
    await repo.gravar(ANA, m.sessao);
    expect((await repo.ler(ANA, 2_000)).sessao).toEqual(m.sessao);
  });
});

describe("as preferências do aparelho", () => {
  it("começam no padrão — som desligado, como na web — e lembram a escolha", async () => {
    const banco = bancoDeTeste();
    const repo = criarRepositorioDaSessao(banco);
    await repo.preparar();
    expect(await repo.preferencias()).toEqual(PREFERENCIAS_PADRAO);
    expect(PREFERENCIAS_PADRAO.som).toBe(false);

    await repo.mudarPreferencia("som", true);
    await repo.mudarPreferencia("telaAcesa", true);
    expect(await repo.preferencias()).toEqual({ som: true, vibrar: true, telaAcesa: true });
    banco.fechar();
  });
});

describe("o plano de avisos", () => {
  const sessao = (extra: Partial<Sessao> = {}): Sessao => ({
    ...criarSessaoLeitura("obra-1", 0, ANA),
    ...extra,
  });

  it("sem sessão, nenhum aviso", () => {
    expect(planoDeAvisos(null, 0, null)).toEqual([]);
  });

  it("o limite em andamento avisa no instante em que termina", () => {
    const plano = planoDeAvisos(sessao({ limiteLeitura: criarTimer(25, 0)! }), MIN, "Berserk");
    expect(plano).toEqual([
      expect.objectContaining({
        id: "sessao-leitura",
        quando: 25 * MIN,
        titulo: "Tempo de leitura: Berserk",
      }),
    ]);
  });

  it("pausado não avisa — o aviso agendado tem de sumir", () => {
    const limite = pausarTimer(criarTimer(25, 0)!, MIN);
    expect(
      planoDeAvisos(sessao({ estado: "pausado", limiteLeitura: limite }), 2 * MIN, null)
    ).toEqual([]);
  });

  it("o que já passou não é agendado", () => {
    expect(planoDeAvisos(sessao({ limiteLeitura: criarTimer(1, 0)! }), 2 * MIN, null)).toEqual([]);
  });

  it("a pausa tem o próprio aviso, com o texto da web", () => {
    const plano = planoDeAvisos(
      sessao({ estado: "intervalo", cronometroPausa: criarTimer(5, 0)! }),
      0,
      null
    );
    expect(plano.map((a) => [a.id, a.quando, a.corpo])).toEqual([
      ["sessao-pausa", 5 * MIN, "A pausa terminou — volte quando estiver pronto."],
    ]);
  });

  it("+5 min empurra o aviso para mais tarde", () => {
    let m = aplicar(maquinaVazia(), { tipo: "abrirFoco" }, 0, ANA).maquina;
    m = aplicar(m, { tipo: "iniciarLimiteLeitura", minutos: 25 }, 0, ANA).maquina;
    m = aplicar(m, { tipo: "acrescentarLimiteLeitura", minutos: 5 }, MIN, ANA).maquina;
    expect(planoDeAvisos(m.sessao, MIN, null)[0]?.quando).toBe(30 * MIN);
  });
});

// ---------- o controle: a sessão inteira, sem tela ----------
// O critério de aceite do prompt é "timer correto após bloquear a tela 30
// min, após kill e após reiniciar o aparelho". Bloquear e matar são a
// mesma coisa para este código: nada roda, e o que importa é o que ficou
// no SQLite. Um controle NOVO lendo o mesmo banco é a reabertura.
describe("o controle da sessão", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let repo: ReturnType<typeof criarRepositorioDaSessao>;
  let relogio: number;
  let chamadas: { plano: Aviso[]; comSom: boolean }[];
  let pedidos: number;
  let somLigado: boolean;

  const avisos: PortaDeAvisos = {
    async garantirPermissao() {
      pedidos += 1;
      return true;
    },
    async aplicar(plano, comSom) {
      chamadas.push({ plano: [...plano], comSom });
    },
  };

  const novoControle = () =>
    criarControleDaSessao({
      repo,
      avisos,
      usuarioId: ANA,
      agora: () => relogio,
      nomeDaObra: () => "Berserk",
      comSom: () => somLigado,
    });

  beforeEach(async () => {
    banco = bancoDeTeste();
    repo = criarRepositorioDaSessao(banco);
    await repo.preparar();
    relogio = 0;
    chamadas = [];
    pedidos = 0;
    somLigado = false;
  });

  afterEach(() => banco.fechar());

  it("a permissão é pedida no primeiro cronômetro, e uma vez só", async () => {
    const c = novoControle();
    await c.carregar();
    await c.despachar({ tipo: "abrirFoco" });
    expect(pedidos).toBe(0);

    await c.despachar({ tipo: "iniciarLimiteLeitura", minutos: 25 });
    await c.despachar({ tipo: "iniciarCronometroPausa", minutos: 5 });
    expect(pedidos).toBe(1);
  });

  it("começar agenda o aviso no fim; pausar o retira", async () => {
    const c = novoControle();
    await c.carregar();
    await c.despachar({ tipo: "abrirFoco" });
    await c.despachar({ tipo: "iniciarLimiteLeitura", minutos: 25 });
    expect(chamadas.at(-1)?.plano.map((a) => a.quando)).toEqual([25 * MIN]);

    relogio = 5 * MIN;
    await c.despachar({ tipo: "alternarPausaSessao" });
    expect(chamadas.at(-1)?.plano).toEqual([]);
  });

  it("o tique que não muda nada não grava nem reagenda", async () => {
    const c = novoControle();
    await c.carregar();
    await c.despachar({ tipo: "abrirFoco" });
    await c.despachar({ tipo: "iniciarLimiteLeitura", minutos: 25 });
    const antes = chamadas.length;
    for (let s = 1; s <= 60; s += 1) {
      relogio = s * 1000;
      await c.despachar({ tipo: "reconciliarCronometrosSessao" });
    }
    expect(chamadas.length).toBe(antes);
  });

  it("depois de 30 min com o app morto, a reabertura mostra o tempo certo", async () => {
    const c = novoControle();
    await c.carregar();
    await c.despachar({ tipo: "abrirFoco" });
    await c.despachar({ tipo: "iniciarLimiteLeitura", minutos: 45 });

    relogio = 30 * MIN;
    const reaberto = novoControle();
    await reaberto.carregar();
    const limite = reaberto.maquina().sessao?.limiteLeitura;
    expect(limite?.estado).toBe("em_andamento");
    expect((limite?.endsAt ?? 0) - relogio).toBe(15 * MIN);
    // e o aviso, se o sistema o tivesse perdido, volta a ser agendado
    expect(chamadas.at(-1)?.plano.map((a) => a.quando)).toEqual([45 * MIN]);
  });

  // Igual à web: a validação da volta já reconcilia, então o cronômetro
  // que venceu com o app morto volta "finalizado" SEM aviso na tela. Quem
  // anunciou o fim foi a notificação do sistema, na hora certa.
  it("o que terminou com o app morto volta terminado, e o aviso do sistema sai do plano", async () => {
    const c = novoControle();
    await c.carregar();
    await c.despachar({ tipo: "abrirFoco" });
    await c.despachar({ tipo: "iniciarLimiteLeitura", minutos: 25 });

    relogio = 40 * MIN;
    const reaberto = novoControle();
    const passo = await reaberto.carregar();
    expect(passo.aviso).toBe(null);
    expect(reaberto.maquina().sessao?.limiteLeitura.estado).toBe("finalizado");
    expect(chamadas.at(-1)?.plano).toEqual([]);
  });

  it("a preferência de som chega ao aviso", async () => {
    somLigado = true;
    const c = novoControle();
    await c.carregar();
    await c.despachar({ tipo: "abrirFoco" });
    await c.despachar({ tipo: "iniciarLimiteLeitura", minutos: 25 });
    expect(chamadas.at(-1)?.comSom).toBe(true);
  });

  it("uma sessão de outro dono não é retomada", async () => {
    await repo.gravar(ANA, { ...criarSessaoLeitura(null, 0, "bruno") });
    const c = novoControle();
    await c.carregar();
    expect(c.maquina().sessao).toBe(null);
    expect((await repo.ler(ANA, 0)).sessao).toBe(null);
  });
});
