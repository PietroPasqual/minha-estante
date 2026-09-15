import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, within } from "@testing-library/react";

const salvarPerfil = vi.hoisted(() => vi.fn(async (id, campos) => campos));
vi.mock("../../../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  salvarPerfil: (...a) => salvarPerfil(...a),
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

const montar = (perfil = null) =>
  useStore.setState({
    user: { id: "u1", email: "p@x.com", user_metadata: { display_name: "Pietro" } },
    perfil,
    obras: [],
    toast: null,
  });

// A aba virou um índice com painéis; os três controles moram em
// "Privacidade", que fica aberto para todos os testes daqui. O
// comportamento medido não mudou — só a tela em que ele mora.
beforeEach(() => {
  salvarPerfil.mockClear();
  useStore.setState({ painelConfig: "privacidade" });
});
afterEach(cleanup);

// ---------- dois grupos, os MESMOS três rótulos ----------
// Perfil e estante são eixos separados e usam a mesma escala de
// palavras de propósito (ver ConfiguracoesTab.jsx): dois vocabulários
// para o mesmo alcance fariam a pessoa comparar palavras. O preço é que
// "Amigos" existe duas vezes na tela, e toda busca aqui tem de dizer em
// QUAL grupo — que é, aliás, o mesmo que um leitor de tela faz, pelo
// `aria-labelledby` de cada um.
const chips = (tela, nome) => {
  const grupo = tela.getByRole("group", { name: nome });
  return (rotulo) => within(grupo).getByText(rotulo);
};
const doPerfil = (tela) => chips(tela, /Quem pode ver seu perfil e feed/);
const daEstante = (tela) => chips(tela, /Quem pode ver sua estante/);

// ---------- grava na hora, como o interruptor do feed ----------
// Um controle de privacidade que só vale depois de "Salvar alterações"
// é o tipo de coisa que faz alguém achar que já está protegido quando
// não está — ver o comentário em ConfiguracoesTab.jsx.
describe("Configurações — quem pode ver o perfil", () => {
  // ---------- o padrão voltou a ser "Amigos" ----------
  // Este teste dizia "Qualquer pessoa", e estava certo enquanto o padrão
  // era `publico`. O passo 2 do supabase/feed-desligado.sql desceu todo
  // mundo de volta para `amigos`, e o app acompanhou (ver
  // VISIBILIDADE_PADRAO em lib/relacao.js) — se os dois discordarem, a
  // conta nova nasce aberta na tela e fechada no servidor.
  it("sem perfil (ou coluna ainda não criada), 'Amigos' aparece marcado — o padrão", () => {
    montar(null);
    const chip = doPerfil(render(<ConfiguracoesTab />));
    expect(chip("Amigos").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Qualquer pessoa").getAttribute("aria-pressed")).toBe("false");
  });

  it("mostra o valor já salvo", () => {
    montar({ user_id: "u1", visibilidade: "publico" });
    const chip = doPerfil(render(<ConfiguracoesTab />));
    expect(chip("Qualquer pessoa").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Amigos").getAttribute("aria-pressed")).toBe("false");
  });

  it("tocar em outra opção troca na hora e grava", async () => {
    montar({ user_id: "u1", visibilidade: "amigos" });
    const chip = doPerfil(render(<ConfiguracoesTab />));
    fireEvent.click(chip("Só eu"));

    expect(chip("Só eu").getAttribute("aria-pressed")).toBe("true");
    await waitFor(() =>
      expect(salvarPerfil).toHaveBeenCalledWith("u1", { visibilidade: "privado" })
    );
  });

  it("tocar na opção já ativa não faz nada", () => {
    montar({ user_id: "u1", visibilidade: "amigos" });
    const chip = doPerfil(render(<ConfiguracoesTab />));
    fireEvent.click(chip("Amigos"));
    expect(salvarPerfil).not.toHaveBeenCalled();
  });

  it("o banco recusa: volta ao valor anterior e avisa", async () => {
    montar({ user_id: "u1", visibilidade: "amigos" });
    salvarPerfil.mockRejectedValueOnce(new Error("falhou"));
    const chip = doPerfil(render(<ConfiguracoesTab />));
    fireEvent.click(chip("Qualquer pessoa"));

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(chip("Amigos").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Qualquer pessoa").getAttribute("aria-pressed")).toBe("false");
  });

  // `salvarPerfil` faz leitura-e-mescla no SERVIDOR e devolve a linha já
  // mesclada — se outro aparelho tivesse trocado o avatar entre a última
  // busca completa desta tela e este toque, a linha devolvida já vem
  // com o avatar novo. Ficar só com o palpite local (perfil desta tela +
  // o campo trocado) perderia essa mudança até um recarregamento inteiro.
  it("depois de gravar, adota a linha inteira que o servidor devolveu", async () => {
    montar({ user_id: "u1", visibilidade: "amigos", avatar_url: "velho.png" });
    salvarPerfil.mockResolvedValueOnce({
      user_id: "u1",
      visibilidade: "privado",
      avatar_url: "novo-de-outro-aparelho.png",
    });
    const chip = doPerfil(render(<ConfiguracoesTab />));
    fireEvent.click(chip("Só eu"));

    await waitFor(() =>
      expect(useStore.getState().perfil.avatar_url).toBe("novo-de-outro-aparelho.png")
    );
  });
});

// ---------- o segundo eixo ----------
// A estante ganhou controle próprio porque "quem me vê" e "quem vê o
// que eu leio" são perguntas diferentes: sem isto, quem quisesse só
// aparecer teria de abrir a estante inteira junto. A regra vale no
// banco (supabase/estante-visivel.sql); aqui é a tela.
describe("Configurações — quem pode ver a estante", () => {
  it("sem perfil (ou coluna ainda não criada), 'Amigos' aparece marcado — o padrão", () => {
    montar(null);
    const chip = daEstante(render(<ConfiguracoesTab />));
    expect(chip("Amigos").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Qualquer pessoa").getAttribute("aria-pressed")).toBe("false");
  });

  it("mostra o valor já salvo", () => {
    montar({ user_id: "u1", estante_visivel: "publico" });
    const chip = daEstante(render(<ConfiguracoesTab />));
    expect(chip("Qualquer pessoa").getAttribute("aria-pressed")).toBe("true");
  });

  it("grava na hora, na coluna certa", async () => {
    montar({ user_id: "u1", estante_visivel: "amigos" });
    const chip = daEstante(render(<ConfiguracoesTab />));
    fireEvent.click(chip("Qualquer pessoa"));

    await waitFor(() =>
      expect(salvarPerfil).toHaveBeenCalledWith("u1", { estante_visivel: "publico" })
    );
  });

  // O erro que este teste existe para pegar: um copiar-e-colar do
  // controle de cima gravaria `visibilidade` a partir do chip da
  // estante, e abrir a estante abriria o perfil junto — em silêncio.
  it("mexer num eixo não mexe no outro", async () => {
    const tela = render(<ConfiguracoesTab />);
    montar({ user_id: "u1", visibilidade: "amigos", estante_visivel: "amigos" });

    fireEvent.click(daEstante(tela)("Só eu"));
    await waitFor(() =>
      expect(salvarPerfil).toHaveBeenCalledWith("u1", { estante_visivel: "privado" })
    );
    expect(doPerfil(tela)("Amigos").getAttribute("aria-pressed")).toBe("true");
  });

  it("o banco recusa: volta ao valor anterior e avisa", async () => {
    montar({ user_id: "u1", estante_visivel: "amigos" });
    salvarPerfil.mockRejectedValueOnce(new Error("falhou"));
    const chip = daEstante(render(<ConfiguracoesTab />));
    fireEvent.click(chip("Qualquer pessoa"));

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(chip("Amigos").getAttribute("aria-pressed")).toBe("true");
  });

  // "Só eu" e um link `?share=` ligado seriam duas frases se
  // contradizendo na mesma tela. O aviso é a ponte entre as duas
  // portas — ver o cabeçalho do supabase/estante-visivel.sql.
  it("em 'Só eu', avisa que o link público é outra porta", () => {
    montar({ user_id: "u1", estante_visivel: "privado" });
    const { getByText } = render(<ConfiguracoesTab />);
    expect(getByText(/link público da estante é separado/)).toBeTruthy();
  });

  it("fora de 'Só eu', o aviso não aparece", () => {
    montar({ user_id: "u1", estante_visivel: "amigos" });
    const { queryByText } = render(<ConfiguracoesTab />);
    expect(queryByText(/link público da estante é separado/)).toBeNull();
  });
});

// ---------- a consequência que não tem interruptor ----------
// Ser sugerido a estranhos não é uma opção a ligar: acontece com os DOIS
// controles em "Qualquer pessoa". Quem escolhe isso tem direito de saber
// na hora, e não de descobrir aparecendo na tela de alguém — é a lição
// que o supabase/feed-desligado.sql registrou.
describe("Configurações — aparecer nas sugestões", () => {
  const aviso = /pode ser sugerido a quem lê as mesmas obras/;

  it("com os dois em Qualquer pessoa, avisa", () => {
    montar({ user_id: "u1", visibilidade: "publico", estante_visivel: "publico" });
    const { getByText } = render(<ConfiguracoesTab />);
    expect(getByText(aviso)).toBeTruthy();
  });

  it("com só o perfil aberto, não avisa — e não seria sugerido mesmo", () => {
    montar({ user_id: "u1", visibilidade: "publico", estante_visivel: "amigos" });
    const { queryByText } = render(<ConfiguracoesTab />);
    expect(queryByText(aviso)).toBeNull();
  });

  it("com só a estante aberta, também não", () => {
    montar({ user_id: "u1", visibilidade: "amigos", estante_visivel: "publico" });
    const { queryByText } = render(<ConfiguracoesTab />);
    expect(queryByText(aviso)).toBeNull();
  });

  it("no padrão, nada disso aparece", () => {
    montar(null);
    const { queryByText } = render(<ConfiguracoesTab />);
    expect(queryByText(aviso)).toBeNull();
  });
});

describe("Configurações — o que vai para o feed", () => {
  it("depois de gravar, adota a linha inteira que o servidor devolveu", async () => {
    montar({ user_id: "u1", feed_tipos: ["iniciou", "finalizou"], avatar_url: "velho.png" });
    salvarPerfil.mockResolvedValueOnce({
      user_id: "u1",
      feed_tipos: ["iniciou", "finalizou", "listou"],
      avatar_url: "novo-de-outro-aparelho.png",
    });
    const { getByText } = render(<ConfiguracoesTab />);
    fireEvent.click(getByText("Publiquei uma lista"));

    await waitFor(() =>
      expect(useStore.getState().perfil.avatar_url).toBe("novo-de-outro-aparelho.png")
    );
  });
});
