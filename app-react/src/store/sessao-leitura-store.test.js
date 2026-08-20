import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarSessaoLeituraSlice } from "./sessaoLeituraSlice";

function montarStore() {
  let estado;
  const mostrarToast = vi.fn();
  const get = () => estado;
  const set = (mudanca) => {
    estado = { ...estado, ...(typeof mudanca === "function" ? mudanca(estado) : mudanca) };
  };
  estado = { mostrarToast, user: { id: "u1" }, ...criarSessaoLeituraSlice(set, get) };
  return { get, mostrarToast };
}

beforeEach(() => localStorage.clear());

describe("uma única sessão de leitura", () => {
  it("inicia a primeira obra no modo Foco", () => {
    const { get } = montarStore();
    expect(get().iniciarSessaoLeitura({ id: "a" })).toBe(true);
    expect(get().sessaoLeitura.obraId).toBe("a");
    expect(get().sessaoLeitura.usuarioId).toBe("u1");
    expect(get().modoFocoAberto).toBe(true);
  });

  it("pede confirmação antes de substituir outra obra", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    expect(get().iniciarSessaoLeitura({ id: "b", name: "Outra" })).toBe(false);
    expect(get().sessaoLeitura.obraId).toBe("a");
    expect(get().trocaSessaoPendente.id).toBe("b");
    get().confirmarTrocaSessao();
    expect(get().sessaoLeitura.obraId).toBe("b");
  });

  it("pausar a sessão também congela o limite de leitura", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().iniciarLimiteLeitura(25);
    get().alternarPausaSessao();
    expect(get().sessaoLeitura.estado).toBe("pausado");
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("pausado");
    get().alternarPausaSessao();
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("em_andamento");
  });

  it("mantém limite e pausa independentes", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().iniciarLimiteLeitura(25);
    get().iniciarCronometroPausa(5);
    expect(get().sessaoLeitura.estado).toBe("intervalo");
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("pausado");
    expect(get().sessaoLeitura.cronometroPausa.estado).toBe("em_andamento");
    get().voltarParaLeitura();
    expect(get().sessaoLeitura.estado).toBe("lendo");
    expect(get().sessaoLeitura.limiteLeitura.estado).toBe("em_andamento");
    expect(get().sessaoLeitura.cronometroPausa.estado).toBe("cancelado");
  });

  it("encerra sem alterar progresso de obra", () => {
    const { get } = montarStore();
    get().iniciarSessaoLeitura({ id: "a" });
    get().encerrarSessaoLeitura();
    expect(get().sessaoLeitura).toBeNull();
    expect(get().modoFocoAberto).toBe(false);
  });
});
