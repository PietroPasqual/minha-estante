import { describe, it, expect, vi, beforeEach } from "vitest";

const listarObras = vi.fn(async () => [
  { id: "B1", name: "Obra do outro", chapter: 1, status: "lendo", tags: [] },
]);
vi.mock("../services/estanteService", () => ({
  listarObras: (...a) => listarObras(...a),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";

const estadoDeA = {
  user: { id: "A" },
  obras: [{ id: "A1", name: "Obra da conta A", chapter: 5, status: "lendo", tags: [] }],
  amizades: [{ id: "am1", de: "A", para: "X", status: "aceita" }],
  nomes: { X: { nome: "Amigo do A" } },
  grupos: [{ id: "g1", nome: "Grupo do A" }],
  perfil: { display_name: "Pessoa A", username: "pessoa_a" },
  naoLidas: ["X"],
  visitas: 42,
  carregando: false,
  novidades: {},
  leituras: [{ delta: 1, created_at: "2026-01-01T12:00:00Z" }],
  feed: [{ id: "e1", tipo: "postou", user_id: "A" }],
  feedCursor: { created_at: "2026-01-01T12:00:00Z", id: "e1" },
  feedFim: true,
  feedCurtidas: { e1: { n: 1, eu: true } },
  feedReposts: { e1: { n: 1, eu: true } },
  feedComentariosContagem: { e1: 1 },
  feedComentarios: { e1: [{ id: "c1", texto: "oi" }] },
  comentandoEm: { atividadeId: "e1" },
  seguindo: new Set(["X"]),
  colecoes: [{ nome: "Favoritas", visibilidade: "link", token: "abc123" }],
  colecaoOcupada: new Set(["Favoritas"]),
};

const modaisDeA = {
  formAberto: estadoDeA.obras[0],
  historicoObra: estadoDeA.obras[0],
  citacaoObra: estadoDeA.obras[0],
  recomendando: estadoDeA.obras[0],
  legendaAberto: { frase: "Obra privada de A", onPublicar: vi.fn() },
  novoPostAberto: true,
  repostarAberto: { texto: "Post de A" },
  denunciaAberta: { alvoId: "alvo-de-A", titulo: "Privado" },
  bloqueioAberto: { id: "X", nome: "Amigo de A" },
  depoimentoAberto: { donoId: "X", existente: { texto: "Depoimento de A" } },
  miniPerfil: { id: "X", nome: "Amigo de A" },
  amigoPerfilAberto: { id: "X", nome: "Amigo de A" },
  statsAberto: true,
  roletaAberta: true,
  ordemModulosAberta: true,
  retrospectivaAberta: 2026,
  fichaAberta: { titulo: "Catálogo aberto por A" },
  painelConfig: "conta",
  trocaSessaoPendente: estadoDeA.obras[0],
  escolhaFocoAberta: true,
  confirmarEncerrarSessao: true,
};
const modaisFechados = Object.fromEntries(
  Object.entries(modaisDeA).map(([chave, valor]) => [
    chave,
    typeof valor === "boolean" ? false : null,
  ])
);

// Sair e entrar com outra conta deixava a estante anterior na tela até a
// rede responder — quem pegasse o aparelho veria as obras de quem saiu.
describe("trocar de conta não vaza dados", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState(estadoDeA);
  });

  it("as obras da conta anterior somem na hora", () => {
    useStore.getState().setUser({ id: "B" });
    expect(useStore.getState().obras).toEqual([]);
  });

  it("amigos, grupos e perfil também somem", () => {
    useStore.getState().setUser({ id: "B" });
    const e = useStore.getState();
    expect(e.amizades).toEqual([]);
    expect(e.nomes).toEqual({});
    expect(e.grupos).toEqual([]);
    expect(e.perfil).toBeNull();
    expect(e.naoLidas).toEqual([]);
    expect(e.visitas).toBe(0);
  });

  it("o histórico de leitura da conta anterior some", () => {
    useStore.getState().setUser({ id: "B" });
    expect(useStore.getState().leituras).toEqual([]);
    expect(useStore.getState().streak.atual).toBe(0);
  });

  // Sem isto, o feed de quem saiu continuava na tela até `quantosAmigos`
  // (a dependência do efeito em FeedCard) mudar de valor — e se a conta
  // nova tiver o MESMO número de amigos aceitos que a anterior (comum
  // com contas novas, ambas em 0), o efeito nunca refaz a busca, e o
  // feed de outra pessoa fica visível indefinidamente.
  it("o feed (posts, comentários, curtidas) da conta anterior some", () => {
    useStore.getState().setUser({ id: "B" });
    const e = useStore.getState();
    expect(e.feed).toBeNull();
    expect(e.feedCursor).toBeNull();
    expect(e.feedFim).toBe(false);
    expect(e.feedCurtidas).toEqual({});
    expect(e.feedReposts).toEqual({});
    expect(e.feedComentariosContagem).toEqual({});
    expect(e.feedComentarios).toEqual({});
    expect(e.comentandoEm).toBeNull();
    expect(e.seguindo).toBeNull();
  });

  // `carregarColecoes` (colecoesSlice) só busca de novo se `colecoes`
  // estiver vazio ou a última busca tiver mais de 30s — sem limpar
  // aqui, trocar de conta dentro dessa janela mostrava a lista de
  // coleções publicadas de quem saiu.
  it("as coleções publicadas da conta anterior somem", () => {
    useStore.getState().setUser({ id: "B" });
    expect(useStore.getState().colecoes).toBeNull();
    expect(useStore.getState().colecaoOcupada).toEqual(new Set());
  });

  it("telas abertas da conta anterior são fechadas", () => {
    useStore.setState({
      chatAberto: { tipo: "amigo", id: "X", nome: "Amigo" },
      amigoAberto: { id: "X" },
    });
    useStore.getState().setUser({ id: "B" });
    expect(useStore.getState().chatAberto).toBeNull();
    expect(useStore.getState().amigoAberto).toBeNull();
  });

  it.each(["direta", "logout/login", "volta à mesma conta"])(
    "remove todos os alvos e rascunhos de modal na troca %s",
    (caminho) => {
      useStore.setState(modaisDeA);
      const versao = useStore.getState().versaoDaSessao;
      if (caminho !== "direta") {
        useStore.getState().setUser(null);
        expect(useStore.getState()).toMatchObject(modaisFechados);
      }
      useStore.getState().setUser({ id: caminho === "volta à mesma conta" ? "A" : "B" });
      expect(useStore.getState()).toMatchObject(modaisFechados);
      expect(useStore.getState().versaoDaSessao).toBeGreaterThan(versao);
    }
  );

  it("a identidade nova e a limpeza são uma única atualização", () => {
    useStore.setState(modaisDeA);
    const observar = vi.fn();
    const parar = useStore.subscribe(observar);
    useStore.getState().setUser({ id: "B" });
    parar();
    expect(observar).toHaveBeenCalledTimes(1);
    expect(observar.mock.calls[0][0]).toMatchObject({ user: { id: "B" }, ...modaisFechados });
  });

  it("renovar a mesma conta mantém modais, rascunhos e versão", () => {
    useStore.setState(modaisDeA);
    const versao = useStore.getState().versaoDaSessao;
    useStore.getState().setUser({ id: "A", email: "token-renovado@exemplo.com" });
    expect(useStore.getState()).toMatchObject(modaisDeA);
    expect(useStore.getState().historicoObra).toBe(modaisDeA.historicoObra);
    expect(useStore.getState().versaoDaSessao).toBe(versao);
  });

  it("a troca não apaga guia, recuperação, preferências nem o timer com dono", () => {
    const preservado = {
      guiaAberto: true,
      recoveryAberto: true,
      viewMode: "grade",
      filtroTipo: "livro",
      mostrarNotasNoCard: false,
      somSessaoPermitido: true,
      painelSessao: { x: 20, y: 40 },
      sessaoLeitura: { usuarioId: "A", obraId: "A1" },
    };
    useStore.setState(preservado);
    useStore.getState().setUser({ id: "B" });
    expect(useStore.getState()).toMatchObject(preservado);
  });

  it("sair (user null) também limpa", () => {
    useStore.getState().setUser(null);
    expect(useStore.getState().obras).toEqual([]);
  });

  it("o MESMO usuário não perde os dados", () => {
    useStore.getState().setUser({ id: "A", email: "novo-objeto@x.com" });
    expect(useStore.getState().obras).toHaveLength(1); // nada foi apagado
  });

  it("depois de trocar, carrega a estante da conta nova", async () => {
    useStore.getState().setUser({ id: "B" });
    await useStore.getState().carregarObras();
    expect(useStore.getState().obras[0].name).toBe("Obra do outro");
  });
});

// A fila offline é por conta: alterações pendentes de quem sai não podem
// acabar enviadas na conta de quem entra — nem serem descartadas.
describe("sair com alterações pendentes", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({ ...estadoDeA, pendentes: 0, toast: null });
  });

  it("sem pendências, sair é liberado direto", async () => {
    const ok = await useStore.getState().sairComSeguranca();
    expect(ok).toBe(true);
  });

  it("offline com pendências, avisa e não deixa sair", async () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    useStore.setState({ pendentes: 3 });

    const ok = await useStore.getState().sairComSeguranca();
    expect(ok).toBe(false);
    expect(useStore.getState().toast.msg).toContain("Conecte-se");

    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  });

  it("online com pendências, envia antes de liberar a saída", async () => {
    const { filaAdd, filaLer } = await import("../lib/fila");
    filaAdd({ t: "update", id: "A1", fields: { chapter: 9 } });
    useStore.setState({ pendentes: 1 });

    const ok = await useStore.getState().sairComSeguranca();
    expect(ok).toBe(true);
    expect(filaLer()).toEqual([]); // fila enviada e limpa
  });

  it("a fila não sobra para a próxima conta", async () => {
    const { filaAdd, filaLer } = await import("../lib/fila");
    filaAdd({ t: "update", id: "A1", fields: { chapter: 9 } });
    useStore.setState({ pendentes: 1 });

    await useStore.getState().sairComSeguranca();
    useStore.getState().setUser({ id: "B" });
    expect(filaLer()).toEqual([]);
  });
});

// Além do estado em memória e da fila, o app guarda progresso solto no
// aparelho: meta da semana, capítulos "já conhecidos" e conquistas.
// Como essas chaves não são por usuário, quem entrasse depois herdava
// tudo — a meta de outra pessoa aparecia já preenchida.
describe("progresso guardado no aparelho não passa para a próxima conta", () => {
  beforeEach(() => localStorage.clear());

  it("sair limpa meta, capítulos conhecidos e conquistas", async () => {
    vi.resetModules();
    vi.doMock("../lib/supabase", () => ({
      sb: { auth: { signOut: async () => ({ error: null }) } },
    }));
    const { logout } = await import("../services/authService");
    const { registrarLeitura, lerMeta } = await import("../lib/meta");
    const { marcarComoVisto, lerConhecidos } = await import("../lib/novidades");

    registrarLeitura(20);
    marcarComoVisto([{ id: "obra1", last_chapter: 50 }]);
    localStorage.setItem("achv:coruja", "1");
    expect(lerMeta().lidos).toBe(20);

    await logout();

    expect(lerMeta().lidos).toBe(0);
    expect(lerConhecidos()).toEqual({});
    expect(localStorage.getItem("achv:coruja")).toBeNull();
  });

  it("as preferências do aparelho continuam depois de sair", async () => {
    vi.resetModules();
    vi.doMock("../lib/supabase", () => ({
      sb: { auth: { signOut: async () => ({ error: null }) } },
    }));
    const { logout } = await import("../services/authService");

    localStorage.setItem("me-theme", "dark");
    localStorage.setItem("estante:view", "grade");
    await logout();

    expect(localStorage.getItem("me-theme")).toBe("dark");
    expect(localStorage.getItem("estante:view")).toBe("grade");
  });
});

// ---------- a fila offline é a quarta coisa que troca de dono ----------
// O cabeçalho do authSlice já dizia que `setUser` "limpa estante, social,
// fila e telas de uma vez". Das quatro, a fila era a única que ele NÃO
// tocava: ela vivia numa chave só do aparelho, e o que a conta A tinha
// escrito sem rede subia depois pela conta B — com as credenciais de B, e
// `obras.user_id` tem `default auth.uid()`. A obra de A nascia na estante
// de B.
describe("a fila offline segue a conta", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({ user: null, pendentes: 0 });
  });

  it("o que A enfileirou não vai para a fila de B", () => {
    const { setUser, enfileirar } = useStore.getState();
    setUser({ id: "A" });
    enfileirar({ t: "update", id: "o1", fields: { chapter: 5 } });
    expect(useStore.getState().pendentes).toBe(1);

    setUser({ id: "B" });
    expect(useStore.getState().pendentes, "B herdou a pendência de A").toBe(0);
  });

  it("e volta a aparecer quando A volta", () => {
    const { setUser, enfileirar } = useStore.getState();
    setUser({ id: "A" });
    enfileirar({ t: "update", id: "o1", fields: { chapter: 5 } });
    setUser({ id: "B" });
    setUser({ id: "A" });
    expect(useStore.getState().pendentes, "a alteração de A se perdeu").toBe(1);
  });

  // Sem isto, quem tinha fila guardada de uma sessão anterior entrava e
  // via `pendentes: 0` — e `sincronizar` desiste na primeira linha
  // quando a contagem é zero, então a fila nunca subia.
  it("o primeiro login da sessão já enxerga a fila guardada", () => {
    localStorage.setItem(
      "sync:fila:A",
      JSON.stringify([{ t: "update", id: "o1", fields: { chapter: 5 }, n: 1, userId: "A" }])
    );
    useStore.getState().setUser({ id: "A" });
    expect(useStore.getState().pendentes).toBe(1);
  });
});

// ---------- "salvo offline" precisa ser verdade ----------
// A fila passou a responder se a gravação PERSISTIU. Com a cota
// estourada ou o armazenamento bloqueado, a operação vale só na sessão —
// e a pessoa precisa saber disso, senão fecha a aba achando que guardou.
describe("o aviso de que não deu para guardar", () => {
  const cheio = () =>
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((chave) => {
      if (String(chave).includes("sonda")) return;
      throw new DOMException("QuotaExceededError");
    });

  beforeEach(() => {
    localStorage.clear();
    useStore.setState({ user: null, pendentes: 0, toast: null, persistenciaLocalOk: true });
  });

  afterEach(() => vi.restoreAllMocks());

  it("avisa quando a alteração não ficou guardada", () => {
    const { setUser, enfileirar } = useStore.getState();
    setUser({ id: "A" });
    cheio();

    expect(enfileirar({ t: "update", id: "o1", fields: { chapter: 2 } })).toBe(false);
    const aviso = String(useStore.getState().toast?.msg || useStore.getState().toast || "");
    expect(aviso, "fechou a aba achando que tinha guardado").toMatch(/fechar a aba/i);
  });

  // Marcar capítulo enfileira a cada toque. Um aviso por operação viraria
  // uma fila de toasts, e a pessoa deixaria de ler qualquer um deles.
  it("avisa uma vez, e não a cada operação", () => {
    const { setUser, enfileirar } = useStore.getState();
    setUser({ id: "A" });
    cheio();

    enfileirar({ t: "update", id: "o1", fields: { chapter: 2 } });
    useStore.setState({ toast: null });
    enfileirar({ t: "update", id: "o2", fields: { chapter: 3 } });
    expect(useStore.getState().toast, "avisou de novo na operação seguinte").toBeNull();
  });

  it("não avisa quando está tudo bem", () => {
    const { setUser, enfileirar } = useStore.getState();
    setUser({ id: "A" });
    expect(enfileirar({ t: "update", id: "o1", fields: { chapter: 2 } })).toBe(true);
    expect(useStore.getState().toast).toBeNull();
  });
});
