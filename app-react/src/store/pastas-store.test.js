import { beforeEach, describe, expect, it, vi } from "vitest";

const servico = vi.hoisted(() => ({
  listarColecoes: vi.fn(),
  garantirPastas: vi.fn(),
  definirVisibilidadeColecao: vi.fn(),
  removerColecao: vi.fn(),
  apagarEventosDaLista: vi.fn(),
  pastasEmUso: vi.fn(),
  tirarObrasDaPasta: vi.fn(),
  renomearColecao: vi.fn(),
  moverObrasDePasta: vi.fn(),
}));
vi.mock("../services/colecaoService", () => servico);
import { criarColecoesSlice } from "./colecoesSlice";
import { CONFIRMADO, PENDENTE, RECUSADO } from "../lib/resultado-gravacao";

let estado;
const pasta = (nome, visibilidade = "privada") => ({
  nome,
  visibilidade,
  share_id: "token-" + nome,
});
const adiada = () => {
  let resolver;
  const promessa = new Promise((r) => {
    resolver = r;
  });
  return { promessa, resolver };
};

beforeEach(() => {
  vi.clearAllMocks();
  servico.listarColecoes.mockResolvedValue([]);
  servico.garantirPastas.mockImplementation(async (_user, nomes) =>
    nomes.map((nome) => pasta(nome))
  );
  // por padrão o servidor ainda tem obras em todas as pastas perguntadas
  servico.pastasEmUso.mockImplementation(async (_user, nomes) => new Set(nomes));
  estado = {
    user: { id: "u1" },
    versaoDaSessao: 1,
    obras: [],
    mostrarToast: vi.fn(),
    publicarNoFeed: vi.fn(),
    ...criarColecoesSlice(
      (campos) => Object.assign(estado, campos),
      () => estado
    ),
  };
});

describe("pastas independentes das obras", () => {
  it("uma pasta legada criada em outra aba conserva a publicação", async () => {
    estado.obras = [{ serie: "A" }];
    servico.listarColecoes.mockResolvedValueOnce([]).mockResolvedValueOnce([pasta("A", "link")]);
    servico.garantirPastas.mockResolvedValueOnce([]);
    expect(await estado.carregarPastas(true)).toBe(true);
    expect(estado.colecoes).toEqual([pasta("A", "link")]);
  });

  it("incorpora pastas que chegam por importação durante a gravação", async () => {
    estado.obras = [{ serie: "A" }];
    const gravacao = adiada();
    servico.garantirPastas.mockReturnValueOnce(gravacao.promessa);
    const carga = estado.carregarPastas(true);
    await vi.waitFor(() => expect(servico.garantirPastas).toHaveBeenCalledTimes(1));
    estado.obras.push({ serie: "B" });
    gravacao.resolver([pasta("A")]);
    expect(await carga).toBe(true);
    expect(estado.colecoes).toEqual([pasta("B"), pasta("A")]);
  });

  it("uma consulta que falha conserva as pastas já carregadas", async () => {
    estado.colecoes = [pasta("A")];
    servico.listarColecoes.mockRejectedValueOnce(new Error("offline"));
    expect(await estado.carregarPastas(true)).toBe(false);
    expect(estado.colecoes).toEqual([pasta("A")]);
  });

  it("a incorporação não inicia gravações após mudar de conta", async () => {
    estado.obras = [{ serie: "A" }];
    const consulta = adiada();
    servico.listarColecoes.mockReturnValue(consulta.promessa);
    const carga = estado.carregarPastas(true);
    Object.assign(estado, { user: { id: "u2" }, versaoDaSessao: 2, colecoes: [] });
    consulta.resolver([]);
    expect(await carga).toBe(false);
    expect(servico.garantirPastas).not.toHaveBeenCalled();
  });

  it("incorpora as pastas antigas e mantém publicação, token e pastas vazias", async () => {
    const publicada = pasta("Compartilhada", "link");
    servico.listarColecoes.mockResolvedValue([publicada, pasta("Vazia")]);
    estado.obras = [
      { serie: "Compartilhada" },
      { serie: " Antiga " },
      { serie: " Antiga " },
      { serie: "Arquivo", tags: ["_arquivada"] },
    ];
    expect(await estado.carregarPastas(true)).toBe(true);
    expect(servico.garantirPastas).toHaveBeenCalledWith("u1", [" Antiga ", "Arquivo"]);
    expect(estado.colecoes).toContainEqual(publicada);
    expect(estado.colecoes).toContainEqual(pasta("Vazia"));
    expect(estado.colecoes).toHaveLength(4);
    estado.obras = [];
    await estado.carregarPastas();
    expect(estado.colecoes).toHaveLength(4);
    expect(servico.garantirPastas).toHaveBeenCalledTimes(1);
  });

  it("preserva a pasta mesmo se a última obra sair durante a carga", async () => {
    const consulta = adiada();
    servico.listarColecoes.mockReturnValue(consulta.promessa);
    estado.obras = [{ serie: "Antiga" }];
    const carga = estado.carregarPastas(true);
    estado.obras = [];
    consulta.resolver([]);
    await carga;
    expect(estado.colecoes).toContainEqual(pasta("Antiga"));
  });

  // Revisão do PR #348: o celular com a estante de ontem no cache ainda
  // tem as obras na pasta que o PC excluiu, e a trazia de volta.
  it("um nome que só as obras do aparelho têm não vira pasta", async () => {
    estado.obras = [{ serie: "Excluída no PC" }, { serie: "Antiga" }];
    servico.pastasEmUso.mockResolvedValue(new Set(["Antiga"]));
    expect(await estado.carregarPastas(true)).toBe(true);
    expect(servico.pastasEmUso).toHaveBeenCalledWith("u1", ["Antiga", "Excluída no PC"]);
    expect(servico.garantirPastas).toHaveBeenCalledTimes(1);
    expect(servico.garantirPastas).toHaveBeenCalledWith("u1", ["Antiga"]);
    expect(estado.colecoes).toEqual([pasta("Antiga")]);
  });

  // Revisão das correções: a estante chama a carga a cada mudança nas
  // obras, e o nome velho era perguntado de novo toda vez.
  it("um nome que o servidor já recusou não é perguntado de novo logo em seguida", async () => {
    estado.obras = [{ serie: "Velha" }];
    servico.pastasEmUso.mockResolvedValue(new Set());
    await estado.carregarPastas(true);
    await estado.carregarPastas();
    await estado.carregarPastas();
    expect(servico.pastasEmUso).toHaveBeenCalledTimes(1);
  });

  it("sem nenhum nome em uso no servidor, a carga termina sem gravar", async () => {
    estado.obras = [{ serie: "Velha" }];
    servico.pastasEmUso.mockResolvedValue(new Set());
    expect(await estado.carregarPastas(true)).toBe(true);
    expect(servico.pastasEmUso).toHaveBeenCalledTimes(1);
    expect(servico.garantirPastas).not.toHaveBeenCalled();
  });

  it("cria uma pasta privada sem criar ou alterar obras", async () => {
    await estado.carregarPastas(true);
    expect(await estado.criarPasta("  Nova  ")).toEqual({ nome: "Nova" });
    expect(servico.garantirPastas).toHaveBeenCalledWith("u1", ["Nova"]);
    expect(estado.colecoes).toContainEqual(pasta("Nova"));
    expect(estado.obras).toEqual([]);
    expect(estado.publicarNoFeed).not.toHaveBeenCalled();
  });

  it("recusa nome vazio e duplicado", async () => {
    expect((await estado.criarPasta(" ")).erro).toMatch(/nome/);
    servico.listarColecoes.mockResolvedValue([pasta("A")]);
    await estado.carregarPastas(true);
    expect((await estado.criarPasta("A")).erro).toMatch(/Já existe/);
    expect(servico.garantirPastas).not.toHaveBeenCalled();
  });

  it("uma falha não inventa uma pasta e permite tentar novamente", async () => {
    await estado.carregarPastas(true);
    servico.garantirPastas.mockRejectedValueOnce(new Error("offline"));
    expect((await estado.criarPasta("A")).erro).toMatch(/Não foi possível criar/);
    expect(estado.colecoes).toEqual([]);
    expect(estado.colecaoOcupada.size).toBe(0);
    expect(await estado.criarPasta("A")).toEqual({ nome: "A" });
  });

  it("duas telas compartilham a incorporação em voo", async () => {
    const consulta = adiada();
    servico.listarColecoes.mockReturnValue(consulta.promessa);
    const a = estado.carregarPastas(true);
    const b = estado.carregarPastas(true);
    expect(a).toBe(b);
    consulta.resolver([]);
    await a;
    expect(servico.listarColecoes).toHaveBeenCalledTimes(1);
  });

  it("a criação da sessão antiga não entra na conta nova", async () => {
    await estado.carregarPastas(true);
    const gravacao = adiada();
    servico.garantirPastas.mockReturnValue(gravacao.promessa);
    const criada = estado.criarPasta("A");
    await vi.waitFor(() => expect(servico.garantirPastas).toHaveBeenCalled());
    Object.assign(estado, {
      user: { id: "u2" },
      versaoDaSessao: 2,
      colecoes: [pasta("Outra")],
      colecaoOcupada: new Set(["A"]),
    });
    gravacao.resolver([pasta("A")]);
    expect((await criada).erro).toMatch(/sessão/);
    expect(estado.colecoes).toEqual([pasta("Outra")]);
    expect(estado.colecaoOcupada.has("A")).toBe(true);
  });

  it("uma leitura atrasada não desfaz uma publicação", async () => {
    estado.colecoes = [pasta("A")];
    const consulta = adiada();
    servico.listarColecoes.mockReturnValue(consulta.promessa);
    const carga = estado.carregarColecoes(true);
    const publicada = pasta("A", "link");
    estado.colecoes = [publicada, pasta("Nova")];
    consulta.resolver([pasta("A")]);
    await carga;
    expect(estado.colecoes).toEqual([publicada, pasta("Nova")]);
  });
});

// ---------- excluir uma pasta (pedido do dono, 13/10) ----------
// A pasta é a linha em `colecoes` e o nome em `obras.serie`; o
// `carregarPastas` recria a linha de qualquer nome que ainda esteja numa
// obra. Por isso as obras saem primeiro e só então a linha vai embora.
describe("excluir uma pasta", () => {
  const ordem = [];
  beforeEach(() => {
    ordem.length = 0;
    estado.obras = [
      { id: "1", serie: "A" },
      { id: "2", serie: "A" },
      { id: "3", serie: "B" },
    ];
    estado.colecoes = [pasta("A"), pasta("B")];
    estado.pastaAberta = null;
    estado.definirObras = (obras) => {
      estado.obras = obras;
    };
    estado.fecharPasta = vi.fn(() => {
      estado.pastaAberta = null;
    });
    estado.salvarCampos = vi.fn(async (id) => {
      ordem.push("obra " + id);
      return CONFIRMADO;
    });
    servico.removerColecao.mockImplementation(async () => {
      ordem.push("linha");
    });
    servico.apagarEventosDaLista.mockResolvedValue();
    // o servidor recebeu tudo o que o aparelho gravou
    servico.pastasEmUso.mockImplementation(
      async (_user, nomes) =>
        new Set(nomes.filter((nome) => estado.obras.some((o) => o.serie === nome)))
    );
  });

  it("tira as obras da pasta antes de apagar a linha", async () => {
    estado.pastaAberta = "A";
    expect(await estado.excluirPasta("A")).toEqual({ ok: true });
    expect(ordem).toEqual(["obra 1", "obra 2", "linha"]);
    expect(estado.salvarCampos).toHaveBeenCalledWith("1", { serie: null }, "campo Pasta");
    expect(estado.obras.map((o) => o.serie)).toEqual([null, null, "B"]);
    expect(estado.colecoes.map((c) => c.nome)).toEqual(["B"]);
    expect(estado.fecharPasta).toHaveBeenCalled();
    expect(estado.mostrarToast).toHaveBeenCalledWith(
      'Pasta "A" excluída. As 2 obras ficaram sem pasta.'
    );
    expect(estado.colecaoOcupada.has("A")).toBe(false);
  });

  // Sem conexão a mudança das obras vai para a fila: elas saem da pasta.
  // Revisão do PR #348: com a mudança ainda na fila (ou só na memória),
  // o servidor continua com as obras na pasta; apagada a linha, outro
  // aparelho a recriaria.
  it("a linha só sai quando o servidor não tem mais obra na pasta", async () => {
    estado.salvarCampos.mockResolvedValue(PENDENTE);
    servico.pastasEmUso.mockResolvedValueOnce(new Set(["A"]));
    expect(await estado.excluirPasta("A")).toEqual({ erro: "obras" });
    expect(servico.removerColecao).not.toHaveBeenCalled();
    expect(servico.tirarObrasDaPasta).not.toHaveBeenCalled();
    expect(estado.colecoes.map((c) => c.nome)).toEqual(["A", "B"]);
    expect(estado.mostrarToast).toHaveBeenCalledWith(
      "As obras ainda estão saindo da pasta. Tente excluir de novo daqui a pouco."
    );
    expect(estado.colecaoOcupada.has("A")).toBe(false);
    // a fila chegou ao servidor: excluir de novo termina
    expect(await estado.excluirPasta("A")).toEqual({ ok: true });
    expect(servico.removerColecao).toHaveBeenCalledWith("u1", "A");
  });

  // Com uma obra ainda com o nome, apagar a linha não adiantaria: o
  // `carregarPastas` a traria de volta.
  it("se uma obra é recusada, a linha fica e a pessoa é avisada", async () => {
    estado.salvarCampos.mockResolvedValueOnce(RECUSADO);
    expect(await estado.excluirPasta("A")).toEqual({ erro: "obras" });
    expect(servico.removerColecao).not.toHaveBeenCalled();
    expect(estado.colecoes.map((c) => c.nome)).toEqual(["A", "B"]);
    expect(estado.mostrarToast).toHaveBeenCalledWith(
      "Uma obra não saiu da pasta, e ela continua. Tente de novo."
    );
  });

  it("sem conseguir apagar a linha, a pasta fica vazia e excluir de novo termina", async () => {
    servico.removerColecao.mockRejectedValueOnce(new Error("offline"));
    expect(await estado.excluirPasta("A")).toEqual({ erro: "linha" });
    expect(estado.obras.filter((o) => o.serie === "A")).toEqual([]);
    expect(estado.colecoes.map((c) => c.nome)).toEqual(["A", "B"]);
    expect(estado.mostrarToast).toHaveBeenCalledWith(
      "As obras saíram da pasta, mas não foi possível excluí-la agora. Tente de novo."
    );
    expect(await estado.excluirPasta("A")).toEqual({ ok: true });
    expect(estado.colecoes.map((c) => c.nome)).toEqual(["B"]);
  });

  it("a pasta publicada por link leva junto o anúncio do feed", async () => {
    estado.colecoes = [pasta("A", "link")];
    await estado.excluirPasta("A");
    expect(servico.apagarEventosDaLista).toHaveBeenCalledWith("u1", "A");
  });

  it("a pasta vazia é só apagada", async () => {
    estado.obras = [];
    expect(await estado.excluirPasta("A")).toEqual({ ok: true });
    expect(estado.salvarCampos).not.toHaveBeenCalled();
    expect(estado.mostrarToast).toHaveBeenCalledWith('Pasta "A" excluída.');
  });

  // Revisão das correções: com uma obra posta na pasta em outro aparelho
  // (sem eventos em segundo plano, este não soube), o "tente de novo"
  // nunca terminaria. Tudo deste aparelho chegou: sai pelo servidor.
  it("obras que só o servidor vê na pasta saem por ele, e a pasta é excluída", async () => {
    estado.obras = [{ id: "3", serie: "B" }];
    servico.pastasEmUso.mockResolvedValueOnce(new Set(["A"]));
    servico.tirarObrasDaPasta.mockResolvedValueOnce(1);
    expect(await estado.excluirPasta("A")).toEqual({ ok: true });
    expect(servico.tirarObrasDaPasta).toHaveBeenCalledWith("u1", "A");
    expect(servico.removerColecao).toHaveBeenCalledWith("u1", "A");
    expect(estado.mostrarToast).toHaveBeenCalledWith('Pasta "A" excluída. A obra ficou sem pasta.');
  });

  // Achado do Codex no PR #348: uma carga em voo guarda os nomes do
  // começo ("legadas") e, voltando depois da exclusão, recriava a linha.
  it("uma carga de pastas em voo não traz a pasta excluída de volta", async () => {
    const consulta = adiada();
    servico.listarColecoes.mockReturnValue(consulta.promessa);
    const carga = estado.carregarPastas(true);
    const exclusao = estado.excluirPasta("A");
    await vi.waitFor(() => expect(estado.salvarCampos).toHaveBeenCalledTimes(2));
    await new Promise((r) => setTimeout(r, 0));
    consulta.resolver([pasta("A"), pasta("B")]);
    await carga;
    expect(await exclusao).toEqual({ ok: true });
    await estado.carregarPastas();
    expect(servico.garantirPastas).not.toHaveBeenCalled();
    expect(estado.colecoes.map((c) => c.nome)).toEqual(["B"]);
  });

  it("duas exclusões da mesma pasta não correm juntas", async () => {
    const primeira = estado.excluirPasta("A");
    expect(await estado.excluirPasta("A")).toEqual({ erro: "ocupada" });
    await primeira;
    expect(servico.removerColecao).toHaveBeenCalledTimes(1);
  });
});

// ---------- renomear uma pasta ----------
describe("renomearPasta", () => {
  const preparar = () => {
    estado.colecoes = [pasta("Temporadas de JoJo", "link")];
    estado.obras = [
      { id: "o1", serie: "Temporadas de JoJo" },
      { id: "o2", serie: "Temporadas de JoJo" },
      { id: "o3", serie: "Outra" },
    ];
    estado.colecaoOcupada = new Set();
    estado.definirObras = (obras) => (estado.obras = obras);
    estado.salvarCampos = vi.fn(async () => CONFIRMADO);
    estado.abrirPasta = vi.fn();
    servico.renomearColecao.mockResolvedValue();
    servico.moverObrasDePasta.mockResolvedValue(0);
  };

  it("renomeia a linha mantendo o link, e leva as obras junto", async () => {
    preparar();
    const r = await estado.renomearPasta("Temporadas de JoJo", "  JoJo's Bizarre Adventure ");
    expect(r).toEqual({ ok: true });
    expect(servico.renomearColecao).toHaveBeenCalledWith(
      "u1",
      "Temporadas de JoJo",
      "JoJo's Bizarre Adventure"
    );
    expect(estado.colecoes).toEqual([
      {
        nome: "JoJo's Bizarre Adventure",
        visibilidade: "link",
        share_id: "token-Temporadas de JoJo",
      },
    ]);
    expect(estado.obras.filter((o) => o.serie === "JoJo's Bizarre Adventure")).toHaveLength(2);
    expect(estado.salvarCampos).toHaveBeenCalledTimes(2);
    expect(servico.moverObrasDePasta).toHaveBeenCalled();
  });

  it("recusa nome vazio e nome que já existe, sem tocar no servidor", async () => {
    preparar();
    expect((await estado.renomearPasta("Temporadas de JoJo", "  ")).erro).toMatch(/nome/);
    expect((await estado.renomearPasta("Temporadas de JoJo", "Outra")).erro).toMatch(/Já existe/);
    expect(servico.renomearColecao).not.toHaveBeenCalled();
  });

  it("uma obra recusada pelo banco vira aviso para tentar de novo", async () => {
    preparar();
    estado.salvarCampos = vi.fn(async () => RECUSADO);
    const r = await estado.renomearPasta("Temporadas de JoJo", "JoJo");
    expect(r.erro).toMatch(/Tente renomear de novo/);
  });
});
