import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { carregarAnimacoes } from "./carregarAnimacoes";

// Um importador de mentira que falha as N primeiras vezes.
const importadorQueFalha = (n) => {
  let vez = 0;
  const fn = vi.fn(() => {
    vez++;
    return vez <= n
      ? Promise.reject(new Error("pedaço não carregou"))
      : Promise.resolve({ default: { renderer: "faz-de-conta" } });
  });
  return fn;
};

beforeEach(() => {
  window.__curarCache = vi.fn();
});
afterEach(() => {
  delete window.__curarCache;
});

// A tela fica EM BRANCO se este pedaço não chegar: sem as features, todo
// `m.algo` fica parado no `initial`, que no modal e nos cards da estante
// é `opacity: 0`. E, por ser `import()`, a falha não dispara o `error`
// que o index.html escuta. Estes testes seguram as duas curas.
describe("quando o pedaço das animações não carrega", () => {
  it("no caminho feliz, pede uma vez e não cura nada", async () => {
    const imp = importadorQueFalha(0);
    await expect(carregarAnimacoes(imp)).resolves.toBeTruthy();
    expect(imp).toHaveBeenCalledTimes(1);
    expect(window.__curarCache).not.toHaveBeenCalled();
  });

  // Rede passageira: a segunda tentativa resolve, e ninguém precisa
  // recarregar a página por causa disso.
  it("falhando uma vez, a segunda tentativa salva sem recarregar", async () => {
    const imp = importadorQueFalha(1);
    await expect(carregarAnimacoes(imp)).resolves.toBeTruthy();
    expect(imp).toHaveBeenCalledTimes(2);
    expect(window.__curarCache).not.toHaveBeenCalled();
  });

  // `index.html` velho pedindo um /assets/ que o deploy renomeou: tentar
  // de novo nunca vai resolver, porque o endereço não existe mais. Aí a
  // cura é limpar cache + service worker e recarregar.
  it("falhando as duas, chama a cura do index.html", async () => {
    const imp = importadorQueFalha(2);
    await expect(carregarAnimacoes(imp)).rejects.toThrow();
    expect(imp).toHaveBeenCalledTimes(2);
    expect(window.__curarCache).toHaveBeenCalledTimes(1);
  });

  // O `?.` não é enfeite: num navegador que ainda não rodou o bloco do
  // index.html, `__curarCache` não existe — e um TypeError aqui trocaria
  // "app sem animação" por "app derrubado".
  it("sem a cura disponível, falha sem quebrar por cima", async () => {
    delete window.__curarCache;
    await expect(carregarAnimacoes(importadorQueFalha(2))).rejects.toThrow("pedaço não carregou");
  });
});
