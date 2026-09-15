import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, fireEvent, screen } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
}));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";

const base = {
  user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
  perfil: null,
  obras: [],
  toast: null,
  painelConfig: null,
};

// A aba virou um índice: os campos da conta moram no painel "Sua conta",
// e é ele que se abre antes de procurar o campo. O que se mede não mudou.
const montar = () => {
  const tela = render(<ConfiguracoesTab />);
  fireEvent.click(screen.getByRole("button", { name: "Sua conta" }));
  return tela;
};

// O perfil chega do banco DEPOIS que a tela monta. Como os campos só
// liam o valor inicial, abrir Configurações nesse intervalo mostrava
// @nick e bio em branco — e salvar gravava o branco por cima da bio.
describe("Configurações com o perfil chegando depois", () => {
  beforeEach(() => useStore.setState(base));
  afterEach(cleanup);

  it("preenche os campos quando o perfil chega", () => {
    const { container } = montar();
    expect(container.querySelector("#p-nick").value).toBe("");

    act(() =>
      useStore.setState({
        perfil: { username: "pietro", bio: "Leio manhwa.", display_name: "Pietro P." },
      })
    );

    expect(container.querySelector("#p-nick").value).toBe("pietro");
    expect(container.querySelector("#p-bio").value).toBe("Leio manhwa.");
  });

  it("não atropela o que a pessoa já digitou", () => {
    const { container } = montar();
    fireEvent.change(container.querySelector("#p-bio"), { target: { value: "escrevendo agora" } });

    act(() => useStore.setState({ perfil: { username: "pietro", bio: "bio antiga" } }));

    expect(container.querySelector("#p-bio").value).toBe("escrevendo agora");
  });

  it("com o perfil já carregado, mostra desde o início", () => {
    useStore.setState({ ...base, perfil: { username: "pietro", bio: "Oi." } });
    const { container } = montar();
    expect(container.querySelector("#p-nick").value).toBe("pietro");
    expect(container.querySelector("#p-bio").value).toBe("Oi.");
  });
});
