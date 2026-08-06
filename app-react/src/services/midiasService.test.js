import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ data: "uuid-1", error: null })) }));
vi.mock("../lib/supabase", () => ({ sb: { rpc } }));

const { offline } = vi.hoisted(() => ({ offline: vi.fn(() => false) }));
vi.mock("../lib/fila", () => ({ estaOffline: (...a) => offline(...a) }));

import { vincular } from "./midiasService";

const sug = (extra = {}) => ({
  id: "1",
  titulo: "Chainsaw Man",
  total: 97,
  capa: "capa.jpg",
  ano: 2018,
  sinopse: "Denji quer uma vida simples.",
  generos: ["Action"],
  altTitles: [],
  adulto: false,
  ids: { anilist: "105778" },
  ...extra,
});

beforeEach(() => {
  rpc.mockClear();
  rpc.mockResolvedValue({ data: "uuid-1", error: null });
  offline.mockReturnValue(false);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("vincular: o caminho feliz", () => {
  it("devolve o uuid da linha do catálogo", async () => {
    expect(await vincular(sug(), "manga")).toBe("uuid-1");
  });

  it("chama a função com os parâmetros nomeados", async () => {
    await vincular(sug(), "anime");
    const [nome, params] = rpc.mock.calls[0];
    expect(nome).toBe("vincular_midia");
    expect(params.p_ids).toEqual({ anilist: "105778" });
    expect(params.p_tipo).toBe("anime");
    expect(params.p_titulo).toBe("Chainsaw Man");
  });
});

// A regra que manda no arquivo: nada aqui pode impedir alguém de
// salvar uma obra. Vínculo é enfeite; a estante funciona sem ele.
describe("toda falha vira null, e ninguém fica sem salvar", () => {
  it("sugestão sem id externo nem chega a virar requisição", async () => {
    expect(await vincular(sug({ ids: {} }))).toBe(null);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("offline nem tenta — seria esperar 8s para falhar igual", async () => {
    offline.mockReturnValue(true);
    expect(await vincular(sug())).toBe(null);
    expect(rpc).not.toHaveBeenCalled();
  });

  // O caso mais provável no dia a dia: o supabase/midias.sql ainda não
  // foi rodado no painel, então a função não existe.
  it("função inexistente no banco devolve null, sem estourar", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "function public.vincular_midia does not exist" },
    });
    expect(await vincular(sug())).toBe(null);
  });

  it("erro de rede devolve null, sem estourar", async () => {
    rpc.mockRejectedValue(new Error("Failed to fetch"));
    expect(await vincular(sug())).toBe(null);
  });

  it("resposta sem dado nenhum devolve null", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await vincular(sug())).toBe(null);
  });

  it("nunca lança — nem com sugestão estragada", async () => {
    await expect(vincular(null)).resolves.toBe(null);
    await expect(vincular(undefined)).resolves.toBe(null);
    await expect(vincular({})).resolves.toBe(null);
  });
});

describe("requisição pendurada não segura o formulário", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("desiste depois de 8 segundos", async () => {
    rpc.mockReturnValue(new Promise(() => {})); // nunca resolve
    const p = vincular(sug());
    await vi.advanceTimersByTimeAsync(8000);
    expect(await p).toBe(null);
  });

  it("resposta que chega antes do limite continua valendo", async () => {
    rpc.mockReturnValue(
      new Promise((r) => setTimeout(() => r({ data: "uuid-2", error: null }), 3000))
    );
    const p = vincular(sug());
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toBe("uuid-2");
  });
});
