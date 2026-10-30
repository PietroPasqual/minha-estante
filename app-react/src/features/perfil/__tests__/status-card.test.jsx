import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const salvarAparencia = vi.hoisted(() => vi.fn());
vi.mock("../../../services/perfilService", () => ({
  salvarAparencia: (...a) => salvarAparencia(...a),
}));

import { useStore } from "../../../store/useStore";
import StatusCard from "../config/StatusCard";
import NomeComSelo from "../../../components/NomeComSelo";

const obra = (id, name, extra = {}) => ({
  id,
  name,
  tags: [],
  status: "lendo",
  cover_url: null,
  ...extra,
});

const montar = ({ perfil = {}, obras = [], leituras = [] } = {}) => {
  useStore.setState({
    user: { id: "eu", user_metadata: { display_name: "Ana" } },
    perfil: {
      user_id: "eu",
      status_emoji: null,
      status_texto: null,
      status_expira_em: null,
      ...perfil,
    },
    obras,
    leituras,
    toast: null,
  });
  return render(<StatusCard />);
};

const botao = (nome) => screen.getByRole("button", { name: nome });
const campoTexto = () => screen.getByLabelText("Texto do status");
const toast = () => String(useStore.getState().toast?.msg || "");
const daqui = (ms) => new Date(Date.now() + ms).toISOString();

beforeEach(() => {
  vi.clearAllMocks();
  salvarAparencia.mockImplementation(async (id, campos) => ({
    ...useStore.getState().perfil,
    ...campos,
  }));
});
afterEach(cleanup);

describe("publicar um status", () => {
  it("grava emoji, texto e prazo juntos", async () => {
    montar();
    fireEvent.click(botao("Emoji 🔥"));
    fireEvent.change(campoTexto(), { target: { value: "maratonando" } });
    fireEvent.click(botao("Publicar status"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    const [, campos] = salvarAparencia.mock.calls[0];
    expect(campos.status_emoji).toBe("🔥");
    expect(campos.status_texto).toBe("maratonando");
    expect(campos.status_expira_em).toBeTruthy();
  });

  // ---------- as três colunas andam juntas ----------
  // O CHECK do banco recusa prazo sem conteúdo tanto quanto conteúdo sem
  // prazo. Limpar uma só deixaria a linha inválida.
  it("limpar apaga as três", async () => {
    montar({ perfil: { status_emoji: "🔥", status_texto: "oi", status_expira_em: daqui(864e5) } });
    fireEvent.click(botao("Limpar status"));
    await waitFor(() =>
      expect(salvarAparencia).toHaveBeenCalledWith("eu", {
        status_emoji: null,
        status_texto: null,
        status_expira_em: null,
      })
    );
  });

  it("sem conteúdo não dá para publicar", () => {
    montar();
    expect(botao("Publicar status").disabled).toBe(true);
  });

  it("só emoji basta", () => {
    montar();
    fireEvent.click(botao("Emoji ☕"));
    expect(botao("Publicar status").disabled).toBe(false);
  });

  // "Limpar" só existe quando há o que limpar.
  it("sem status publicado não há botão de limpar", () => {
    montar();
    expect(screen.queryByRole("button", { name: "Limpar status" })).toBeNull();
  });
});

describe("o que o banco recusaria, a tela recusa antes", () => {
  it("dois emoji no campo livre travam o botão", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Outro emoji"), { target: { value: "📖🔥" } });
    expect(botao("Publicar status").disabled).toBe(true);
    expect(document.body.textContent).toContain("Só um emoji");
  });

  it("letra no campo de emoji também", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Outro emoji"), { target: { value: "A" } });
    expect(botao("Publicar status").disabled).toBe(true);
  });

  // Emoji composto PASSA: 👨‍👩‍👧 é um grafema, ainda que o Postgres o
  // veja como cinco pontos de código.
  it("emoji composto passa", () => {
    montar();
    fireEvent.change(screen.getByLabelText("Outro emoji"), { target: { value: "👨‍👩‍👧" } });
    expect(botao("Publicar status").disabled).toBe(false);
  });

  // O `maxLength` corta em silêncio; o contador é `aria-live` por isso.
  it("o campo não deixa passar de 60", () => {
    montar();
    expect(campoTexto().getAttribute("maxLength")).toBe("60");
  });
});

// ---------- o caso comum num toque ----------
describe("a sugestão da obra em Lendo agora", () => {
  it("preenche emoji e texto", () => {
    montar({
      obras: [obra("o1", "Berserk")],
      leituras: [{ obra_id: "o1", created_at: daqui(-1000) }],
    });
    fireEvent.click(botao("📖 lendo Berserk"));
    expect(campoTexto().value).toBe("lendo Berserk");
  });

  it("a escolha manual vence a automática", () => {
    montar({
      perfil: { lendo_agora: "o2" },
      obras: [obra("o1", "Berserk"), obra("o2", "Frieren")],
      leituras: [{ obra_id: "o1", created_at: daqui(-1000) }],
    });
    expect(botao("📖 lendo Frieren")).toBeTruthy();
  });

  it("sem obra nenhuma o botão não existe", () => {
    montar();
    expect(screen.queryByText(/lendo /)).toBeNull();
  });
});

describe("banco sem a migração", () => {
  it("a mensagem diz QUAL arquivo falta", async () => {
    salvarAparencia.mockRejectedValue({
      code: "42703",
      message: "column status_emoji does not exist",
    });
    montar();
    fireEvent.click(botao("Emoji 🔥"));
    fireEvent.click(botao("Publicar status"));
    await waitFor(() => expect(toast()).toContain("supabase/perfil-fase-2.sql"));
  });
});

// ---------- o status some sem esperar recarregar ----------
// Quem deixou a aba aberta desde as 17h veria, às 19h, um status que
// venceu às 18h.
describe("o que a tela mostra", () => {
  it("status válido aparece com emoji e texto", () => {
    render(<NomeComSelo nome="Ana" status={{ emoji: "🔥", texto: "maratonando" }} />);
    expect(document.body.textContent).toContain("maratonando");
  });

  it("no feed sobra o emoji, e a frase fica para quem ouve", () => {
    const { container } = render(
      <NomeComSelo nome="Ana" status={{ emoji: "🔥", texto: "maratonando" }} statusSoEmoji />
    );
    expect(container.querySelector(".selo-status-txt")).toBeNull();
    // Continua no DOM, escondida: o corte é do OLHO, não da informação.
    expect(container.querySelector(".sr-only:last-of-type").textContent).toBe("maratonando");
  });

  it("e o title devolve a frase inteira", () => {
    const { container } = render(
      <NomeComSelo nome="Ana" status={{ emoji: "🔥", texto: "maratonando" }} statusSoEmoji />
    );
    expect(container.querySelector(".selo-status").getAttribute("title")).toBe("🔥 maratonando");
  });

  it("sem status, nada é desenhado", () => {
    const { container } = render(<NomeComSelo nome="Ana" />);
    expect(container.querySelector(".selo-status")).toBeNull();
  });
});

// ---------- "para sempre" ----------
// O prazo era obrigatório, com CHECK no banco. O dono pediu a opção na
// primeira vez que usou o recurso; o que se guarda aqui é que ela grava
// NULO — e não uma data distante, que o CHECK de sete dias recusaria.
describe("o prazo para sempre", () => {
  it("aparece entre os prazos", () => {
    montar();
    expect(botao("Para sempre")).toBeTruthy();
  });

  it("grava prazo nulo", async () => {
    montar();
    fireEvent.change(campoTexto(), { target: { value: "lendo sempre" } });
    fireEvent.click(botao("Para sempre"));
    fireEvent.click(botao("Publicar status"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    const [, campos] = salvarAparencia.mock.calls[0];
    expect(campos.status_texto).toBe("lendo sempre");
    expect(campos.status_expira_em).toBeNull();
  });

  it("e o status publicado assim continua na tela", async () => {
    montar({
      perfil: { status_emoji: "📖", status_texto: "sempre lendo", status_expira_em: null },
    });
    render(<NomeComSelo nome="Ana" status={{ emoji: "📖", texto: "sempre lendo" }} />);
    expect(screen.getAllByText("sempre lendo").length).toBeGreaterThan(0);
  });
});

// ---------- "para sempre" sobrevive à correção de uma palavra ----------
// O prazo nascia sempre em "Hoje": quem voltava só para corrigir o texto
// de um status sem prazo saía com ele vencendo às 23:59, sem perceber.
describe("editar um status que já está no ar", () => {
  it("um status 'para sempre' continua 'para sempre'", async () => {
    montar({ perfil: { status_emoji: "📖", status_texto: "lendo Berserk" } });
    expect(botao("Para sempre").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/não expira/)).toBeTruthy();
    fireEvent.change(campoTexto(), { target: { value: "relendo Berserk" } });
    fireEvent.click(botao("Publicar status"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalled());
    expect(salvarAparencia.mock.calls[0][1].status_expira_em).toBeNull();
  });

  it("um status com prazo diz quando some", () => {
    montar({
      perfil: { status_emoji: "🔥", status_texto: "maratonando", status_expira_em: daqui(3600e3) },
    });
    expect(screen.getByText(/No ar:.*some (às|em)/)).toBeTruthy();
  });
});
