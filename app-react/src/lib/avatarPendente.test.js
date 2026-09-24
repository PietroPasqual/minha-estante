import { describe, it, expect } from "vitest";
import {
  anotarAvatarPendente,
  lerAvatarPendente,
  esquecerAvatarPendente,
  VALIDADE_MS,
} from "./avatarPendente";

// Um Storage de mentira: o de verdade é global e vazaria entre testes.
const armazem = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    get tamanho() {
      return m.size;
    },
  };
};

const AGORA = 1_790_000_000_000;
const P = { userId: "u1", caminho: "u1/123-abc.jpg", url: "https://x/u1/123-abc.jpg" };

describe("a anotação da troca de foto em andamento", () => {
  it("anotada e lida pela mesma conta, dentro do prazo", () => {
    const a = armazem();
    anotarAvatarPendente(P, { agora: AGORA, armazem: a });
    expect(lerAvatarPendente("u1", { agora: AGORA + 5000, armazem: a })).toEqual({
      caminho: P.caminho,
      url: P.url,
    });
  });

  it("vencida não vale, e é apagada", () => {
    const a = armazem();
    anotarAvatarPendente(P, { agora: AGORA, armazem: a });
    expect(lerAvatarPendente("u1", { agora: AGORA + VALIDADE_MS, armazem: a })).toBeNull();
    expect(a.tamanho).toBe(0);
  });

  it("de outra conta não vale — e não é apagada, se ainda está no prazo", () => {
    const a = armazem();
    anotarAvatarPendente(P, { agora: AGORA, armazem: a });
    expect(lerAvatarPendente("u2", { agora: AGORA + 1000, armazem: a })).toBeNull();
    expect(a.tamanho).toBe(1);
    expect(lerAvatarPendente("u1", { agora: AGORA + 2000, armazem: a })).not.toBeNull();
  });

  it("um caminho fora da pasta da conta não vale", () => {
    const a = armazem();
    anotarAvatarPendente({ ...P, caminho: "u2/foto.jpg" }, { agora: AGORA, armazem: a });
    expect(lerAvatarPendente("u1", { agora: AGORA + 1000, armazem: a })).toBeNull();
    expect(a.tamanho).toBe(0);
  });

  it("lixo no lugar da anotação não estoura", () => {
    const a = armazem();
    a.setItem("estanty:avatar-pendente", "{nao é json");
    expect(lerAvatarPendente("u1", { agora: AGORA, armazem: a })).toBeNull();
    expect(a.tamanho).toBe(0);
  });

  it("esquecer apaga", () => {
    const a = armazem();
    anotarAvatarPendente(P, { agora: AGORA, armazem: a });
    esquecerAvatarPendente({ armazem: a });
    expect(lerAvatarPendente("u1", { agora: AGORA, armazem: a })).toBeNull();
  });

  it("armazenamento bloqueado: nada estoura, e nada é lembrado", () => {
    const bloqueado = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(() => anotarAvatarPendente(P, { armazem: bloqueado })).not.toThrow();
    expect(lerAvatarPendente("u1", { armazem: bloqueado })).toBeNull();
    expect(() => esquecerAvatarPendente({ armazem: bloqueado })).not.toThrow();
  });
});

// ---------- o acesso ao `localStorage` que lança (cookies barrados) ----------
// Apontado na revisão do PR #314: como valor padrão de parâmetro, o
// acesso acontecia fora do `try` e derrubava a troca antes do envio.
describe("sem armazenamento nenhum: o acesso ao localStorage lança", () => {
  it("anotar, ler e esquecer não estouram", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError: access is denied");
      },
    });
    try {
      expect(() => anotarAvatarPendente(P)).not.toThrow();
      expect(lerAvatarPendente("u1")).toBeNull();
      expect(() => esquecerAvatarPendente()).not.toThrow();
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
    }
  });
});
