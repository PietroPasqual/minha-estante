import { describe, it, expect, beforeEach, vi } from "vitest";

// ---------- o dublê precisou aprender que há DUAS tabelas ----------
// O token do link (`share_id`/`share_enabled`) saiu de `perfis` para a
// `perfis_share`, cuja política é "só o dono" — antes ele viajava na
// linha do perfil, que qualquer pessoa logada lê. O `salvarPerfil` agora
// reparte a gravação entre as duas, e um dublê que responde igual para
// as duas não teria como acusar se a repartição parasse de acontecer.
let banco = null;
let bancoToken = null;
const gravar = vi.fn();
const gravarToken = vi.fn();
let adiarProximaGravacao = null; // { promise } | null — usado só no teste da corrida
let sinalLeitura = null; // função chamada assim que uma leitura (buscarPerfil) roda

// O Auth só entra para o `sairDosOutrosAparelhos`: o dublê registra o
// escopo pedido, que é a única coisa que aquela função decide.
const signOut = vi.fn(async () => ({ error: null }));

vi.mock("../lib/supabase", () => ({
  sb: {
    auth: { signOut: (...a) => signOut(...a) },
    from: (tabela) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (tabela === "perfis_share") return { data: bancoToken, error: null };
            if (sinalLeitura) {
              sinalLeitura();
              sinalLeitura = null;
            }
            return { data: banco, error: null };
          },
        }),
      }),
      upsert: (linha) => ({
        select: () => ({
          maybeSingle: async () => {
            if (tabela === "perfis_share") {
              gravarToken({ ...linha });
              bancoToken = { ...linha };
              return { data: bancoToken, error: null };
            }
            if (adiarProximaGravacao) {
              const espera = adiarProximaGravacao;
              adiarProximaGravacao = null;
              await espera.promise;
            }
            gravar({ ...linha });
            banco = { ...linha };
            return { data: banco, error: null };
          },
        }),
      }),
      // salvarTitulo grava só a coluna, direto — sem passar por `upsert`.
      update: (campos) => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => {
              gravar({ ...campos });
              banco = { ...(banco || {}), ...campos };
              return { data: banco, error: null };
            },
          }),
        }),
      }),
    }),
  },
}));

import { buscarPerfil, salvarPerfil, salvarTitulo, sairDosOutrosAparelhos } from "./perfilService";

beforeEach(() => {
  banco = null;
  bancoToken = null;
  gravar.mockClear();
  gravarToken.mockClear();
  adiarProximaGravacao = null;
  sinalLeitura = null;
  signOut.mockClear();
  signOut.mockResolvedValue({ error: null });
});

// ---------- sair dos outros aparelhos ----------
// O escopo é a decisão inteira desta função: `"global"` derrubaria a
// sessão de quem pediu também, e `"local"` só a dela — a pessoa acharia
// que derrubou os outros e não teria derrubado nada. (Sem escopo, o
// Supabase usa `"global"`: ver o `logout` do authService.)
describe("sairDosOutrosAparelhos", () => {
  it("pede ao Auth o escopo `others`, e só ele", async () => {
    await sairDosOutrosAparelhos();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut.mock.calls[0][0]).toEqual({ scope: "others" });
  });

  it("um erro do Auth sobe, em vez de virar sucesso silencioso", async () => {
    signOut.mockResolvedValueOnce({ error: new Error("network") });
    await expect(sairDosOutrosAparelhos()).rejects.toThrow("network");
  });
});

// ---------- a mescla é o contrato de que tudo depende ----------
// O token saiu de `perfis`, mas o app inteiro continua lendo
// `perfil.share_id` — o EstantePublicaCard monta o link com ele, e o
// `alternarEstantePublica` decide o texto do aviso por
// `share_enabled`. Quem sustenta essa forma é a mescla aqui: sem ela,
// as duas telas quebram sem erro nenhum, mostrando "desativada" para
// uma estante ligada.
//
// Um mutante provou que faltava este teste: apagar a mescla passava
// pelos outros dez.
describe("buscarPerfil", () => {
  it("devolve o perfil e o token como UM objeto só", async () => {
    banco = { user_id: "u1", username: "pietro" };
    bancoToken = { user_id: "u1", share_id: "abc", share_enabled: true };
    const p = await buscarPerfil("u1");
    expect(p.username).toBe("pietro");
    expect(p.share_id, "o link da estante pública some da tela sem isto").toBe("abc");
    expect(p.share_enabled).toBe(true);
  });

  // Conta sem perfil ainda: devolver `{...token}` inventaria um perfil
  // que não existe, e o `salvarPerfil` passaria a criar linha em
  // `perfis` sem ninguém ter pedido.
  it("conta sem perfil continua devolvendo nada", async () => {
    banco = null;
    bancoToken = { user_id: "u1", share_id: "abc", share_enabled: false };
    expect(await buscarPerfil("u1")).toBeFalsy();
  });

  // A linha do token pode não existir (conta criada antes da migração,
  // ou antes de a parte 1 do SQL rodar). O perfil precisa vir assim
  // mesmo, sem os campos — e não quebrar.
  it("sem linha de token, o perfil vem sozinho", async () => {
    banco = { user_id: "u1", username: "pietro" };
    bancoToken = null;
    const p = await buscarPerfil("u1");
    expect(p.username).toBe("pietro");
    expect(p.share_id).toBeUndefined();
  });
});

describe("salvarPerfil", () => {
  it("perfil sem linha ainda, grava só os campos novos com o user_id", async () => {
    await salvarPerfil("u1", { visibilidade: "publico" });
    expect(gravar).toHaveBeenCalledWith({ user_id: "u1", visibilidade: "publico" });
  });

  it("mescla com o que já existia, sem apagar o resto", async () => {
    banco = { user_id: "u1", username: "pietro" };
    await salvarPerfil("u1", { visibilidade: "publico" });
    expect(gravar).toHaveBeenCalledWith({
      user_id: "u1",
      username: "pietro",
      visibilidade: "publico",
    });
  });

  // ---------- o token não pode voltar para `perfis` ----------
  // O `buscarPerfil` devolve UM objeto com os dois lados mesclados, para
  // as telas não saberem que a coluna mudou de casa. O preço é este: o
  // objeto que sobe carrega os campos do token junto, e mandá-los para
  // `perfis` daria erro assim que a coluna sair de lá — e, antes disso,
  // gravaria no lugar errado calado.
  it("o token não é gravado de volta em `perfis`", async () => {
    banco = { user_id: "u1", username: "pietro" };
    bancoToken = { user_id: "u1", share_id: "abc", share_enabled: true };
    await salvarPerfil("u1", { visibilidade: "publico" });
    const linha = gravar.mock.calls[0][0];
    expect(linha.share_id, "o token voltou para a tabela errada").toBeUndefined();
    expect(linha.share_enabled).toBeUndefined();
    expect(linha.username, "o resto do perfil precisa continuar subindo").toBe("pietro");
  });

  // Gravar sempre criaria a linha do token a cada troca de nome ou de
  // tema. Ela nasce sozinha no cadastro; aqui só se mexe quando pedem.
  it("a tabela do token só é tocada quando o token muda", async () => {
    banco = { user_id: "u1", username: "pietro" };
    await salvarPerfil("u1", { visibilidade: "publico" });
    expect(gravarToken).not.toHaveBeenCalled();

    await salvarPerfil("u1", { share_enabled: true });
    expect(gravarToken).toHaveBeenCalledWith({ user_id: "u1", share_enabled: true });
  });

  // A forma do retorno é contrato: `alternarEstantePublica` lê
  // `novo.share_enabled` para escolher o texto do aviso, e o
  // EstantePublicaCard monta o link com `perfil.share_id`.
  it("o retorno continua vindo com os dois lados juntos", async () => {
    banco = { user_id: "u1", username: "pietro" };
    bancoToken = { user_id: "u1", share_id: "abc", share_enabled: false };
    const novo = await salvarPerfil("u1", { share_enabled: true });
    expect(novo.username).toBe("pietro");
    expect(novo.share_enabled).toBe(true);
  });

  // ---------- a corrida que o ler-então-gravar tinha ----------
  // Duas gravações do MESMO usuário, uma logo atrás da outra — a
  // primeira demora para gravar (simula a rede), e a segunda não pode
  // ler o perfil ANTES de a primeira terminar, senão mescla com um
  // "atual" desatualizado e apaga o campo que a primeira acabou de
  // escrever. Isso é exatamente o que dois interruptores trocados
  // rápido em perfil/config/PainelPrivacidade.jsx (tipo de evento + visibilidade)
  // fazem.
  it("a segunda gravação espera a primeira terminar — nenhum campo se perde", async () => {
    let liberar;
    adiarProximaGravacao = { promise: new Promise((r) => (liberar = r)) };

    const a = salvarPerfil("u1", { feed_tipos: ["iniciou"] });
    const b = salvarPerfil("u1", { visibilidade: "publico" });

    liberar();
    await Promise.all([a, b]);

    expect(banco).toEqual({
      user_id: "u1",
      feed_tipos: ["iniciou"],
      visibilidade: "publico",
    });
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  it("gravações de usuários diferentes não esperam uma pela outra", async () => {
    await Promise.all([salvarPerfil("u1", { a: 1 }), salvarPerfil("u2", { b: 2 })]);
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  it("uma gravação que falha não trava as gravações seguintes do mesmo usuário", async () => {
    gravar.mockImplementationOnce(() => {
      throw new Error("falhou");
    });

    await expect(salvarPerfil("u1", { a: 1 })).rejects.toThrow();
    await expect(salvarPerfil("u1", { b: 2 })).resolves.toBeTruthy();
  });
});

// ---------- salvarTitulo precisa da MESMA fila ----------
// Grava só a coluna `titulo`, direto — mas se isso não passar pela fila,
// um salvarPerfil que já tinha lido o perfil ANTES do título mudar
// termina de gravar DEPOIS, e o upsert dele (com o `atual` desatualizado)
// apaga o título recém-escrito. Ver o comentário em perfilService.js.
describe("salvarTitulo", () => {
  it("não é sobrescrito por um salvarPerfil cuja leitura já tinha acontecido antes dele gravar", async () => {
    let liberarGravacao;
    adiarProximaGravacao = { promise: new Promise((r) => (liberarGravacao = r)) };

    const leituraFeita = new Promise((r) => (sinalLeitura = r));
    const a = salvarPerfil("u1", { visibilidade: "publico" });
    await leituraFeita; // `a` já leu o perfil (sem título) e está preso na gravação

    const b = salvarTitulo("u1", "Lendário");

    liberarGravacao();
    await Promise.all([a, b]);

    expect(banco).toEqual({
      user_id: "u1",
      visibilidade: "publico",
      titulo: "Lendário",
    });
  });

  it("duas trocas de título do mesmo usuário não se atropelam", async () => {
    await Promise.all([salvarTitulo("u1", "Primeira página"), salvarTitulo("u1", "Lendário")]);
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  // ---------- o retorno vira o perfil inteiro na memória do app ----------
  // O TituloCard faz `setPerfil(novo)` com o que volta daqui. Enquanto
  // `share_id` era coluna de `perfis`, o `select()` o trazia junto; com o
  // token em outra tabela, devolver só a linha de `perfis` APAGA o link da
  // estante pública da memória — o cartão passa a dizer "desativada", com
  // o link sumido, até a próxima recarga.
  it("o retorno leva o token junto, senão a estante pública some da tela", async () => {
    banco = { user_id: "u1", username: "pietro" };
    bancoToken = { user_id: "u1", share_id: "abc", share_enabled: true };
    const novo = await salvarTitulo("u1", "Lendário");
    expect(novo.titulo).toBe("Lendário");
    expect(novo.share_id, "o link da estante pública sumiu ao trocar o título").toBe("abc");
    expect(novo.share_enabled).toBe(true);
  });
});
