import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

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
import { buscarTermos, TERMOS } from "../config/termos";
import { PAINEIS_CONFIG } from "../../../lib/rota";

const montar = () => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "" },
    obras: [],
    toast: null,
    saindo: false,
    painelConfig: null,
  });
  return render(<ConfiguracoesTab />);
};

const buscar = (texto) =>
  fireEvent.change(screen.getByLabelText("Buscar configuração"), { target: { value: texto } });

const resultados = () => screen.queryByRole("list", { name: "Resultados da busca" });

afterEach(cleanup);

// ---------- a busca do índice ----------
// Quem abre Configurações costuma saber o que procura. Digitar filtra os
// termos de todos os painéis e mostra cada um como uma linha: o campo por
// título, o painel por descrição. Tocar abre o painel E pousa no campo.
describe("buscar uma configuração", () => {
  it("'senha' encontra Segurança", () => {
    montar();
    buscar("senha");
    const lista = resultados();
    expect(lista).toBeTruthy();
    expect(lista.textContent).toMatch(/em Segurança/);
  });

  it("'estante' encontra Privacidade", () => {
    montar();
    buscar("estante");
    expect(resultados().textContent).toMatch(/em Privacidade/);
  });

  it("'xyz' mostra o vazio, com o caminho de volta", () => {
    montar();
    buscar("xyz");
    expect(resultados()).toBeNull();
    expect(screen.getByText(/nada com esse nome/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /limpar a busca/i }));
    expect(screen.getByRole("list", { name: "Categorias" })).toBeTruthy();
  });

  // Sem acento e sem caixa: "PUBLICO" acha "público" e "Estante pública",
  // "EMAIL" acha "E-mail da conta".
  it("ignora acento e caixa", () => {
    montar();
    buscar("PUBLICO");
    expect(resultados().textContent).toMatch(/em Privacidade/);
    buscar("EMAIL");
    expect(resultados().textContent).toMatch(/E-mail da conta/);
  });

  it("tocar no resultado abre o painel e foca o campo", () => {
    montar();
    buscar("senha");
    fireEvent.click(screen.getByRole("button", { name: "Trocar a senha" }));
    expect(useStore.getState().painelConfig).toBe("seguranca");
    expect(document.activeElement).toBe(document.getElementById("p-atual"));
  });

  // O rótulo de um grupo é um `span`, que não recebe foco: quem recebe é
  // o primeiro controle do `.field` em volta.
  it("um termo de grupo foca o primeiro controle do grupo", () => {
    montar();
    buscar("tema escuro");
    fireEvent.click(screen.getByRole("button", { name: "Tema" }));
    expect(useStore.getState().painelConfig).toBe("aparencia");
    // O primeiro dos três chips de tema (Claro, Escuro, Do aparelho).
    expect(document.activeElement.closest('[role="group"]').getAttribute("aria-labelledby")).toBe(
      "g-aparencia"
    );
  });
});

// ---------- a lista de termos é conferível ----------
describe("os termos", () => {
  it("todos apontam para um painel que existe", () => {
    for (const t of TERMOS) expect(PAINEIS_CONFIG).toContain(t.painel);
  });

  it("todos têm rótulo, sinônimos e campo", () => {
    for (const t of TERMOS) {
      expect(t.rotulo.length).toBeGreaterThan(0);
      expect(Array.isArray(t.sinonimos)).toBe(true);
      expect(t.campo.length).toBeGreaterThan(0);
    }
  });

  // A linha de Notificações some sem suporte; a busca não pode levar a
  // um painel que o índice não oferece.
  it("só devolve painéis que estão no índice", () => {
    const semNotificacao = PAINEIS_CONFIG.filter((p) => p !== "notificacoes");
    expect(buscarTermos("notificação", semNotificacao)).toEqual([]);
    expect(buscarTermos("notificação", PAINEIS_CONFIG).length).toBeGreaterThan(0);
  });

  it("texto vazio não devolve nada", () => {
    expect(buscarTermos("   ", PAINEIS_CONFIG)).toEqual([]);
  });
});

// ---------- o que os painéis novos ganharam ----------
// Moldura, insígnias, status, vitrines e o resto nasceram com `id` no
// JSX e ficaram de fora do índice — a busca respondia "Nada com esse
// nome" para o que estava ali na tela.
describe("a busca acha os cartões de personalização", () => {
  const painelDe = (texto) => buscarTermos(texto, PAINEIS_CONFIG).map((t) => t.painel);

  it.each([
    ["moldura", "aparencia"],
    ["insignia", "aparencia"],
    ["status", "aparencia"],
    ["vitrine", "aparencia"],
    ["maratona", "aparencia"],
    ["destaques", "aparencia"],
    ["nivel", "privacidade"],
    ["for you", "privacidade"],
    ["foto", "conta"],
    ["orfas", "dados"],
  ])("'%s' leva a %s", (texto, painel) => {
    expect(painelDe(texto)).toContain(painel);
  });

  it("nenhum campo aparece duas vezes", () => {
    const campos = TERMOS.map((t) => t.campo);
    expect(new Set(campos).size).toBe(campos.length);
  });
});
