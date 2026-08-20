import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: "d1", error: null })));
const from = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ sb: { rpc, from } }));

import { DenunciaIndisponivel, cancelar, denunciar, minhasDenuncias } from "./denunciaService";

const consulta = (resposta) => {
  const cadeia = {
    select: vi.fn(() => cadeia),
    order: vi.fn(() => cadeia),
    limit: vi.fn(async () => resposta),
  };
  from.mockReturnValue(cadeia);
  return cadeia;
};

const pedido = { tipo: "perfil", alvoId: "u2", motivo: "spam", detalhes: "" };

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: "d1", error: null });
  from.mockReset();
});

describe("denunciar", () => {
  it("chama a função do banco e devolve o id", async () => {
    expect(await denunciar(pedido)).toBe("d1");
    expect(rpc).toHaveBeenCalledWith("denunciar", {
      p_tipo: "perfil",
      p_alvo: "u2",
      p_motivo: "spam",
      p_detalhes: null,
    });
  });

  // O `denunciante_id` NÃO viaja daqui. É a regra que o arquivo inteiro
  // existe para cumprir: quem escreve o autor é o `auth.uid()` do token,
  // dentro da função. Se um dia alguém acrescentar o campo por
  // conveniência, este teste cai.
  it("não manda quem está denunciando", async () => {
    await denunciar({ ...pedido, denuncianteId: "eu" });
    const [, args] = rpc.mock.calls[0];
    expect(Object.keys(args)).toEqual(["p_tipo", "p_alvo", "p_motivo", "p_detalhes"]);
  });

  it("manda os detalhes aparados, e nulo quando só há espaço", async () => {
    await denunciar({ ...pedido, detalhes: "  ele me xingou  " });
    expect(rpc.mock.calls[0][1].p_detalhes).toBe("ele me xingou");
    rpc.mockClear();
    await denunciar({ ...pedido, detalhes: "   " });
    expect(rpc.mock.calls[0][1].p_detalhes).toBeNull();
  });

  it("barra o pedido inválido antes de ir ao banco", async () => {
    await expect(denunciar({ ...pedido, motivo: "xingar" })).rejects.toThrow(/motivo/);
    expect(rpc, "gastou uma ida por algo que dava para saber aqui").not.toHaveBeenCalled();
  });

  it("traduz a recusa do banco em vez de vazar o texto cru", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "duplicada" } });
    await expect(denunciar(pedido)).rejects.toThrow(/já denunciou/i);
  });

  // "Ninguém rodou o SQL ainda" não é "sua denúncia falhou". A tela pode
  // dizer coisas diferentes, e por isso o erro é de outro tipo.
  it("distingue função ausente de denúncia recusada", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "not found" } });
    await expect(denunciar(pedido)).rejects.toBeInstanceOf(DenunciaIndisponivel);
  });
});

describe("minhasDenuncias", () => {
  it("lê as próprias sem filtrar por usuário — quem filtra é a RLS", async () => {
    const cadeia = consulta({ data: [{ id: "d1" }], error: null });
    expect(await minhasDenuncias()).toEqual([{ id: "d1" }]);
    expect(from).toHaveBeenCalledWith("denuncias");
    // `eq` nem existe na cadeia: se alguém acrescentar um filtro por
    // usuário aqui, é sinal de que passou a confiar no cliente para
    // decidir o que é "meu".
    expect(cadeia.select).toHaveBeenCalled();
    expect(cadeia.eq).toBeUndefined();
  });

  it("devolve lista vazia quando a tabela ainda não existe", async () => {
    consulta({ data: null, error: { code: "PGRST205", message: "schema cache" } });
    expect(await minhasDenuncias()).toEqual([]);
  });

  it("propaga erro de verdade", async () => {
    consulta({ data: null, error: { message: "boom" } });
    await expect(minhasDenuncias()).rejects.toThrow();
  });
});

describe("cancelar", () => {
  it("devolve verdadeiro quando o banco cancelou", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect(await cancelar("d1")).toBe(true);
    expect(rpc).toHaveBeenCalledWith("cancelar_denuncia", { p_id: "d1" });
  });

  // A função devolve `false` para "não era sua" e para "já não estava
  // pendente" — as duas sem distinção, de propósito: dizer qual delas é
  // contaria se a denúncia existe.
  it("devolve falso sem inventar erro", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await cancelar("de-outra-pessoa")).toBe(false);
  });
});
