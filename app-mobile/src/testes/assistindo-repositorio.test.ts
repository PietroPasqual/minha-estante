import type { EpisodioVisto } from "@/nucleo/episodioAssistido";
import {
  criarRepositorioDeAssistindo,
  TTL_PROGRESSO_MS,
  TTL_VISTOS_RESOLVIDOS_MS,
} from "@/recursos/assistindo/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

const ANA = "ana";
const AGORA = Date.parse("2026-12-07T12:00:00.000Z");

const VISTO_EP: EpisodioVisto = {
  streaming: "disney",
  tipo: "episodio",
  filme: null,
  serie: "Cavaleiro da Lua",
  temporada: 1,
  episodio: 2,
  tituloDoEpisodio: "Invoque o Traje",
  idNoStreaming: null,
  duracaoMs: 3_000_000,
  assistidoMs: 2_500_000,
  contadoEm: AGORA,
};

describe("repositorio de assistindo (SQLite)", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let relogio: number;
  let seq: number;

  beforeEach(() => {
    banco = bancoDeTeste();
    relogio = AGORA;
    seq = 0;
  });

  afterEach(() => banco.fechar());

  function montar() {
    return criarRepositorioDeAssistindo(
      banco,
      () => relogio,
      () => uuidDeTeste((seq += 1))
    );
  }

  it("persiste progresso acumulado e limpa registros com mais de 48h", async () => {
    const repo = montar();
    await repo.preparar();

    await repo.salvarProgresso(
      "netflix||1|1|Piloto",
      600_000,
      false,
      relogio - TTL_PROGRESSO_MS - 1
    );
    await repo.salvarProgresso(
      "disney|Cavaleiro da Lua|1|2|Invoque o Traje",
      900_000,
      false,
      relogio
    );
    await repo.salvarProgresso(
      "disney|Cavaleiro da Lua|1|2|Invoque o Traje",
      400_000,
      true,
      relogio
    );

    await repo.limparAntigos(relogio);
    const lidos = await repo.lerProgressos(relogio);

    expect(lidos.has("netflix||1|1|Piloto")).toBe(false);
    expect(lidos.get("disney|Cavaleiro da Lua|1|2|Invoque o Traje")).toEqual({
      assistidoMs: 900_000,
      contado: true,
    });
  });

  it("fila de vistos evita duplicatas, marca/reabre/dispensa e limpa resolvidos > 7 dias", async () => {
    const repo = montar();
    await repo.preparar();

    const v1 = await repo.registrarVisto(ANA, VISTO_EP, relogio);
    const v1Duplicado = await repo.registrarVisto(ANA, VISTO_EP, relogio + 5_000);
    expect(v1Duplicado.id).toBe(v1.id);

    await repo.marcarVisto(ANA, v1.id, "obra-1");
    expect(await repo.listarVistos(ANA)).toMatchObject([
      { id: v1.id, status: "marcado", obraIdMarcada: "obra-1" },
    ]);

    await repo.reabrirVisto(ANA, v1.id);
    expect(await repo.listarVistos(ANA)).toMatchObject([
      { id: v1.id, status: "pendente", obraIdMarcada: null },
    ]);

    const vAntigoMarcado = await repo.registrarVisto(
      ANA,
      { ...VISTO_EP, episodio: 1, tituloDoEpisodio: "Ep 1" },
      relogio - TTL_VISTOS_RESOLVIDOS_MS - 1_000
    );
    await repo.marcarVisto(ANA, vAntigoMarcado.id, "obra-1");

    const vDispensado = await repo.registrarVisto(
      ANA,
      { ...VISTO_EP, episodio: 3, tituloDoEpisodio: "Ep 3" },
      relogio
    );
    await repo.dispensarVisto(ANA, vDispensado.id);

    await repo.limparAntigos(relogio);
    const finais = await repo.listarVistos(ANA);
    expect(finais.map((v) => v.id)).toEqual([v1.id]);
  });

  it("tira da lista os já marcados (um grupo ou todos) sem tocar nos pendentes nem em outra conta", async () => {
    const repo = montar();
    await repo.preparar();

    const m1 = await repo.registrarVisto(ANA, { ...VISTO_EP, episodio: 1 }, relogio);
    const m2 = await repo.registrarVisto(ANA, { ...VISTO_EP, episodio: 2 }, relogio);
    const m3 = await repo.registrarVisto(ANA, { ...VISTO_EP, episodio: 3 }, relogio);
    const pendente = await repo.registrarVisto(ANA, { ...VISTO_EP, episodio: 4 }, relogio);
    const doBeto = await repo.registrarVisto("beto", { ...VISTO_EP, episodio: 1 }, relogio);
    for (const v of [m1, m2, m3]) await repo.marcarVisto(ANA, v.id, "obra-1");
    await repo.marcarVisto("beto", doBeto.id, "obra-b");

    await repo.dispensarVistos(ANA, [m1.id, m2.id]);
    await repo.dispensarVistos(ANA, []);
    expect((await repo.listarVistos(ANA)).map((v) => v.id).sort()).toEqual(
      [m3.id, pendente.id].sort()
    );

    await repo.dispensarMarcados(ANA);
    expect((await repo.listarVistos(ANA)).map((v) => v.id)).toEqual([pendente.id]);
    expect((await repo.listarVistos("beto")).map((v) => v.id)).toEqual([doBeto.id]);
  });

  it("salva e atualiza vínculos por conta, streaming e chave remota", async () => {
    const repo = montar();
    await repo.preparar();

    await repo.salvarVinculo(
      ANA,
      { streaming: "crunchyroll", chaveRemota: "id:GE1", obraId: "o1", temporada: null },
      relogio
    );
    await repo.salvarVinculo(
      ANA,
      { streaming: "crunchyroll", chaveRemota: "id:GE1", obraId: "o2", temporada: 1 },
      relogio + 1_000
    );

    expect(await repo.listarVinculos(ANA)).toEqual([
      {
        streaming: "crunchyroll",
        chaveRemota: "id:GE1",
        obraId: "o2",
        temporada: 1,
        episodio: null,
        atualizadoEm: relogio + 1_000,
      },
    ]);
  });

  it("marcação automática vem ligada por padrão e persiste alterações por conta", async () => {
    const repo = montar();
    await repo.preparar();

    expect(await repo.lerMarcarAutomatico(ANA)).toBe(true);
    await repo.salvarMarcarAutomatico(ANA, false, relogio);
    expect(await repo.lerMarcarAutomatico(ANA)).toBe(false);
    await repo.salvarMarcarAutomatico(ANA, true, relogio + 1_000);
    expect(await repo.lerMarcarAutomatico(ANA)).toBe(true);
  });
});
