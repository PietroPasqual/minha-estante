import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ImportarModal from "../ImportarModal";

const lerFonte = vi.fn();
const importarObras = vi.fn();
vi.mock("../../../services/importService", () => ({
  lerFonte: (...a) => lerFonte(...a),
  importarObras: (...a) => importarObras(...a),
}));

const entrada = (extra = {}) => ({
  fonte: "anilist",
  idExterno: "1",
  titulo: "Berserk",
  titulos: ["Berserk"],
  tipo: "manga",
  statusExterno: "CURRENT",
  progresso: 100,
  total: 374,
  nota: 0,
  pub: null,
  capa: null,
  notas: "",
  ...extra,
});

const setObras = vi.fn();
const mostrarToast = vi.fn();
const onClose = vi.fn();

const abrir = (obras = []) => {
  useStore.setState({ user: { id: "u1" }, obras, setObras, mostrarToast });
  render(<ImportarModal onClose={onClose} />);
};

const ate = (fn) => waitFor(fn, { timeout: 3000 });

// O caminho da pessoa: escrever o @, pedir a prévia.
const verPrevia = async (entradas, obras = []) => {
  lerFonte.mockResolvedValue(entradas);
  abrir(obras);
  fireEvent.change(screen.getByLabelText(/usuário no AniList/i), { target: { value: "fulano" } });
  fireEvent.click(screen.getByRole("button", { name: /Ver prévia/i }));
  await ate(() => expect(screen.getByRole("button", { name: /^Importar/i })).toBeTruthy());
};

beforeEach(() => {
  cleanup();
  lerFonte.mockReset();
  importarObras.mockReset();
  importarObras.mockResolvedValue({ criadas: [], falhas: 0 });
  setObras.mockClear();
  mostrarToast.mockClear();
  onClose.mockClear();
});

describe("escolher de onde vem", () => {
  it("começa no AniList, pedindo o @", () => {
    abrir();
    expect(screen.getByLabelText(/usuário no AniList/i)).toBeTruthy();
  });

  it("o MyAnimeList pede arquivo, não @", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "MyAnimeList" }));
    expect(screen.queryByLabelText(/usuário no AniList/i)).toBeNull();
    expect(screen.getByRole("button", { name: /Escolher arquivo/i })).toBeTruthy();
  });

  // ---------- o Trakt está pronto, e não é oferecido ----------
  // Ele exige chave de API, e desde 30/07/2026 o Trakt só dá chave a quem
  // assina VIP. O importador continua no repositório, com teste; o que não
  // existe é o chip. Este teste é o que impede o chip de voltar por
  // acidente — quando ele voltar vai ser porque alguém tem a chave, e aí
  // esta linha sai junto com a mudança que a acompanha.
  it("não oferece fonte que não tem como funcionar", () => {
    abrir();
    expect(screen.queryByRole("button", { name: "Trakt" })).toBeNull();
  });

  // Sem @ não há o que perguntar ao AniList, e o botão ligado só
  // devolveria um erro que já se sabe qual é.
  it("sem o @, não dá para pedir a prévia", () => {
    abrir();
    expect(screen.getByRole("button", { name: /Ver prévia/i }).disabled).toBe(true);
  });

  it("a instrução do MAL diz que o .gz serve", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "MyAnimeList" }));
    expect(screen.getByText(/\.xml\.gz/)).toBeTruthy();
  });

  // ---------- o que não vem, dito ANTES ----------
  // O dono importou a lista dele e sentiu falta da anotação pessoal. A
  // leitura é pública (atende pelo @, sem login), e no AniList a anotação
  // de cada entrada é campo privado de quem escreveu — trazê-la exigiria
  // OAuth, ou seja, login de terceiro num app que não tem nenhum.
  //
  // Uma linha antes de importar evita a pergunta que ele já fez: quem lê
  // sabe o que esperar, em vez de procurar a anotação depois, obra por
  // obra.
  it("avisa que a anotação pessoal não vem do AniList", () => {
    abrir();
    expect(screen.getByText(/anotação pessoal.*não/i)).toBeTruthy();
  });

  // O aviso é do AniList. O MAL lê um ARQUIVO exportado pela própria
  // pessoa, e o que estiver lá dentro vem.
  it("o aviso não aparece na fonte que lê arquivo", () => {
    abrir();
    fireEvent.click(screen.getByRole("button", { name: "MyAnimeList" }));
    expect(screen.queryByText(/anotação pessoal.*não/i)).toBeNull();
  });
});

// A prévia é o passo que existe para ninguém descobrir depois que
// importou trezentas obras repetidas.
describe("a prévia mostra o que vai entrar", () => {
  it("lista as obras com status e progresso", async () => {
    await verPrevia([entrada()]);
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.getByText(/Lendo · 100\/374 cap\./)).toBeTruthy();
  });

  it("a unidade é a do tipo da obra", async () => {
    await verPrevia([entrada({ titulo: "Frieren", tipo: "anime", total: 28, progresso: 4 })]);
    expect(screen.getByText(/4\/28 ep\./)).toBeTruthy();
  });

  it("separa o que já está na estante", async () => {
    await verPrevia(
      [entrada(), entrada({ titulo: "Vinland Saga", titulos: [] })],
      [{ id: "1", name: "Berserk" }]
    );
    // O número fica num <strong>, então a frase não é UM nó de texto —
    // e uma que concorde em número: "1 já estão" era o que saía antes.
    expect(document.querySelector(".sub").textContent).toBe(
      "1 obra para importar · 1 já está na estante"
    );
  });

  // "cadê as outras 200?" precisa de resposta, mas ela não pode empurrar
  // as novas para fora da tela.
  it("as repetidas ficam listadas, fechadas", async () => {
    await verPrevia([entrada()], [{ id: "1", name: "Berserk" }]);
    const dobra = document.querySelector(".import-dup");
    expect(dobra.open).toBe(false);
    expect(dobra.textContent).toContain("Berserk");
  });

  it("nada novo diz isso, sem lista vazia muda", async () => {
    await verPrevia([entrada()], [{ id: "1", name: "Berserk" }]);
    expect(screen.getByText(/Tudo dessa lista já está na sua estante/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Importar/i }).disabled).toBe(true);
  });

  it("dá para voltar e trocar a fonte", async () => {
    await verPrevia([entrada()]);
    fireEvent.click(screen.getByRole("button", { name: /Voltar/i }));
    expect(screen.getByLabelText(/usuário no AniList/i)).toBeTruthy();
  });
});

// "Importar tudo, pular duplicatas, ou revisar item a item" — as três na
// mesma tela: tudo já vem marcado, duplicata nunca entra, e cada linha
// tem sua caixa.
describe("escolher item a item", () => {
  it("tudo marcado de saída", async () => {
    await verPrevia([entrada(), entrada({ titulo: "Vinland Saga", titulos: [] })]);
    expect(screen.getByRole("button", { name: "Importar 2" })).toBeTruthy();
  });

  it("desmarcar uma tira ela da conta e da gravação", async () => {
    await verPrevia([entrada(), entrada({ titulo: "Vinland Saga", titulos: [] })]);
    fireEvent.click(document.querySelectorAll(".import-item input")[0]);

    expect(screen.getByRole("button", { name: "Importar 1" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Importar 1" }));
    await ate(() => expect(importarObras).toHaveBeenCalled());
    const itens = importarObras.mock.calls[0][0];
    expect(itens).toHaveLength(1);
    expect(itens[0].obra.name).toBe("Vinland Saga");
  });

  it("desmarcar todas e marcar todas de novo", async () => {
    await verPrevia([entrada(), entrada({ titulo: "Vinland Saga", titulos: [] })]);
    fireEvent.click(screen.getByRole("button", { name: /Desmarcar todas/i }));
    expect(screen.getByRole("button", { name: /^Importar$/i }).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: /Marcar todas/i }));
    expect(screen.getByRole("button", { name: "Importar 2" })).toBeTruthy();
  });
});

describe("a gravação e o fim", () => {
  it("manda o dono junto e põe as novas na estante", async () => {
    importarObras.mockResolvedValue({ criadas: [{ id: "n1", name: "Berserk" }], falhas: 0 });
    await verPrevia([entrada()], [{ id: "velha", name: "Outra" }]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));

    await ate(() => expect(setObras).toHaveBeenCalled());
    expect(importarObras.mock.calls[0][1]).toBe("u1");
    expect(setObras.mock.calls[0][0].map((o) => o.id)).toEqual(["n1", "velha"]);
  });

  it("o resumo do fim conta as três coisas", async () => {
    importarObras.mockResolvedValue({ criadas: [{ id: "n1" }], falhas: 2 });
    await verPrevia(
      [entrada(), entrada({ titulo: "Outra", titulos: [] })],
      [{ id: "1", name: "Berserk" }]
    );
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));

    await ate(() =>
      expect(screen.getByText("1 obra importada · 1 já estava · 2 falharam.")).toBeTruthy()
    );
  });

  it("o que falhou é explicado, não só contado", async () => {
    importarObras.mockResolvedValue({ criadas: [], falhas: 1 });
    await verPrevia([entrada()]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));
    await ate(() => expect(screen.getByText(/podem ser adicionadas à mão/)).toBeTruthy());
  });

  // Nada criado é nada a comemorar: o toast entraria por cima da tela
  // dizendo "0 obras importadas".
  it("fechar sem ter criado nada não solta aviso", async () => {
    importarObras.mockResolvedValue({ criadas: [], falhas: 0 });
    await verPrevia([entrada()]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));
    await ate(() => expect(screen.getByRole("button", { name: /Fechar/i })).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /Fechar/i }));
    expect(mostrarToast).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("a estante não é mexida quando nada foi criado", async () => {
    importarObras.mockResolvedValue({ criadas: [], falhas: 3 });
    await verPrevia([entrada()]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));
    await ate(() => expect(screen.getByRole("button", { name: /Fechar/i })).toBeTruthy());
    expect(setObras).not.toHaveBeenCalled();
  });

  // Fechar no meio deixaria metade da lista gravada e a estante na tela
  // sem as obras — e a pessoa não teria como saber onde parou.
  it("durante a gravação a janela não fecha", async () => {
    let terminar;
    importarObras.mockReturnValue(
      new Promise((r) => {
        terminar = r;
      })
    );
    await verPrevia([entrada()]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));

    await ate(() => expect(screen.getByText(/não feche esta janela/)).toBeTruthy());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();

    terminar({ criadas: [], falhas: 0 });
  });

  // `useRealtimeObras` atualiza a estante quando OUTRO aparelho mexe
  // nela — e a importação demora (é em lotes, com rede a cada um). Sem
  // ler o estado FRESCO na hora de gravar, uma mudança concorrente que
  // chegasse nesse meio-tempo sumia quando a importação terminasse.
  it("uma mudança na estante vinda de outro aparelho, no meio da importação, não se perde", async () => {
    let terminar;
    importarObras.mockReturnValue(
      new Promise((r) => {
        terminar = r;
      })
    );
    await verPrevia([entrada()], [{ id: "velha", name: "Outra" }]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));
    await ate(() => expect(screen.getByText(/não feche esta janela/)).toBeTruthy());

    // simula o que `useRealtimeObras` faria: outro aparelho mudou a
    // estante enquanto esta importação ainda estava em voo
    useStore.setState({
      obras: [
        { id: "velha", name: "Outra" },
        { id: "concorrente", name: "Chegou de outro aparelho" },
      ],
    });

    terminar({ criadas: [{ id: "n1", name: "Berserk" }], falhas: 0 });
    await ate(() => expect(setObras).toHaveBeenCalled());

    const ids = setObras.mock.calls.at(-1)[0].map((o) => o.id);
    expect(ids).toContain("concorrente");
    expect(ids).toContain("n1");
  });

  it("o andamento mostra quanto falta", async () => {
    let avisar;
    importarObras.mockImplementation(
      (itens, uid, aoAndar) =>
        new Promise(() => {
          avisar = aoAndar;
        })
    );
    await verPrevia([entrada(), entrada({ titulo: "Outra", titulos: [] })]);
    fireEvent.click(screen.getByRole("button", { name: /^Importar/i }));

    await ate(() => expect(screen.getByText("0 de 2")).toBeTruthy());
    avisar({ feitas: 2, total: 2 });
    await ate(() => expect(screen.getByText("2 de 2")).toBeTruthy());
  });
});

// A mensagem vem pronta dos importadores, em português e dizendo o que
// fazer. Trocá-la por uma genérica apagaria justamente a parte útil.
describe("o erro da fonte chega inteiro na tela", () => {
  it("mostra o que o importador disse", async () => {
    lerFonte.mockRejectedValue(new Error("Esse usuário não existe no AniList. Confira o @."));
    abrir();
    fireEvent.change(screen.getByLabelText(/usuário no AniList/i), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: /Ver prévia/i }));

    await ate(() => expect(screen.getByText(/não existe no AniList/)).toBeTruthy());
    // e continua dando para tentar de novo
    expect(screen.getByRole("button", { name: /Ver prévia/i }).disabled).toBe(false);
  });

  it("lista vazia é dita como lista vazia", async () => {
    lerFonte.mockResolvedValue([]);
    abrir();
    fireEvent.change(screen.getByLabelText(/usuário no AniList/i), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: /Ver prévia/i }));
    await ate(() => expect(screen.getByText(/Não achei obras nessa lista/)).toBeTruthy());
  });

  it("nada é gravado quando a leitura falha", async () => {
    lerFonte.mockRejectedValue(new Error("caiu"));
    abrir();
    fireEvent.change(screen.getByLabelText(/usuário no AniList/i), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: /Ver prévia/i }));
    await ate(() => expect(screen.getByText("caiu")).toBeTruthy());
    expect(importarObras).not.toHaveBeenCalled();
  });
});

// ---------- recortes na prévia ----------
// Quem traz duzentos "Plan to Read" não quer desmarcar um por um.
describe("marcar por tipo e por status", () => {
  it("um toque desmarca o grupo inteiro, e outro marca de volta", async () => {
    await verPrevia([
      entrada({ idExterno: "1", titulo: "Berserk", titulos: ["Berserk"] }),
      entrada({
        idExterno: "2",
        titulo: "Monster",
        titulos: ["Monster"],
        statusExterno: "PLANNING",
      }),
      entrada({
        idExterno: "3",
        titulo: "Frieren",
        titulos: ["Frieren"],
        tipo: "anime",
        statusExterno: "PLANNING",
      }),
    ]);
    expect(screen.getByRole("button", { name: /^Importar 3/ })).toBeTruthy();
    const fila = screen.getByRole("button", { name: /^Fila \(2\)/ });
    fireEvent.click(fila);
    expect(screen.getByRole("button", { name: /^Importar 1/ })).toBeTruthy();
    expect(fila.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: /Anime \(1\)/ }));
    expect(screen.getByRole("button", { name: /^Importar 2/ })).toBeTruthy();
  });

  it("com um grupo só, não há recorte", async () => {
    await verPrevia([entrada()]);
    expect(screen.queryByRole("group", { name: "Marcar por tipo" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Marcar por status" })).toBeNull();
  });
});
