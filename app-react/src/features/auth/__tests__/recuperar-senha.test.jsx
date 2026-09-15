import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const atualizarConta = vi.fn(async () => ({}));
vi.mock("../../../services/perfilService", () => ({
  atualizarConta: (...a) => atualizarConta(...a),
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} }, semCredenciais: false }));

import { useStore } from "../../../store/useStore";
import RecoveryModal from "../RecoveryModal";

beforeEach(() => {
  atualizarConta.mockClear();
  atualizarConta.mockResolvedValue({});
  useStore.setState({ user: { id: "u1", email: "p@x.com" }, toast: null });
});
afterEach(cleanup);

const digitar = (senha) => {
  fireEvent.change(document.getElementById("rec-pass"), { target: { value: senha } });
  fireEvent.change(document.getElementById("rec-pass2"), { target: { value: senha } });
};

const salvar = async () => {
  await act(async () => {
    fireEvent.click(screen.getByText(/salvar nova senha/i));
  });
};

// ---------- a terceira tela que pede senha ----------
// As outras duas (entrada e Configurações) já passavam por lib/senha.js.
// Esta ficou para trás e conferia só o tamanho — e é a pior das três para
// falhar: quem chega aqui veio pelo link de recuperação, está trancado
// para fora da conta e não tem alternativa.
describe("definir nova senha pelo link de recuperação", () => {
  it("senha só de letras nem chega a ir para a rede", async () => {
    render(<RecoveryModal />);
    digitar("senhasenha");
    await salvar();

    expect(atualizarConta).not.toHaveBeenCalled();
    expect(screen.getByText(/pelo menos um número/i)).toBeTruthy();
  });

  it("senha com letra e número segue", async () => {
    render(<RecoveryModal />);
    digitar("senha1");
    await salvar();

    expect(atualizarConta).toHaveBeenCalledWith({ novaSenha: "senha1" });
  });

  it("a dica embaixo do campo diz as duas exigências", () => {
    render(<RecoveryModal />);
    const campo = document.getElementById("rec-pass");
    expect(campo.placeholder).toMatch(/letras/i);
    expect(campo.placeholder).toMatch(/números/i);
  });

  // A tradução do "same password" estava escrita à mão aqui também — a
  // terceira cópia da mesma regra.
  it("o erro do servidor sai em português", async () => {
    atualizarConta.mockRejectedValueOnce(
      new Error("New password should be different from the old password.")
    );
    render(<RecoveryModal />);
    digitar("senha1");
    await salvar();

    expect(screen.getByText(/diferente da atual/i)).toBeTruthy();
  });
});

// ---------- o teste que existe para não haver uma QUARTA ----------
// Três telas pedem senha, e três vezes uma delas ficou para trás quando a
// regra mudou: a tradução do erro nasceu só em Configurações, a regra de
// letra+número nasceu sem a recuperação, e a dica do campo ficou
// desencontrada nas três.
//
// Este teste é grosseiro de propósito: lê o código como texto e exige que
// toda tela com campo de senha passe pela porta única. Qualquer coisa
// mais esperta deixaria passar exatamente o caso que já aconteceu —
// alguém escrever `length < 6` à mão numa tela nova.
describe("toda tela que pede senha usa a mesma porta", () => {
  const raiz = resolve(process.cwd(), "src/features");

  const arquivos = [];
  const varrer = (dir) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const caminho = resolve(dir, item.name);
      if (item.isDirectory()) {
        if (item.name !== "__tests__") varrer(caminho);
      } else if (item.name.endsWith(".jsx")) {
        arquivos.push(caminho);
      }
    }
  };
  varrer(raiz);

  // ---------- o detector, que já nasceu cego uma vez ----------
  // A primeira versão procurava `type="password"` literal e achou 2 das 3
  // telas — deixando de fora justamente a de CADASTRO. As três escrevem
  // `type={ver ? "text" : "password"}`, porque todas têm o olhinho de
  // mostrar a senha.
  //
  // Ou seja: o teste que existe para impedir que uma tela fique de fora
  // ficou ele mesmo com uma tela de fora. Só apareceu ao listar o que ele
  // tinha encontrado — e é por isso que a contagem abaixo é fixa em vez
  // de "mais de uma".
  const comSenha = arquivos.filter((f) => {
    const src = readFileSync(f, "utf8");
    return /type=\{[^}]*password/.test(src) || /type="password"/.test(src);
  });

  // Número exato, e não `> 1`: se alguém acrescentar uma quarta tela de
  // senha, este teste cai e obriga a decidir conscientemente — em vez de
  // a tela nova entrar sem ninguém conferir se ela usa a porta única.
  // Se você chegou aqui por causa disso: confira a tela nova e suba o
  // número.
  //
  // A quinta chegou quando Configurações virou índice e painéis: a troca
  // de senha ficou em `PainelSeguranca`, e a senha atual que confirma a
  // troca de e-mail em `PainelConta`. Os dois usam o mesmo
  // `useSalvarConta`, que é quem passa por lib/senha.js — conferido.
  it("são exatamente 5 telas com campo de senha", () => {
    expect(comSenha.map((f) => f.slice(f.indexOf("features"))).sort()).toEqual([
      "features/auth/AuthScreen.jsx",
      "features/auth/RecoveryModal.jsx",
      "features/perfil/ApagarContaCard.jsx",
      "features/perfil/config/PainelConta.jsx",
      "features/perfil/config/PainelSeguranca.jsx",
    ]);
  });

  // ---------- DEFINIR uma senha não é CONFERIR a que já existe --------
  // A quarta tela chegou com a exclusão de conta, e ela quebrou a regra
  // antiga pelo motivo certo: ela não define senha nenhuma. Só
  // reautentica, com `conferirSenha`, antes de um ato irreversível.
  //
  // Obrigá-la a passar pelo `lib/senha.js` seria pior do que inútil.
  // O `problemaNaSenha` exige letra E número — regra de senha NOVA. Quem
  // criou a conta antes dela tem uma senha que não passa, e recusá-la
  // aqui trancaria a pessoa fora da própria exclusão, com a senha certa
  // na mão.
  //
  // Então a trava passa a distinguir as duas coisas em vez de tratá-las
  // como uma. Quem DEFINE tem `novaSenha` no arquivo; quem só confere,
  // não. A propriedade que importa — nenhuma tela nova entra sem alguém
  // olhar — continua valendo, porque a contagem exata acima não mudou de
  // natureza.
  const define = (src) => /novaSenha/.test(src) || !/conferirSenha/.test(src);

  for (const arquivo of comSenha) {
    const nome = arquivo.slice(arquivo.indexOf("features"));
    const src = readFileSync(arquivo, "utf8");

    if (define(src)) {
      it(`${nome} não escreve a regra de senha à mão`, () => {
        // o número 6 solto numa comparação é a regra duplicada
        expect(src).not.toMatch(/\.length\s*<\s*6/);
        expect(src).toMatch(/from "(\.\.\/)+lib\/senha"/);
      });
    } else {
      it(`${nome} só confere a senha, e não inventa regra para ela`, () => {
        // Nem a regra à mão, nem a regra de senha nova: uma tela de
        // reautenticação que valida formato recusa senha legítima.
        expect(src).not.toMatch(/\.length\s*<\s*6/);
        expect(src).not.toMatch(/problemaNaSenha/);
        expect(src).toMatch(/conferirSenha/);
      });
    }
  }
});
