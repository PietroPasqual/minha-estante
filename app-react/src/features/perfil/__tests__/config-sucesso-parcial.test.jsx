import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  atualizarConta: vi.fn(async () => ({ id: "u1", email: "novo@x.com" })),
  salvarPerfil: vi.fn(async (id, c) => ({ user_id: id, ...c })),
  buscarPerfil: vi.fn(async () => null),
  conferirSenha: vi.fn(async () => true),
  nickDisponivel: vi.fn(async () => true),
  salvarTitulo: vi.fn(async () => null),
  alternarEstantePublica: vi.fn(async () => ({})),
  girarLinkPublico: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));

import * as perfilService from "../../../services/perfilService";
import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";
import { avisoParcial } from "../config/useSalvarConta";

// ---------- Auth e `perfis` não são uma transação ----------
// "Salvar alterações" mexe em dois sistemas: a CONTA (nome, e-mail,
// senha, no Supabase Auth) e o PERFIL (nome exibido, @nick, bio, na
// tabela). Quando o primeiro passa e o segundo falha, o `catch` dizia
// "Não foi possível salvar" — que a pessoa lê como "nada mudou". Ela
// fechava o app achando que a senha velha ainda servia.

const aviso = () => {
  const t = useStore.getState().toast;
  return String(t?.msg || t || "");
};

// ---------- a navegação mudou; o comportamento, não ----------
// A aba virou um índice com painéis: a senha mora em "Segurança" e o
// nome, o e-mail e a bio em "Sua conta". Cada teste abre o painel em que
// os campos dele estão — pelo índice, como a pessoa faria — e o resto
// continua igual, porque as regras moram num hook só (`useSalvarConta`).
const montar = ({ email = "eu@x.com", painel = "seguranca" } = {}) => {
  useStore.setState({
    user: { id: "u1", email, user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "" },
    toast: null,
    saindo: false,
    painelConfig: null,
  });
  const tela = render(<ConfiguracoesTab />);
  fireEvent.click(
    screen.getByRole("button", { name: painel === "conta" ? "Sua conta" : "Segurança" })
  );
  return tela;
};

// Por id, e não por rótulo: "E-mail da conta" e "Confirmar nova senha"
// casam com mais de um texto da tela.
const digitar = (id, valor) =>
  fireEvent.change(document.getElementById(id), { target: { value: valor } });

const salvar = () => fireEvent.click(screen.getByRole("button", { name: /salvar alterações/i }));

beforeEach(() => {
  vi.clearAllMocks();
  perfilService.atualizarConta.mockResolvedValue({ id: "u1", email: "eu@x.com" });
  perfilService.salvarPerfil.mockImplementation(async (id, c) => ({ user_id: id, ...c }));
  perfilService.conferirSenha.mockResolvedValue(true);
  perfilService.nickDisponivel.mockResolvedValue(true);
});

afterEach(cleanup);

describe("a conta muda e o perfil falha", () => {
  beforeEach(() => {
    perfilService.salvarPerfil.mockRejectedValue(new Error("permission denied"));
  });

  it("o aviso diz que a SENHA já mudou", async () => {
    montar();
    digitar("p-atual", "velha123");
    digitar("p-pass", "NovaSenha1");
    digitar("p-pass2", "NovaSenha1");
    salvar();

    await waitFor(() => expect(aviso()).toMatch(/sua senha já foi alterada/i));
    expect(aviso(), "não disse que o perfil ficou de fora").toMatch(/perfil.*não foi salvo/i);
  });

  it("e nunca diz que nada foi salvo", async () => {
    montar();
    digitar("p-atual", "velha123");
    digitar("p-pass", "NovaSenha1");
    digitar("p-pass2", "NovaSenha1");
    salvar();

    await waitFor(() => expect(aviso()).toBeTruthy());
    expect(aviso(), "disse que nada mudou, com a senha já trocada").not.toMatch(
      /^não foi possível salvar/i
    );
  });

  // Na segunda tentativa `senhaAtual` já é a senha ANTIGA: a conferência
  // recusaria com "Senha atual incorreta" e ninguém entenderia por quê.
  it("os campos de senha são limpos para a próxima tentativa", async () => {
    montar();
    digitar("p-atual", "velha123");
    digitar("p-pass", "NovaSenha1");
    digitar("p-pass2", "NovaSenha1");
    salvar();

    await waitFor(() => expect(aviso()).toBeTruthy());
    expect(document.getElementById("p-atual").value).toBe("");
    expect(document.getElementById("p-pass").value).toBe("");
  });

  it("a segunda tentativa salva só o perfil, sem remexer na conta", async () => {
    montar();
    digitar("p-atual", "velha123");
    digitar("p-pass", "NovaSenha1");
    digitar("p-pass2", "NovaSenha1");
    salvar();
    await waitFor(() => expect(aviso()).toBeTruthy());

    perfilService.salvarPerfil.mockResolvedValue({ user_id: "u1" });
    perfilService.atualizarConta.mockClear();
    salvar();

    await waitFor(() => expect(aviso()).toMatch(/perfil atualizado/i));
    const chamada = perfilService.atualizarConta.mock.calls[0][0];
    expect(chamada.novaSenha, "tentou trocar a senha de novo").toBeUndefined();
  });

  it("com o e-mail, o aviso fala do e-mail", async () => {
    montar({ painel: "conta" });
    // O campo de senha atual só aparece depois que o e-mail muda.
    digitar("p-email", "outro@x.com");
    digitar("p-atual", "velha123");
    salvar();
    await waitFor(() => expect(aviso()).toMatch(/seu e-mail já foi alterado/i));
  });

  // Senha e e-mail deixaram de caber numa tela só (um mora em Segurança,
  // o outro em Sua conta), então a combinação não nasce mais de um
  // clique. A mensagem continua existindo para ela — a função é uma só
  // para os dois painéis —, e é aqui que se garante que ela ainda sabe
  // dizer as duas coisas com a concordância certa.
  it("senha e e-mail juntos aparecem os dois", () => {
    expect(avisoParcial({ senha: true, email: true })).toMatch(
      /sua senha e seu e-mail já foram alterados/i
    );
    expect(avisoParcial({ senha: true, email: true })).toMatch(/perfil.*não foi salvo/i);
  });

  // Sem senha nem e-mail, o que já foi para o Auth é o nome da conta.
  it("só o nome: o aviso fala do nome da conta", async () => {
    montar({ painel: "conta" });
    digitar("p-name", "Pietro Novo");
    salvar();
    await waitFor(() => expect(aviso()).toMatch(/o nome da conta já foi alterado/i));
    expect(aviso()).toMatch(/perfil.*não foi salvo/i);
  });
});

// ---------- as recusas que acontecem ANTES de tudo ----------
// Elas moram no mesmo `if` que agora também guarda a troca de e-mail, e
// reorganizar esse `if` sem teste seria trocar um defeito por outro.
describe("a senha nova é conferida antes de sair da tela", () => {
  it("senha fraca não vai para o servidor", async () => {
    montar();
    digitar("p-atual", "velha123");
    digitar("p-pass", "abc");
    digitar("p-pass2", "abc");
    salvar();
    await waitFor(() => expect(aviso()).toBeTruthy());
    expect(perfilService.atualizarConta).not.toHaveBeenCalled();
  });

  it("senhas diferentes também não", async () => {
    montar();
    digitar("p-atual", "velha123");
    digitar("p-pass", "NovaSenha1");
    digitar("p-pass2", "NovaSenha2");
    salvar();
    await waitFor(() => expect(aviso()).toMatch(/não conferem/i));
    expect(perfilService.atualizarConta).not.toHaveBeenCalled();
  });
});

// ---------- trocar o e-mail também pede a senha atual ----------
// O e-mail é para onde vai a recuperação de senha: trocá-lo muda quem
// pode reentrar na conta. Isso não pedia confirmação nenhuma.
describe("reautenticação para trocar o e-mail", () => {
  it("sem a senha atual, a troca nem sai", async () => {
    montar({ painel: "conta" });
    digitar("p-email", "outro@x.com");
    salvar();
    await waitFor(() => expect(aviso()).toMatch(/digite a senha atual/i));
    expect(perfilService.atualizarConta).not.toHaveBeenCalled();
  });

  it("senha atual errada barra a troca", async () => {
    perfilService.conferirSenha.mockResolvedValue(false);
    montar({ painel: "conta" });
    digitar("p-email", "outro@x.com");
    digitar("p-atual", "chute");
    salvar();
    await waitFor(() => expect(aviso()).toMatch(/senha atual incorreta/i));
    expect(perfilService.atualizarConta).not.toHaveBeenCalled();
  });

  it("com a senha certa, a troca vai", async () => {
    montar({ painel: "conta" });
    digitar("p-email", "outro@x.com");
    digitar("p-atual", "velha123");
    salvar();
    await waitFor(() => expect(perfilService.atualizarConta).toHaveBeenCalled());
    expect(perfilService.atualizarConta.mock.calls[0][0].novoEmail).toBe("outro@x.com");
  });

  // Salvar só o nome ou a bio continua sendo um clique, sem senha.
  it("salvar só o perfil não pede senha nenhuma", async () => {
    montar({ painel: "conta" });
    digitar("p-name", "Pietro Novo");
    salvar();
    await waitFor(() => expect(aviso()).toMatch(/perfil atualizado/i));
    expect(perfilService.conferirSenha).not.toHaveBeenCalled();
  });
});

// A conta muda e a tela toda se desenha a partir do `user` da loja.
describe("o Auth é relido depois de mudar", () => {
  it("o user da loja recebe o que o Auth devolveu", async () => {
    perfilService.atualizarConta.mockResolvedValue({
      id: "u1",
      email: "eu@x.com",
      user_metadata: { display_name: "Pietro Novo" },
    });
    montar({ painel: "conta" });
    digitar("p-name", "Pietro Novo");
    salvar();
    await waitFor(() =>
      expect(useStore.getState().user.user_metadata.display_name).toBe("Pietro Novo")
    );
  });
});
