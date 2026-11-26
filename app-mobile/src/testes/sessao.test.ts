import { aplicarEstado, armazenamentoNoCofre, type EstadoDoApp } from "@/dados/supabase";
import { criarCofre, type CofreNativo } from "@/seguranca/cofre";

const nativoDeMentira = (): CofreNativo => {
  const dados = new Map<string, string>();
  return {
    async getItemAsync(chave) {
      return dados.has(chave) ? (dados.get(chave) as string) : null;
    },
    async setItemAsync(chave, valor) {
      dados.set(chave, valor);
    },
    async deleteItemAsync(chave) {
      dados.delete(chave);
    },
  };
};

describe("armazenamentoNoCofre", () => {
  it("cumpre a forma que o Supabase espera, com promessa nos três", async () => {
    const armazenamento = armazenamentoNoCofre(criarCofre(nativoDeMentira()));
    await armazenamento.setItem("estanty.sessao", '{"access_token":"x"}');
    expect(await armazenamento.getItem("estanty.sessao")).toBe('{"access_token":"x"}');
    await armazenamento.removeItem("estanty.sessao");
    expect(await armazenamento.getItem("estanty.sessao")).toBe(null);
  });

  it("chave que nunca existiu devolve null, e não erro", async () => {
    const armazenamento = armazenamentoNoCofre(criarCofre(nativoDeMentira()));
    expect(await armazenamento.getItem("nao-existe")).toBe(null);
  });
});

// ---------- por que a renovação não fica sempre ligada ----------
// O `autoRefreshToken` do cliente sobe um intervalo que acorda a cada poucos
// segundos para conferir a validade do token. Em segundo plano isso é
// trabalho que o sistema operacional vai estrangular de qualquer jeito, e
// bateria que a pessoa paga sem receber nada em troca. A renovação acompanha
// o `AppState`: liga quando o app está à frente, desliga no resto.
describe("aplicarEstado", () => {
  const espiao = () => {
    const chamadas: string[] = [];
    return {
      chamadas,
      comecar: () => chamadas.push("comecar"),
      parar: () => chamadas.push("parar"),
    };
  };

  it("liga a renovação quando o app volta para a frente", () => {
    const r = espiao();
    aplicarEstado("active", r);
    expect(r.chamadas).toEqual(["comecar"]);
  });

  it.each<EstadoDoApp>(["background", "inactive", "unknown", "extension"])(
    "desliga a renovação em %s",
    (estado) => {
      const r = espiao();
      aplicarEstado(estado, r);
      expect(r.chamadas).toEqual(["parar"]);
    }
  );

  it("um ciclo completo liga e desliga uma vez cada", () => {
    const r = espiao();
    aplicarEstado("active", r);
    aplicarEstado("background", r);
    aplicarEstado("active", r);
    expect(r.chamadas).toEqual(["comecar", "parar", "comecar"]);
  });
});
