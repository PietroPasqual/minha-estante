import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { useStore } from "../../../store/useStore";
import BloquearModal from "../BloquearModal";

const bloquearPessoa = vi.fn(async () => true);
const mostrarToast = vi.fn();
const fecharBloqueio = vi.fn();

const montar = (p = {}) =>
  useStore.setState({
    bloqueioAberto: { id: "u2", nome: "Beto" },
    bloquearPessoa,
    mostrarToast,
    fecharBloqueio,
    ...p,
  });

beforeEach(() => {
  bloquearPessoa.mockClear();
  bloquearPessoa.mockResolvedValue(true);
  mostrarToast.mockClear();
  fecharBloqueio.mockClear();
  montar();
});
afterEach(cleanup);

describe("o modal de bloqueio", () => {
  it("não desenha nada sem alvo", () => {
    montar({ bloqueioAberto: null });
    const { container } = render(<BloquearModal />);
    expect(container.innerHTML).toBe("");
  });

  it("nomeia quem vai ser bloqueado", () => {
    render(<BloquearModal />);
    expect(screen.getByText(/Bloquear Beto\?/)).toBeTruthy();
  });

  // ---------- o efeito irreversível precisa estar escrito ----------
  // A amizade e o seguir somem e NÃO voltam ao desbloquear. É a decisão
  // registrada no supabase/bloqueio.sql, e é o tipo de coisa que
  // ninguém adivinha lendo a palavra "bloquear". Se esta frase sair da
  // tela, a pessoa descobre depois que perdeu a conversa.
  it("avisa que a amizade e o seguir não voltam", () => {
    const { container } = render(<BloquearModal />);
    const texto = container.textContent;
    expect(texto).toMatch(/amizade e o seguir são desfeitos/i);
    expect(texto).toMatch(/não voltam/i);
  });

  // E o contrário também: prometer proteção que não existe é pior que
  // não ter o recurso.
  it("e diz o que NÃO acontece: o histórico fica, e ninguém sai do grupo", () => {
    const { container } = render(<BloquearModal />);
    expect(container.textContent).toMatch(/histórico da conversa/i);
    expect(container.textContent).toMatch(/não sai de grupo|nenhum dos dois sai de grupo/i);
  });

  it("confirmar chama a loja, avisa e fecha", async () => {
    render(<BloquearModal />);
    fireEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    await waitFor(() => expect(bloquearPessoa).toHaveBeenCalledWith("u2"));
    await waitFor(() => expect(fecharBloqueio).toHaveBeenCalled());
    expect(mostrarToast).toHaveBeenCalledWith("Beto foi bloqueado.");
  });

  // A fatia já mostrou o toast com o motivo. O modal fica aberto para
  // dar para tentar de novo sem reabrir — fechar aqui esconderia a
  // falha atrás de um menu.
  it("quando falha, continua aberto e dá para tentar de novo", async () => {
    bloquearPessoa.mockResolvedValue(false);
    render(<BloquearModal />);
    fireEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bloquear" }).disabled).toBe(false)
    );
    expect(fecharBloqueio).not.toHaveBeenCalled();
    expect(mostrarToast).not.toHaveBeenCalled();
  });

  it("cancelar não bloqueia ninguém", () => {
    render(<BloquearModal />);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(bloquearPessoa).not.toHaveBeenCalled();
    expect(fecharBloqueio).toHaveBeenCalled();
  });
});

// ---------- as regras moram no SQL ----------
// A chave anon está no bundle: qualquer pessoa chama a API direto. O que
// a tela promete tem de estar escrito no banco, senão é decoração.
describe("o que o banco garante", () => {
  const sql = readFileSync(
    resolve(import.meta.dirname, "../../../../../supabase/bloqueio.sql"),
    "utf8"
  );

  // A simetria inteira delega a esta função. Se ela virar um sentido
  // só, o bloqueado volta a ver — e a repostar — quem o bloqueou.
  it("a ha_bloqueio olha os dois sentidos", () => {
    const corpo = sql.slice(sql.indexOf("create or replace function public.ha_bloqueio"));
    const ate = corpo.slice(0, corpo.indexOf("$$;"));
    expect(ate).toContain("x.bloqueador = a and x.bloqueado = b");
    expect(ate).toContain("x.bloqueador = b and x.bloqueado = a");
  });

  // ---------- a linha que fecha o oráculo do grafo ----------
  // A `ha_bloqueio` é `security definer` e TEM de ser executável por
  // `authenticated`, senão as 14 políticas caem com "permission denied"
  // — foi medido. E o PostgREST publica como RPC toda função com
  // EXECUTE. Sem esta linha, qualquer pessoa logada consultava quem
  // bloqueou quem entre TERCEIROS, o que ninguém infere olhando a
  // própria tela. Foi um furo real desta implementação, achado revisando
  // o próprio B2; ver PENDENTE.md 12.6.
  it("a ha_bloqueio só responde sobre um par de quem pergunta", () => {
    const corpo = sql.slice(sql.indexOf("create or replace function public.ha_bloqueio"));
    expect(corpo.slice(0, corpo.indexOf("$$;"))).toContain("a = auth.uid() or b = auth.uid()");
  });

  // Se o bloqueado lesse a linha, o bloqueio viraria notificação — e é
  // a notificação que provoca a retaliação que ele existe para evitar.
  it("só o bloqueador lê a tabela", () => {
    expect(sql).toContain('create policy "cada um ve os proprios bloqueios"');
    expect(sql).toMatch(/for select\s*\n\s*using \(\(select auth\.uid\(\)\) = bloqueador\)/);
  });

  // Sem política de INSERT: bloquear desfaz amizade e seguir na mesma
  // transação, e três chamadas do cliente não são uma transação.
  it("não existe insert direto em bloqueios", () => {
    expect(sql).not.toMatch(/create policy[^;]*on public\.bloqueios for insert/);
  });

  // ---------- a condição que a reescrita quase apagou ----------
  // A seção 5.9 do bloqueio.sql REESCREVE as duas políticas de `obras`
  // que o estante-visivel.sql tinha criado. A primeira versão da
  // reescrita foi feita a partir do politicas-atuais.sql — um retrato
  // de 01/08 — e por isso esqueceu o `estante_visivel <> 'privado'`,
  // apagando o "Só eu" para todo amigo e todo colega de grupo. Ver
  // PENDENTE.md 12.6.
  it('as duas políticas de `obras` continuam respeitando o "Só eu"', () => {
    const trecho = sql.slice(sql.indexOf('drop policy if exists "amigos podem ver obras"'));
    const ocorrencias = (trecho.match(/estante_visivel/g) || []).length;
    expect(ocorrencias).toBeGreaterThanOrEqual(2);
    expect(trecho).toContain("<> 'privado'");
  });

  // A decisão do grupo: corta a visão, não expulsa. Se aparecer um
  // delete em grupo_membros aqui, bloquear virou arma para tirar gente
  // de grupo alheio.
  it("bloquear não mexe em grupo_membros", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.bloquear"));
    expect(fn.slice(0, fn.indexOf("$$;"))).not.toContain("grupo_membros");
  });

  // A decisão 2: filtra na leitura, nunca apaga. Comentário, curtida e
  // repost do bloqueado somem para os dois e ficam para terceiros.
  it("bloquear não apaga comentário, curtida nem mensagem", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.bloquear"));
    const corpo = fn.slice(0, fn.indexOf("$$;"));
    for (const t of ["comentarios", "curtidas", "mensagens", "atividades"]) {
      expect(corpo).not.toContain(`delete from public.${t}`);
    }
    // O que ele APAGA, e é a decisão 3.
    expect(corpo).toContain("delete from public.amizades");
    expect(corpo).toContain("delete from public.seguidores");
  });

  // O caminho por onde o app começou. Fechar a busca é o mínimo.
  it("a busca por @nick passa pelo bloqueio", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.buscar_por_nick"));
    expect(fn.slice(0, fn.indexOf("$$;"))).toContain("public.ha_bloqueio");
  });

  // A estante carrega `notes`, a anotação privada, e colega de grupo a
  // lê. É o ponto mais largo dos costurados.
  it("a estante passa pelo bloqueio", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.pode_ver_estante"));
    expect(fn.slice(0, fn.indexOf("$$;"))).toContain("not public.ha_bloqueio");
  });

  // O repost é o que decidiu a simetria: sem isto, o bloqueado continua
  // copiando a atividade de quem o bloqueou para o feed de terceiros.
  it("a atividade — e portanto o repost — passa pelo bloqueio", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.atividade_visivel_para"));
    expect(fn.slice(0, fn.indexOf("$$;"))).toContain("not public.ha_bloqueio");
  });

  // O quarto `not exists` que o sugestoes-de-perfil.sql deixou marcado.
  it("a sugestão de perfil exclui o bloqueado", () => {
    const fn = sql.slice(sql.indexOf("create or replace function public.sugestoes_de_perfil"));
    expect(fn.slice(0, fn.indexOf("$$;"))).toContain("not public.ha_bloqueio(eu.id, p.user_id)");
  });

  // ---------- a política que NÃO pode voltar ----------
  // O feed-desligado.sql derrubou a "atividade publica e publica" de
  // propósito. Recriá-la aqui reabriria o buraco em nome de fechar
  // outro — foi um defeito real desta implementação, pego rodando o
  // arquivo num banco montado do zero.
  it("não recria a política de feed público que o feed-desligado.sql derrubou", () => {
    expect(sql).toMatch(/drop policy if exists "atividade publica e publica"/);
    expect(sql).not.toMatch(/create policy "atividade publica e publica"/);
  });

  // As 14 costuras. O número não é decorativo: é o relatório do próprio
  // arquivo, e uma costura a menos é um caminho aberto que ninguém vê.
  it("a costura cobre os 14 pontos, e o relatório confere isso", () => {
    expect(sql).toContain("as 14 politicas costuradas chamam ha_bloqueio");
    const politicas = sql.match(/^create policy /gm) || [];
    // 14 costuradas + as 2 da própria tabela `bloqueios`.
    expect(politicas.length).toBe(16);
  });
});
