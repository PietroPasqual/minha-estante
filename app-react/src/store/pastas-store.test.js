import { beforeEach, describe, expect, it, vi } from "vitest";

const servico = vi.hoisted(() => ({
  listarColecoes: vi.fn(),
  garantirPastas: vi.fn(),
  definirVisibilidadeColecao: vi.fn(),
}));
vi.mock("../services/colecaoService", () => servico);
import { criarColecoesSlice } from "./colecoesSlice";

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
