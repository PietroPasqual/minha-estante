import { describe, it, expect } from "vitest";
import { mensagemDeAuth, ehEmailNaoConfirmado, erroDoLink } from "./erroAuth";

describe("o erro do Auth em português", () => {
  // ---------- o caso que motivou o arquivo ----------
  // Com a proteção contra senha vazada ligada no painel, a pessoa digita
  // uma senha de 6 caracteres — que é o que a tela pede — e é recusada.
  // Sem esta tradução ela lê "weak and easy to guess" e conclui que
  // precisa de uma senha MAIOR, que não é o problema.
  it("senha vazada é dita pelo que é, e não como se fosse tamanho", () => {
    const m = mensagemDeAuth({
      code: "weak_password",
      reasons: ["pwned"],
      message: "Password is known to be weak and easy to guess, please choose a different one.",
    });
    expect(m).toMatch(/vazamentos/i);
    expect(m).toMatch(/tamanho não é o problema/i);
  });

  // As duas chegam com o mesmo código `weak_password`. Separar pela
  // lista de motivos, e não pela frase em inglês, é o ponto.
  it("senha curta e senha vazada não dizem a mesma coisa", () => {
    const curta = mensagemDeAuth({ code: "weak_password", reasons: ["length"] });
    const vazada = mensagemDeAuth({ code: "weak_password", reasons: ["pwned"] });
    expect(curta).toMatch(/curta/i);
    expect(vazada).not.toBe(curta);
  });

  // ---------- este teste existe porque os de cima passavam vazios ----------
  // Os dois anteriores davam verde mesmo com o ramo da lista de motivos
  // ARRANCADO: a frase em inglês que eu tinha posto neles casava com a
  // regex de reserva, então a regra que o arquivo diz usar nunca era
  // exercitada. Peguei desfazendo a regra e vendo que nada caía.
  //
  // Aqui a mensagem não casa com regex nenhuma. Se a lista de motivos
  // deixar de ser lida, o que sai é a mensagem crua — e o teste cai.
  it("a lista de motivos decide sozinha, sem ajuda da frase", () => {
    const so_motivo = { reasons: ["pwned"], message: "Signup requires a valid password" };
    expect(mensagemDeAuth(so_motivo)).toMatch(/vazamentos/i);

    const so_curta = { reasons: ["length"], message: "Signup requires a valid password" };
    expect(mensagemDeAuth(so_curta)).toMatch(/curta/i);
  });

  it("pouca variedade de caractere tem frase própria", () => {
    expect(mensagemDeAuth({ reasons: ["characters"] })).toMatch(/tipos de caractere/i);
  });

  // Versão antiga da biblioteca, ou erro vindo direto da API REST: não
  // vem lista de motivos, sobra a frase.
  it("sem a lista de motivos, reconhece pela frase", () => {
    expect(mensagemDeAuth({ message: "Password is known to be weak and easy to guess" })).toMatch(
      /vazamentos/i
    );
  });

  it("credencial errada", () => {
    expect(mensagemDeAuth({ message: "Invalid login credentials" })).toMatch(/incorretos/i);
  });

  it("e-mail já cadastrado manda entrar, em vez de repetir o cadastro", () => {
    expect(mensagemDeAuth({ message: "User already registered" })).toMatch(/tente entrar/i);
  });

  it("e-mail não confirmado diz o que fazer", () => {
    expect(mensagemDeAuth({ message: "Email not confirmed" })).toMatch(/confirme seu e-mail/i);
  });

  // Estava escrito à mão dentro do ConfiguracoesTab, e só lá.
  it("nova senha igual à atual", () => {
    expect(
      mensagemDeAuth({ message: "New password should be different from the old password." })
    ).toMatch(/diferente da atual/i);
  });

  // O servidor disse quantos segundos. Trocar isso por "espere um pouco"
  // joga fora a única informação útil da mensagem.
  it("a espera do servidor mantém o número", () => {
    const m = mensagemDeAuth({
      message: "For security purposes, you can only request this after 47 seconds.",
    });
    expect(m).toMatch(/47 segundos/);
  });

  it("queda de rede não vira 'e-mail ou senha incorretos'", () => {
    expect(mensagemDeAuth({ message: "Failed to fetch" })).toMatch(/sem conexão/i);
  });

  // ---------- nada é engolido ----------
  // Uma frase genérica bonitinha esconderia justamente o caso raro, que
  // é quando a mensagem de verdade importa.
  it("erro desconhecido volta com a mensagem original", () => {
    expect(mensagemDeAuth({ message: "Something nobody predicted" })).toBe(
      "Something nobody predicted"
    );
  });

  it("sem erro nenhum, usa o padrão de quem chamou", () => {
    expect(mensagemDeAuth(null, "Não deu para enviar o link.")).toBe("Não deu para enviar o link.");
    expect(mensagemDeAuth({}, "Não deu para enviar o link.")).toBe("Não deu para enviar o link.");
  });

  it("aceita string crua também", () => {
    expect(mensagemDeAuth("Invalid login credentials")).toMatch(/incorretos/i);
  });
});

// ---------- "Confirm email" ligado: o estado entre o cadastro e o clique ----------
describe("e-mail ainda não confirmado", () => {
  it("reconhece pelo código, que é o sinal preciso", () => {
    expect(ehEmailNaoConfirmado({ code: "email_not_confirmed", message: "qualquer" })).toBe(true);
  });

  it("e pela frase, quando o código não vem", () => {
    expect(ehEmailNaoConfirmado(new Error("Email not confirmed"))).toBe(true);
    expect(ehEmailNaoConfirmado("Email not confirmed")).toBe(true);
  });

  it("não confunde com senha errada nem com nada", () => {
    expect(ehEmailNaoConfirmado(new Error("Invalid login credentials"))).toBe(false);
    expect(ehEmailNaoConfirmado(null)).toBe(false);
    expect(ehEmailNaoConfirmado({})).toBe(false);
  });

  it("a frase traduzida continua a mesma", () => {
    expect(mensagemDeAuth({ code: "email_not_confirmed", message: "Email not confirmed" })).toBe(
      "Confirme seu e-mail pelo link que enviamos antes de entrar."
    );
  });
});

describe("o link do e-mail que voltou com erro", () => {
  it("link vencido, no fragmento (fluxo implícito)", () => {
    const f = erroDoLink(
      "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
      ""
    );
    expect(f).toMatch(/expirou ou já foi usado/);
  });

  it("link vencido, na busca (fluxo PKCE)", () => {
    expect(erroDoLink("", "?error=access_denied&error_code=otp_expired")).toMatch(/expirou/);
  });

  it("outro erro do Auth vira a frase genérica, sem inglês", () => {
    expect(erroDoLink("#error=server_error&error_description=Database+error", "")).toBe(
      "Não foi possível abrir o link do e-mail. Tente entrar com seu e-mail e senha."
    );
  });

  // O app usa `?share=` e `#` para outras coisas: nada disso é erro.
  it("endereço sem erro de autenticação devolve null", () => {
    expect(erroDoLink("", "?share=5a000000-0000-0000-0000-00000000000a")).toBeNull();
    expect(erroDoLink("#estante", "")).toBeNull();
    expect(erroDoLink(undefined, undefined)).toBeNull();
  });
});
