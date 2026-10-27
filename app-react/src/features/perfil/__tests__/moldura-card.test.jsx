import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const salvarAparencia = vi.hoisted(() => vi.fn());
vi.mock("../../../services/perfilService", () => ({
  salvarAparencia: (...a) => salvarAparencia(...a),
}));

import { useStore } from "../../../store/useStore";
import MolduraCard from "../config/MolduraCard";
import { MOLDURAS } from "../../../lib/molduras";

const obra = (id) => ({ id, name: id, tags: [], status: "lendo", cover_url: null });

const seguidos = (dias) => {
  const saida = [];
  for (let i = 1; i <= dias; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    saida.push({ created_at: d.toISOString(), delta: 1 });
  }
  return saida;
};

const montar = ({ perfil = {}, obras = [obra("o1")], leituras = [], cedidas = [] } = {}) => {
  useStore.setState({
    user: { id: "eu", user_metadata: { display_name: "Ana" } },
    perfil: { user_id: "eu", moldura: null, cor_destaque: null, ...perfil },
    obras,
    leituras,
    moldurasCedidas: cedidas,
    toast: null,
  });
  return render(<MolduraCard />);
};

// ---------- pelo nome EXATO, e não por regex ----------
// `/Anel/i` casa com "Anel" e com "Anel duplo", e o erro que isso dá
// ("found multiple elements") não diz que a culpa é do teste. O nome
// visível está num `.moldura-nome` próprio; daí sobe-se para o botão.
const opcao = (nome) => {
  const rotulo = [...document.querySelectorAll(".moldura-nome")].find(
    (n) => n.textContent === nome
  );
  if (!rotulo) throw new Error(`não achei a moldura "${nome}" na grade`);
  return rotulo.closest("button");
};
const toast = () => String(useStore.getState().toast?.msg || "");

beforeEach(() => {
  vi.clearAllMocks();
  salvarAparencia.mockImplementation(async (id, campos) => ({
    ...useStore.getState().perfil,
    ...campos,
  }));
});
afterEach(cleanup);

// ---------- esconder o que não se tem some com o convite ----------
// Uma grade só com as liberadas parece completa, e ninguém procura o que
// não sabe que existe. As oito aparecem; a trancada vem apagada, com o
// cadeado e o quanto falta.
describe("as oito aparecem, liberadas ou não", () => {
  it("a grade mostra todas as que se ganham", () => {
    montar();
    for (const m of MOLDURAS.filter((m) => !m.requisito.cortesia)) {
      expect(opcao(m.nome)).toBeTruthy();
    }
  });

  // ---------- menos a de presente ----------
  // A Soneca não se conquista (ver lib/molduras.js): trancada na grade,
  // ela seria um convite para algo que não há como ganhar.
  // O Inverno também (ver o fim deste arquivo).
  it("a de presente não aparece para quem não a ganhou", () => {
    montar();
    const nomes = [...document.querySelectorAll(".moldura-nome")].map((n) => n.textContent);
    expect(nomes).not.toContain("Soneca");
    expect(nomes).not.toContain("Inverno");
  });

  it("e aparece, liberada, para quem ganhou", () => {
    montar({ obras: [], cedidas: ["soneca"] });
    expect(opcao("Soneca").disabled).toBe(false);
  });

  it("a trancada é um botão desativado", () => {
    montar({ obras: [] });
    expect(opcao("Chama").disabled).toBe(true);
  });

  it("a liberada não é", () => {
    montar({ obras: [obra("o1")] });
    expect(opcao("Anel").disabled).toBe(false);
  });

  it("a trancada diz o requisito e o quanto falta", () => {
    montar({ obras: [obra("o1")], leituras: seguidos(3) });
    const botao = opcao("Tracejada");
    expect(botao.textContent).toContain("7 dias seguidos de leitura");
    expect(botao.textContent).toContain("3/7");
  });
});

describe("escolher e desescolher", () => {
  it("clicar grava a moldura", async () => {
    montar();
    fireEvent.click(opcao("Anel"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { moldura: "anel" }));
  });

  // Mesmo gesto da paleta de cores: clicar na escolhida desliga. Evita
  // um botão "sem moldura" que só existiria para desfazer.
  it("clicar na já escolhida desliga", async () => {
    montar({ perfil: { moldura: "anel" } });
    fireEvent.click(opcao("Anel"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { moldura: null }));
  });

  // O estado vai no `aria-pressed` e não só na borda: quem não distingue
  // a borda mais escura precisa de outro caminho.
  it("a escolhida se anuncia", () => {
    montar({ perfil: { moldura: "anel" } });
    expect(opcao("Anel").getAttribute("aria-pressed")).toBe("true");
    expect(opcao("Grade").getAttribute("aria-pressed")).toBe("false");
  });
});

// ---------- o banco guarda a escolha; o direito é recalculado ----------
describe("uma moldura que deixou de valer", () => {
  it("não aparece como escolhida", () => {
    // Grade pede 10 obras; a estante tem uma.
    montar({ perfil: { moldura: "pontilhada" }, obras: [obra("o1")] });
    expect(opcao("Grade").getAttribute("aria-pressed")).toBe("false");
  });

  // E a escolha CONTINUA no banco, para voltar sozinha se a obra voltar.
  // Por isso o teste olha o `aria-pressed` e não o perfil.
  it("e não é apagada do perfil por conta própria", () => {
    montar({ perfil: { moldura: "pontilhada" }, obras: [obra("o1")] });
    expect(useStore.getState().perfil.moldura).toBe("pontilhada");
    expect(salvarAparencia).not.toHaveBeenCalled();
  });
});

// ---------- o app roda antes da migração ----------
// Quem não rodou o SQL vê o PostgREST recusar com 42703. "Erro ao
// salvar" mandaria a pessoa procurar defeito onde não há.
describe("banco sem a migração", () => {
  it("a mensagem diz QUAL arquivo falta", async () => {
    salvarAparencia.mockRejectedValue({ code: "42703", message: "column moldura does not exist" });
    montar();
    fireEvent.click(opcao("Anel"));
    await waitFor(() => expect(toast()).toContain("supabase/perfil-fase-2.sql"));
  });

  it("e a escolha volta ao que era", async () => {
    salvarAparencia.mockRejectedValue({ code: "42703", message: "column moldura does not exist" });
    montar({ perfil: { moldura: null } });
    fireEvent.click(opcao("Anel"));
    await waitFor(() => expect(useStore.getState().perfil.moldura).toBeNull());
  });

  // A Soneca chegou depois: com a coluna no lugar e a lista velha no
  // banco, quem recusa é o CHECK — e o arquivo que falta é outro.
  it("a moldura nova aponta a migração dela", async () => {
    salvarAparencia.mockRejectedValue({
      code: "23514",
      message: 'new row for relation "perfis" violates check constraint "perfis_moldura_valida"',
    });
    montar({ cedidas: ["soneca"] });
    fireEvent.click(opcao("Soneca"));
    await waitFor(() => expect(toast()).toContain("supabase/moldura-soneca.sql"));
  });

  it("erro comum não culpa a migração", async () => {
    salvarAparencia.mockRejectedValue(new Error("rede caiu"));
    montar();
    fireEvent.click(opcao("Anel"));
    await waitFor(() => expect(toast()).toContain("Não foi possível salvar"));
  });
});

// ---------- a cortesia do painel (supabase/molduras-cedidas.sql) ----------
describe("a moldura cedida pelo painel", () => {
  it("abre o botão sem conquista nem sequência, e sem o 'quanto falta'", () => {
    montar({ obras: [], cedidas: ["chama"] });
    const botao = opcao("Chama");
    expect(botao.disabled).toBe(false);
    expect(botao.textContent).not.toContain("100 dias");
    // as outras continuam trancadas
    expect(opcao("Sombra").disabled).toBe(true);
  });

  it("com todas cedidas, nenhuma fica trancada", () => {
    montar({ obras: [], cedidas: MOLDURAS.map((m) => m.id) });
    for (const m of MOLDURAS) expect(opcao(m.nome).disabled).toBe(false);
  });

  it("a cedida guardada aparece como escolhida", () => {
    montar({ obras: [], perfil: { moldura: "sombra" }, cedidas: ["sombra"] });
    expect(opcao("Sombra").getAttribute("aria-pressed")).toBe("true");
  });

  it("escolher uma cedida grava como qualquer outra", async () => {
    montar({ obras: [], cedidas: ["sombra"] });
    fireEvent.click(opcao("Sombra"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { moldura: "sombra" }));
  });
});

// ---------- a Árvore chegou depois ----------
// Banco sem a `supabase/moldura-arvore.sql` recusa a escolha pelo CHECK
// da moldura (23514), e o aviso aponta esse arquivo — e não o
// perfil-fase-2.sql inteiro, que é o de quem não tem moldura nenhuma.
describe("a Árvore sem a migração dela", () => {
  const umMesAtras = () => new Date(Date.now() - 40 * 86400000).toISOString();

  it("desfaz a escolha e aponta a migração da Árvore", async () => {
    salvarAparencia.mockRejectedValue({
      code: "23514",
      message: 'new row for relation "perfis" violates check constraint "perfis_moldura_valida"',
    });
    montar({ obras: [{ ...obra("o1"), created_at: umMesAtras() }] });
    fireEvent.click(opcao("Árvore"));
    await waitFor(() => expect(toast()).toMatch(/moldura-arvore\.sql/));
    expect(useStore.getState().perfil.moldura).toBe(null);
  });

  it("a cor da moldura recusada continua apontando a migração das cores", async () => {
    salvarAparencia.mockRejectedValue({
      code: "23514",
      message: 'violates check constraint "perfis_moldura_cor_valida"',
    });
    montar({ obras: [{ ...obra("o1"), created_at: umMesAtras() }] });
    fireEvent.click(opcao("Árvore"));
    await waitFor(() => expect(toast()).toMatch(/cores-preto-e-branco\.sql/));
  });
});

// ---------- o Vampiro ----------
// Libera com "Além do horizonte" (5000 entre capítulo, episódio, página e
// minuto). Banco sem a `supabase/moldura-vampiro.sql` recusa pelo CHECK
// da moldura, e o aviso aponta esse arquivo.
describe("o Vampiro", () => {
  const leuMuito = () => [{ ...obra("o1"), chapter: 5000 }];

  it("fica trancado antes de 5000", () => {
    montar({ obras: [{ ...obra("o1"), chapter: 4999 }] });
    expect(opcao("Vampiro").disabled).toBe(true);
  });

  it("libera em 5000 e salva", async () => {
    montar({ obras: leuMuito() });
    fireEvent.click(opcao("Vampiro"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { moldura: "vampiro" }));
  });

  it("sem a migração dele, desfaz a escolha e aponta o arquivo", async () => {
    salvarAparencia.mockRejectedValue({
      code: "23514",
      message: 'new row for relation "perfis" violates check constraint "perfis_moldura_valida"',
    });
    montar({ obras: leuMuito() });
    fireEvent.click(opcao("Vampiro"));
    await waitFor(() => expect(toast()).toMatch(/moldura-vampiro\.sql/));
    expect(useStore.getState().perfil.moldura).toBe(null);
  });
});

// ---------- o Inverno ----------
// Só de presente, como a Soneca. Banco sem a `supabase/moldura-inverno.sql`
// recusa pelo CHECK da moldura, e o aviso aponta esse arquivo.
describe("o Inverno", () => {
  it("aparece, liberado, para quem ganhou — e salva", async () => {
    montar({ obras: [], cedidas: ["inverno"] });
    expect(opcao("Inverno").disabled).toBe(false);
    fireEvent.click(opcao("Inverno"));
    await waitFor(() => expect(salvarAparencia).toHaveBeenCalledWith("eu", { moldura: "inverno" }));
  });

  it("sem a migração dele, desfaz a escolha e aponta o arquivo", async () => {
    salvarAparencia.mockRejectedValue({
      code: "23514",
      message: 'new row for relation "perfis" violates check constraint "perfis_moldura_valida"',
    });
    montar({ obras: [], cedidas: ["inverno"] });
    fireEvent.click(opcao("Inverno"));
    await waitFor(() => expect(toast()).toMatch(/moldura-inverno\.sql/));
    expect(useStore.getState().perfil.moldura).toBe(null);
  });
});
