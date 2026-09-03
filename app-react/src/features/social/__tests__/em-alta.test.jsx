import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const emAltaAgora = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/feedService", () => ({
  emAltaAgora: (...a) => emAltaAgora(...a),
}));

import EmAlta from "../EmAlta";

const LISTA = [
  {
    midia_id: "m1",
    titulo: "Berserk",
    capa_url: null,
    tipo: "manga",
    n_pessoas: 12,
    janela_fim: "2026-09-03T12:00:00Z",
  },
  {
    midia_id: "m2",
    titulo: "Vinland Saga",
    capa_url: null,
    tipo: "anime",
    n_pessoas: 4,
    janela_fim: "2026-09-03T12:00:00Z",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  emAltaAgora.mockResolvedValue([]);
});
afterEach(cleanup);

describe("Em alta esta semana", () => {
  // "ainda perguntando" e "não há nada" são dois estados diferentes.
  // Trocá-los faria a tela dizer "ninguém mexeu em nada" enquanto a
  // resposta estava no ar.
  it("enquanto pergunta, diz que está carregando", () => {
    const { container } = render(<EmAlta />);
    expect(container.textContent).toMatch(/carregando/i);
  });

  it("sem nada em alta, explica o que precisa acontecer", async () => {
    const { container } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("Ainda sem nada em alta"));
    // O texto fala do que falta ACONTECER, e não do que falta ser
    // configurado: a pendência do catálogo é nossa, não de quem lê.
    expect(container.textContent).toMatch(/três ou mais pessoas/i);
  });

  // ---------- o nome descreve o número ----------
  // O `atividades.sql` decidiu não gerar evento por capítulo, então não
  // existe "mais lidos" no banco. O que existe é gente distinta que
  // mexeu na obra em sete dias, e é isso que a linha diz.
  it("conta PESSOAS, e escreve isso", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(container.textContent).toContain("12 pessoas esta semana");
    expect(container.textContent).not.toMatch(/capítulos?|mais lidos/i);
  });

  it("uma pessoa ficaria no singular", async () => {
    // O piso de três mora no banco (constraint, função que grava e
    // função que lê), então este caso não chega pela função de verdade.
    // A tela não pode depender disso para escrever português.
    emAltaAgora.mockResolvedValue([{ ...LISTA[0], n_pessoas: 1 }]);
    const { container } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("1 pessoa esta semana"));
  });

  it("mantém a ordem que veio do banco", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    const titulos = [...container.querySelectorAll(".em-alta-texto strong")].map(
      (e) => e.textContent
    );
    expect(titulos).toEqual(["Berserk", "Vinland Saga"]);
  });

  // ---------- nada aqui é clicável, e é de propósito ----------
  // As linhas nasceram como botões com um callback que NINGUÉM passava:
  // pareciam clicáveis e não faziam nada. O teste antigo escondia isso
  // porque ele mesmo passava o callback que a aplicação não passa.
  //
  // O destino não existe: o app não tem tela de mídia, só de obra da sua
  // estante. Botão morto é pior que texto, porque promete.
  it("não desenha botão nenhum", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });

  // Se um dia a tela de mídia existir, este teste cai junto com o
  // `<div>` — e é assim que ele avisa que a decisão mudou.
  it("a lista monta sem receber prop nenhuma", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("Vinland Saga"));
  });
});

// ---------- as garantias moram no SQL ----------
describe("em-alta.sql", () => {
  const sql = readFileSync(
    resolve(import.meta.dirname, "../../../../../supabase/em-alta.sql"),
    "utf8"
  );

  // O `feed-desligado.sql` fechou a leitura pública de `atividades`. A
  // tela lê a tabela PRONTA, e nunca a de eventos.
  it("a tela lê `em_alta`, e o cliente nunca lê `atividades`", () => {
    const servico = readFileSync(
      resolve(import.meta.dirname, "../../../services/feedService.js"),
      "utf8"
    );
    const emAlta = servico.slice(servico.indexOf("export async function emAltaAgora"));
    expect(emAlta).toContain('sb.rpc("em_alta_agora"');
    expect(emAlta).not.toContain('from("atividades")');
  });

  // Repetido nos três lugares de propósito: um piso de privacidade
  // escrito uma vez só é um piso que some no dia em que alguém
  // reescrever aquele trecho.
  it("o piso de 3 está na constraint, na função que grava e na que lê", () => {
    expect(sql).toContain("check (n_pessoas >= 3)");
    expect(sql).toContain("having count(distinct a.user_id) >= 3");
    expect(sql).toContain("e.n_pessoas >= 3");
  });

  it("a função de leitura não devolve QUEM", () => {
    const corpo = sql.slice(sql.indexOf("create function public.em_alta_agora"));
    expect(corpo.slice(0, corpo.indexOf("$$;"))).not.toContain("user_id");
  });

  // Ela varre sete dias de `atividades`: deixá-la aberta seria publicar
  // um botão de "varra a tabela inteira" para qualquer pessoa logada.
  it("o recálculo não é chamável pelo app", () => {
    expect(sql).toContain("revoke execute on function %s from authenticated");
  });

  // Com RLS ligada e ZERO políticas, ninguém lê a tabela direto. Uma
  // política aqui seria desfazer a escolha da função com lista branca.
  it("a tabela fica com RLS ligada e sem política nenhuma", () => {
    expect(sql).toContain("alter table public.em_alta enable row level security");
    expect(sql).not.toMatch(/create policy .* on public\.em_alta/);
  });

  // `atividades.midia_id` existe e ninguém escreve nela — o achado que
  // muda a consulta. Agrupar por ela devolveria uma lista sempre vazia.
  it("agrupa por `obras.midia_id`, e não pela coluna que ninguém preenche", () => {
    const recalc = sql.slice(sql.indexOf("create or replace function public.recalcular_em_alta"));
    expect(recalc).toContain("join public.obras o on o.id = a.obra_id");
    expect(recalc).toContain("group by o.midia_id");
    expect(recalc).not.toContain("a.midia_id");
  });

  it("conta os quatro tipos que são sobre mexer numa obra", () => {
    expect(sql).toContain("a.tipo in ('iniciou', 'finalizou', 'adicionou', 'avaliou')");
  });

  it("o custo do recálculo está medido no cabeçalho, não estimado", () => {
    expect(sql).toMatch(/atividades na janela\s+tempo do recálculo/);
    expect(sql).toMatch(/\d+,\d+ ms/);
  });
});
