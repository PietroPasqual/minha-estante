import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const sugestoesDePerfil = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/socialService", () => ({
  sugestoesDePerfil: (...a) => sugestoesDePerfil(...a),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import SugestoesCard from "../SugestoesCard";

const alternarSeguir = vi.fn();
const abrirMiniPerfil = vi.fn();

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    seguindo: new Set(),
    alternarSeguir,
    abrirMiniPerfil,
    ...p,
  });

const UMA = [
  {
    user_id: "ana",
    display_name: "Ana",
    avatar_url: null,
    em_comum: 7,
    exemplos: ["Berserk", "Monster", "Vagabond"],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  sugestoesDePerfil.mockResolvedValue([]);
  montar();
});
afterEach(cleanup);

describe("o cartão de sugestões", () => {
  // ---------- cartão vazio some ----------
  // Enquanto o catálogo estiver vazio a função devolve nada. Um cartão
  // dizendo "ainda não temos sugestões porque o catálogo está
  // incompleto" seria explicar, para quem usa, uma pendência nossa.
  it("não desenha nada quando não há sugestão", async () => {
    const { container } = render(<SugestoesCard />);
    await waitFor(() => expect(sugestoesDePerfil).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });

  // O serviço já devolve `[]` quando a função não existe no banco, e o
  // efeito é o mesmo: o cartão some e a aba Amigos continua inteira.
  it("nem antes da resposta desenha um esqueleto", () => {
    const { container } = render(<SugestoesCard />);
    expect(container.textContent).toBe("");
  });

  it("mostra o número e os exemplos que vieram do banco", async () => {
    sugestoesDePerfil.mockResolvedValue(UMA);
    const { container } = render(<SugestoesCard />);

    await waitFor(() => expect(container.textContent).toContain("Ana"));
    expect(container.textContent).toContain("7 obras em comum");
    expect(container.textContent).toContain("Berserk, Monster, Vagabond");
  });

  it("uma obra em comum ficaria no singular", async () => {
    // O piso de três mora no banco, então este caso não chega pela
    // função de verdade. O teste existe porque a tela não pode
    // depender disso para escrever português: o dia em que o piso
    // mudar, ela continua certa.
    sugestoesDePerfil.mockResolvedValue([{ ...UMA[0], em_comum: 1, exemplos: [] }]);
    const { container } = render(<SugestoesCard />);

    await waitFor(() => expect(container.textContent).toContain("1 obra em comum"));
  });

  // ---------- Seguir, e não "adicionar amigo" ----------
  // Amizade é mútua e depende de aceite; sugestão de estranho não é
  // lugar de mandar convite.
  it("o botão é Seguir, e chama o store", async () => {
    sugestoesDePerfil.mockResolvedValue(UMA);
    const { getByText } = render(<SugestoesCard />);

    await waitFor(() => expect(getByText("Seguir")).toBeTruthy());
    fireEvent.click(getByText("Seguir"));
    expect(alternarSeguir).toHaveBeenCalledWith("ana");
  });

  it("quem eu já sigo aparece como Seguindo", async () => {
    sugestoesDePerfil.mockResolvedValue(UMA);
    montar({ seguindo: new Set(["ana"]) });
    const { getByText } = render(<SugestoesCard />);

    await waitFor(() => expect(getByText("Seguindo")).toBeTruthy());
  });

  // Mini-perfil, e não o perfil inteiro (Etapa 9): a pergunta de quem
  // olha uma sugestão é "quem é essa pessoa?", e conferir três sugestões
  // não pode custar três viagens de ida e volta.
  it("tocar no nome abre o mini-perfil, ancorado no item", async () => {
    sugestoesDePerfil.mockResolvedValue(UMA);
    const { getByText } = render(<SugestoesCard />);

    await waitFor(() => expect(getByText("Ana")).toBeTruthy());
    fireEvent.click(getByText("Ana"));
    expect(abrirMiniPerfil).toHaveBeenCalledWith("ana", "Ana", expect.any(HTMLElement));
  });

  it("sem nome, cai em Leitor em vez de desenhar vazio", async () => {
    sugestoesDePerfil.mockResolvedValue([{ ...UMA[0], display_name: null }]);
    const { container } = render(<SugestoesCard />);

    await waitFor(() => expect(container.textContent).toContain("Leitor"));
  });
});

// ---------- as regras não estão nesta tela, e é o ponto ----------
// A chave anon está no bundle: qualquer pessoa chama a função direto,
// com os parâmetros que quiser. Uma regra que ficasse no cliente não
// seria regra, seria sugestão de regra.
describe("as regras moram no SQL", () => {
  const sql = readFileSync(
    resolve(import.meta.dirname, "../../../../../supabase/sugestoes-de-perfil.sql"),
    "utf8"
  );

  it("exige as DUAS visibilidades em publico", () => {
    expect(sql).toContain("p.visibilidade = 'publico'");
    expect(sql).toContain("p.estante_visivel = 'publico'");
  });

  // Com UMA obra rara em comum, a "sugestão" identifica quem tem aquela
  // obra — o mesmo risco que o piso do `notas_da_comunidade` cobre.
  it("tem piso de três obras em comum", () => {
    expect(sql).toContain("having count(distinct c.midia_id) >= 3");
  });

  it("exclui amigo, convite parado e quem eu já sigo", () => {
    expect(sql).toContain("from public.amizades a");
    expect(sql).toContain("from public.seguidores s");
    expect(sql).toContain("p.user_id <> eu.id");
  });

  // O teto de saída é do arquivo, não do cliente: sem o `least`, uma
  // chamada direta com `limite => 100000` viraria uma listagem de gente.
  it("o cliente não consegue pedir mais que dez", () => {
    expect(sql).toContain("limit least(greatest(coalesce(limite, 10), 1), 10)");
  });

  // A linha da estante da pessoa é dela: pode ter o título que ela
  // digitou, com o apelido que ela deu. O catálogo é compartilhado e
  // não conta nada sobre ninguém.
  it("os exemplos saem do catálogo, nunca da estante da pessoa", () => {
    const corpo = sql.slice(sql.indexOf("create function public.sugestoes_de_perfil"));
    expect(corpo).toContain("m.titulo");
    expect(corpo).not.toContain("o.name");
  });

  it("é fechada para o anon", () => {
    expect(sql).toContain("revoke execute on function %s from anon");
  });

  // A marca continua, e agora por outro motivo. Ela nasceu para dizer
  // ONDE o bloqueio entraria; hoje ele existe, e o `bloqueio.sql`
  // reescreve esta função inteira depois deste arquivo (ver
  // instalacao/ordem.txt). Quem editar a função aqui e rodar só este
  // .sql desfaz a costura do bloqueio sem quebrar nada — a marca é o
  // único aviso, então ela e o ponteiro para o outro arquivo têm de
  // continuar de pé.
  it("deixa marcado onde o bloqueio entra, e aponta para o arquivo dele", () => {
    expect(sql).toMatch(/BLOQUEIO ENTRA AQUI/);
    expect(sql).toContain("bloqueio.sql");
    expect(sql).toContain("ha_bloqueio");
  });

  // ---------- o cabeçalho não pode prometer mais que o código ----------
  // A primeira versão dizia que a função excluía quem eu recusei. Não
  // excluía: `responderAmizade(false)` chama `removerAmizade`, que APAGA
  // a linha em vez de guardar "recusado", então não há registro nenhum
  // da recusa para o `not exists` consultar. Prometer no comentário o
  // que o código não faz é como se erra numa regra de privacidade.
  it("admite que quem eu recusei ainda pode ser sugerido", () => {
    expect(sql).toMatch(/quem AINDA ENTRA/);
    expect(sql).toContain("removerAmizade");
  });

  it("e não afirma o contrário em lugar nenhum", () => {
    expect(sql).not.toMatch(/sugerir quem eu\s*--?\s*recusei é pior que ruído/);
  });
});
