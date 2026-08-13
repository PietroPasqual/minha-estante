import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { compartilhar, vibrar } from "./navegador";

// ---------- os quatro retornos, e por que não é um booleano ----------
// Quem chama precisa saber QUAL das duas coisas dizer na tela. "Link
// copiado!" é mentira depois de compartilhar pela folha do sistema, e é
// pior ainda depois de um cancelamento — porque aí o app faz justamente
// o que a pessoa acabou de recusar.
//
// O `AbortError` é o cancelamento. Confundi-lo com falha é o defeito
// clássico desta API: a pessoa fecha a folha e o app anuncia "copiado!",
// com o link na área de transferência sem ela ter pedido.

const semShare = () => {
  delete navigator.share;
};
const comShare = (impl) => {
  navigator.share = vi.fn(impl);
};

// `copiarTexto` cai no `execCommand` quando não há clipboard; é ele que
// decide entre "copiado" e "falhou".
const comCopia = (ok) => {
  document.execCommand = vi.fn(() => ok);
};

beforeEach(() => {
  delete navigator.clipboard;
  semShare();
  comCopia(true);
});
afterEach(() => {
  vi.restoreAllMocks();
  semShare();
});

describe("compartilhar pelo sistema", () => {
  it("com a folha, devolve 'compartilhado' e NÃO copia", async () => {
    comShare(async () => {});
    const r = await compartilhar({ titulo: "t", texto: "x", url: "https://e.com/a" });
    expect(r).toBe("compartilhado");
    expect(document.execCommand).not.toHaveBeenCalled();
  });

  it("passa título, texto e url para a folha", async () => {
    comShare(async () => {});
    await compartilhar({ titulo: "Estanty", texto: "olha", url: "https://e.com/a" });
    expect(navigator.share).toHaveBeenCalledWith({
      title: "Estanty",
      text: "olha",
      url: "https://e.com/a",
    });
  });

  // ---------- o cancelamento NÃO pode virar plano B ----------
  // Copiar depois de cancelar é fazer o que a pessoa acabou de recusar.
  it("cancelar devolve 'cancelado', e não copia nada", async () => {
    const abort = Object.assign(new Error("cancelado"), { name: "AbortError" });
    comShare(async () => {
      throw abort;
    });
    const r = await compartilhar({ url: "https://e.com/a" });
    expect(r).toBe("cancelado");
    expect(document.execCommand).not.toHaveBeenCalled();
  });

  it("sem a folha, cai no copiar de sempre", async () => {
    const r = await compartilhar({ url: "https://e.com/a" });
    expect(r).toBe("copiado");
    expect(document.execCommand).toHaveBeenCalled();
  });

  // Falha que NÃO é cancelamento (sem gesto do usuário, destino recusou)
  // é o caso em que o plano B vale: a pessoa quis compartilhar e não
  // conseguiu, então pelo menos fica com o link.
  it("falha que não é cancelamento cai no copiar", async () => {
    comShare(async () => {
      throw new Error("NotAllowedError");
    });
    const r = await compartilhar({ url: "https://e.com/a" });
    expect(r).toBe("copiado");
    expect(document.execCommand).toHaveBeenCalled();
  });

  it("sem folha e sem cópia, devolve 'falhou'", async () => {
    comCopia(false);
    const r = await compartilhar({ url: "https://e.com/a" });
    expect(r).toBe("falhou");
  });
});

// ---------- vibrar é inerte onde não existe ----------
// O Safari do iPhone nunca implementou `navigator.vibrate`. Isto melhora
// o Android e não faz nada no iOS — o que é esperado. O que NÃO pode
// acontecer é derrubar quem chamou.
describe("vibrar", () => {
  afterEach(() => {
    delete navigator.vibrate;
  });

  it("chama a API quando ela existe", () => {
    navigator.vibrate = vi.fn(() => true);
    expect(vibrar(12)).toBe(true);
    expect(navigator.vibrate).toHaveBeenCalledWith(12);
  });

  it("no iPhone (sem a API) devolve false, sem estourar", () => {
    delete navigator.vibrate;
    expect(() => vibrar()).not.toThrow();
    expect(vibrar()).toBe(false);
  });

  it("e se a API existir mas recusar, também não estoura", () => {
    navigator.vibrate = vi.fn(() => {
      throw new Error("bloqueado por política de permissões");
    });
    expect(() => vibrar()).not.toThrow();
    expect(vibrar()).toBe(false);
  });
});
