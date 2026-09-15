import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";

vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: vi.fn(async (id, c) => c),
  atualizarConta: vi.fn(async () => {}),
  nickDisponivel: vi.fn(async () => true),
  conferirSenha: vi.fn(async () => true),
  alternarEstantePublica: vi.fn(async () => ({})),
  salvarInscricaoPush: vi.fn(async () => {}),
  sairDosOutrosAparelhos: vi.fn(async () => {}),
}));
vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import ConfiguracoesTab from "../ConfiguracoesTab";
import { LARGURA_DUPLA } from "../config/largura";

// ---------- o computador, no jsdom ----------
// O jsdom não tem `matchMedia`, e o `useTelaLarga` responde "estreito"
// nesse caso — é por isso que todos os outros testes da aba exercitam a
// forma do celular. Aqui a janela finge ser larga: só a consulta de
// `LARGURA_DUPLA` casa, o resto continua estreito.
const fingirLargura = (largura) => {
  window.matchMedia = (consulta) => {
    const piso = Number(/min-width:\s*(\d+)px/.exec(consulta)?.[1] || 0);
    return {
      matches: largura >= piso,
      media: consulta,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  };
};

const montar = (painelConfig = null) => {
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil: { user_id: "u1", username: "pietro", bio: "" },
    obras: [],
    toast: null,
    saindo: false,
    painelConfig,
  });
  return render(<ConfiguracoesTab />);
};

const categorias = () => within(screen.getByRole("list", { name: "Categorias" }));
// O título do PAINEL, e não qualquer `h2`: o modal de "Descartar
// alterações?" também tem um, e ele aparece por cima em dois testes.
const h2 = () => document.querySelector(".cab-painel-titulo");
const digitar = (id, valor) =>
  fireEvent.change(document.getElementById(id), { target: { value: valor } });

beforeEach(() => fingirLargura(LARGURA_DUPLA));
afterEach(() => {
  cleanup();
  delete window.matchMedia;
});

// ---------- índice e painel lado a lado ----------
// A partir de `LARGURA_DUPLA` a aba deixa de trocar o índice pelo painel:
// os dois ficam na tela, como a tela de Configurações do X no computador.
describe("Configurações no computador", () => {
  it("mostra o índice E um painel ao mesmo tempo", () => {
    montar();
    expect(screen.getByRole("list", { name: "Categorias" })).toBeTruthy();
    expect(document.querySelectorAll(".cab-painel-titulo")).toHaveLength(1);
  });

  // Sem escolha, a coluna da direita não fica em branco: mostra a
  // primeira linha. Só na tela — a loja continua sem painel.
  it("sem painel escolhido, mostra Sua conta sem mexer na loja", () => {
    montar();
    expect(h2().textContent).toBe("Sua conta");
    expect(useStore.getState().painelConfig).toBeNull();
    expect(
      categorias().getByRole("button", { name: "Sua conta" }).getAttribute("aria-current")
    ).toBe("true");
  });

  it("tocar numa linha troca o painel e marca a linha", () => {
    montar();
    fireEvent.click(categorias().getByRole("button", { name: "Privacidade" }));
    expect(h2().textContent).toBe("Privacidade");
    expect(useStore.getState().painelConfig).toBe("privacidade");
    const linha = categorias().getByRole("button", { name: "Privacidade" });
    expect(linha.getAttribute("aria-current")).toBe("true");
    expect(linha.classList.contains("ativa")).toBe(true);
    // e a anterior deixou de estar marcada
    expect(
      categorias().getByRole("button", { name: "Sua conta" }).getAttribute("aria-current")
    ).toBeNull();
  });

  // Não há para onde voltar: o índice já está ao lado.
  it("o painel não tem botão de voltar", () => {
    montar("dados");
    expect(screen.queryByRole("button", { name: /← Configurações/ })).toBeNull();
    expect(h2().textContent).toBe("Seus dados");
  });

  it("a busca continua levando ao campo, com o índice ao lado", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Buscar configuração"), {
      target: { value: "senha" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Trocar a senha" }));
    expect(h2().textContent).toBe("Segurança");
    expect(document.activeElement).toBe(document.getElementById("p-atual"));
  });

  // ---------- trocar de linha com rascunho pergunta antes ----------
  // No celular quem pergunta é o botão de voltar do painel. Aqui não há
  // botão de voltar, e a troca vem pela lista ao lado: sem a pergunta,
  // um nome digitado sumiria num toque em "Privacidade".
  it("com alteração não salva, trocar de linha pede confirmação", () => {
    montar();
    digitar("p-name", "Pietro Novo");
    fireEvent.click(categorias().getByRole("button", { name: "Privacidade" }));
    expect(screen.getByRole("dialog", { name: /descartar alterações/i })).toBeTruthy();
    // e o painel continua o mesmo por baixo
    expect(h2().textContent).toBe("Sua conta");
    expect(document.getElementById("p-name").value).toBe("Pietro Novo");
  });

  it("'Descartar' troca; 'Continuar editando' fica", () => {
    montar();
    digitar("p-name", "Pietro Novo");
    fireEvent.click(categorias().getByRole("button", { name: "Privacidade" }));
    fireEvent.click(screen.getByRole("button", { name: /continuar editando/i }));
    expect(h2().textContent).toBe("Sua conta");

    fireEvent.click(categorias().getByRole("button", { name: "Privacidade" }));
    fireEvent.click(screen.getByRole("button", { name: /^descartar$/i }));
    expect(h2().textContent).toBe("Privacidade");
  });

  it("sem alteração, trocar de linha não pergunta", () => {
    montar();
    fireEvent.click(categorias().getByRole("button", { name: "Aparência" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(h2().textContent).toBe("Aparência");
  });

  // Tocar na linha já aberta não é troca nenhuma — nem pergunta, nem
  // remonta o formulário.
  it("tocar na linha já aberta não pergunta nem apaga o que foi digitado", () => {
    montar();
    digitar("p-name", "Pietro Novo");
    fireEvent.click(categorias().getByRole("button", { name: "Sua conta" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.getElementById("p-name").value).toBe("Pietro Novo");
  });
});
