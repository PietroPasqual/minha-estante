import { describe, it, expect, beforeEach, vi } from "vitest";

// O dublê responde por tabela e deixa cada uma falhar sozinha: o que se
// testa aqui é justamente a diferença entre "não achei" e "não olhei".
let erroPerfil = null;
let erroToken = null;
let linhaPerfil = null;
let linhaToken = null;
const upsertPerfil = vi.fn();

vi.mock("../lib/supabase", () => ({
  sb: {
    from: (tabela) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () =>
            tabela === "perfis_share"
              ? { data: linhaToken, error: erroToken }
              : { data: linhaPerfil, error: erroPerfil },
        }),
      }),
      upsert: (linha) => ({
        select: () => ({
          maybeSingle: async () => {
            if (tabela !== "perfis_share") upsertPerfil({ ...linha });
            return { data: { ...linha }, error: null };
          },
        }),
      }),
    }),
    rpc: async () => ({ data: true, error: null }),
  },
}));

import {
  alternarEstantePublica,
  buscarPerfil,
  reivindicarNick,
  salvarPerfil,
} from "./perfilService";

const REDE = { code: "PGRST000", message: "Failed to fetch" };
const perfilDeVerdade = {
  user_id: "u1",
  username: "pietro",
  display_name: "Pietro",
  bio: "leio de tudo",
};

beforeEach(() => {
  erroPerfil = null;
  erroToken = null;
  linhaPerfil = null;
  linhaToken = null;
  upsertPerfil.mockReset();
});

// ---------- "não achei" e "não consegui olhar" ----------
// O `error` das duas consultas era descartado, e as duas saídas viravam
// `null`. Quem chama lia esse `null` como "esta conta ainda não tem
// perfil" — e agia em cima disso.
describe("buscarPerfil separa conta sem perfil de erro de leitura", () => {
  it("conta sem perfil continua devolvendo null", async () => {
    expect(await buscarPerfil("u1")).toBeNull();
  });

  it("perfil existente vem mesclado com o token", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    linhaToken = { share_id: "tok", share_enabled: true };
    const p = await buscarPerfil("u1");
    expect(p.username).toBe("pietro");
    expect(p.share_id).toBe("tok");
  });

  it("erro na leitura do perfil estoura, não vira null", async () => {
    erroPerfil = REDE;
    await expect(buscarPerfil("u1")).rejects.toMatchObject({ message: "Failed to fetch" });
  });

  it("erro na leitura do token também estoura", async () => {
    erroToken = REDE;
    await expect(buscarPerfil("u1")).rejects.toMatchObject({ message: "Failed to fetch" });
  });
});

// A gravação mesclava com `{}` e ia em frente.
describe("salvarPerfil não grava em cima de uma leitura que falhou", () => {
  it("uma piscada de rede na leitura cancela a gravação", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    erroPerfil = REDE;
    await expect(salvarPerfil("u1", { bio: "nova" })).rejects.toBeTruthy();
    expect(upsertPerfil, "gravou o perfil com base numa leitura que falhou").not.toHaveBeenCalled();
  });

  it("com a leitura ok, grava normalmente", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    await salvarPerfil("u1", { bio: "nova" });
    expect(upsertPerfil).toHaveBeenCalledTimes(1);
    expect(upsertPerfil.mock.calls[0][0]).toMatchObject({ username: "pietro", bio: "nova" });
  });

  // Uma gravação que falha não pode travar as seguintes: a fila por
  // usuário engole o erro da anterior de propósito.
  it("a fila continua andando depois do erro", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    erroPerfil = REDE;
    await salvarPerfil("u1", { bio: "a" }).catch(() => {});
    erroPerfil = null;
    await expect(salvarPerfil("u1", { bio: "b" })).resolves.toBeTruthy();
  });
});

// ---------- o pior dos três ----------
// `!atual?.share_enabled` com `atual` nulo é `!undefined`, que é `true`.
// Um erro de leitura LIGAVA a estante pública de quem tinha acabado de
// pedir para desligar.
describe("alternar a estante pública", () => {
  it("erro de leitura não liga a estante de ninguém", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    linhaToken = { share_id: "tok", share_enabled: true };
    erroToken = REDE;
    await expect(alternarEstantePublica("u1")).rejects.toBeTruthy();
    expect(upsertPerfil, "gravou uma visibilidade decidida no escuro").not.toHaveBeenCalled();
  });

  it("desligar continua desligando", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    linhaToken = { share_id: "tok", share_enabled: true };
    const novo = await alternarEstantePublica("u1");
    expect(novo.share_enabled).toBe(false);
  });

  it("e ligar continua ligando", async () => {
    linhaPerfil = { ...perfilDeVerdade };
    linhaToken = { share_id: "tok", share_enabled: false };
    const novo = await alternarEstantePublica("u1");
    expect(novo.share_enabled).toBe(true);
  });
});

// ---------- o @nick que a pessoa trocou meses atrás ----------
// `user_metadata.username` guarda o @nick do CADASTRO, para sempre. Quem
// o trocou nas Configurações tem um valor diferente em `perfis`. Com a
// leitura falhando, o `useAuth` entregava `null` como "conta nova" e o
// @nick do cadastro voltava por cima do atual.
describe("reivindicarNick", () => {
  const user = { id: "u1", user_metadata: { username: "pietro2019", display_name: "P" } };

  it("com perfil existente, não faz nada", async () => {
    expect(await reivindicarNick(user, perfilDeVerdade)).toBeNull();
    expect(upsertPerfil).not.toHaveBeenCalled();
  });

  it("conta nova de verdade: grava o @nick do cadastro", async () => {
    const r = await reivindicarNick(user, null);
    expect(r).toBeTruthy();
    expect(upsertPerfil.mock.calls[0][0]).toMatchObject({ username: "pietro2019" });
  });

  // O `useAuth` só chega aqui pelo `.then` de `buscarPerfil`. Com ele
  // estourando, este caminho deixa de existir — e é isso que se guarda.
  it("uma leitura que falhou não chega mais até aqui", async () => {
    erroPerfil = REDE;
    linhaPerfil = { ...perfilDeVerdade };
    let p = "não chamou";
    await buscarPerfil("u1")
      .then((r) => {
        p = r;
      })
      .catch(() => {});
    expect(p, "o perfil de quem já existe chegou como `null` de conta nova").toBe("não chamou");
  });
});
