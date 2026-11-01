import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const emAltaAgora = vi.hoisted(() => vi.fn(async () => []));
const popularesDeSempre = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/feedService", () => ({
  emAltaAgora: (...a) => emAltaAgora(...a),
  popularesDeSempre: (...a) => popularesDeSempre(...a),
}));

import { useStore } from "../../../store/useStore";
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

const POPULARES = [
  {
    midia_id: "p1",
    titulo: "One Piece",
    capa_url: null,
    tipo: "manga",
    n_pessoas: 34,
    total: 1140,
  },
  { midia_id: "p2", titulo: "Frieren", capa_url: null, tipo: "anime", n_pessoas: 3, total: 28 },
];

// A tira lê a estante para saber o que você já tem, e chama a store para
// adicionar. `obras: []` é o padrão dos testes; quem precisa de outra
// coisa chama `estante()` de novo.
const adicionarDoCatalogo = vi.fn();
const irParaObra = vi.fn();
const estante = (obras = []) => useStore.setState({ obras, adicionarDoCatalogo, irParaObra });

beforeEach(() => {
  vi.clearAllMocks();
  emAltaAgora.mockResolvedValue([]);
  popularesDeSempre.mockResolvedValue([]);
  // `mockReset` e não só o `clearAllMocks` acima: aquele limpa as
  // CHAMADAS e mantém a implementação, então a promessa presa de um
  // teste de "Adicionando…" vazaria para os seguintes.
  adicionarDoCatalogo.mockReset();
  irParaObra.mockReset();
  estante();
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

  // ---------- dois controles por linha, e nunca um dentro do outro ----------
  // O corpo (capa e nome) ABRE a ficha; o botão do fim ADICIONA. Botão
  // dentro de botão não é HTML válido, e o efeito prático é pior que o
  // formal: o toque no filho sobe para o pai, e adicionar abriria a ficha
  // junto. Se um `<a>` aparecer aqui, é porque alguém criou uma tela de
  // mídia e esqueceu de contar a este teste.
  it("cada linha tem DOIS botões — abrir e adicionar — e nenhum aninhado", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(container.querySelectorAll(".em-alta button")).toHaveLength(LISTA.length * 2);
    expect(container.querySelectorAll(".em-alta-abrir")).toHaveLength(LISTA.length);
    expect(container.querySelectorAll(".em-alta-add")).toHaveLength(LISTA.length);
    expect(container.querySelectorAll(".em-alta a")).toHaveLength(0);
    // A linha em si continua não sendo um controle: ela é a moldura dos
    // dois, e os dois são irmãos.
    expect(container.querySelector(".em-alta-item").tagName).toBe("DIV");
    expect(container.querySelectorAll(".em-alta button button")).toHaveLength(0);
  });

  // Se um dia a tela de mídia existir, este teste cai junto com o
  // `<div>` — e é assim que ele avisa que a decisão mudou.
  it("a lista monta sem receber prop nenhuma", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("Vinland Saga"));
  });
});

// ---------- a tira das populares de sempre ----------
// A irmã sem janela da lista de cima. O nome também é decisão: foi
// pedida como "mais vistas de todo o tempo", e este app NÃO TEM
// visualização — não existe evento de "abriu a obra". O que existe é
// quantas pessoas têm a obra na estante, e é isso que o cartão escreve.
describe("Populares de sempre", () => {
  it("conta PESSOAS QUE TÊM, e escreve isso", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.textContent).toContain("34 pessoas têm");
    // Nunca "visualizações", "views" ou "mais vistas": o número não é
    // isso, e o título não pode prometer o que o banco não mede.
    expect(container.textContent).not.toMatch(/vist[ao]s?|visualiz/i);
  });

  it("uma pessoa fica no singular, e o verbo concorda", async () => {
    popularesDeSempre.mockResolvedValue([{ ...POPULARES[0], n_pessoas: 1 }]);
    const { container } = render(<EmAlta />);
    // O piso de 3 mora no banco, então este caso não chega pela função
    // de verdade — a tela não pode depender disso para escrever
    // português ("1 pessoas têm" é o que ninguém escreve de propósito).
    await waitFor(() => expect(container.textContent).toContain("1 pessoa tem"));
  });

  // Quem não tem nada aqui é o CATÁLOGO, e isso é pendência nossa. Um
  // cartão vazio explicando que está vazio é ruído.
  it("sem populares, a tira nem aparece", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(container.textContent).not.toContain("Populares de sempre");
    expect(container.querySelector(".populares-tira")).toBeNull();
  });

  // ---------- a semana vazia não esvazia a aba ----------
  // "Em alta" fica vazio sempre que ninguém usa o app por sete dias — é
  // o normal num app pequeno. Sem a tira embaixo, a aba vira só um
  // kaomoji.
  it("aparece MESMO com a semana vazia", async () => {
    emAltaAgora.mockResolvedValue([]);
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.textContent).toContain("Ainda sem nada em alta");
  });

  // Uma região que rola só com o dedo não existe para quem usa teclado
  // (WCAG 2.1.1). O `tabIndex` é o que faz as setas rolarem a tira.
  it("a tira recebe foco e tem rótulo", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.querySelector(".populares-tira")).toBeTruthy());
    const tira = container.querySelector(".populares-tira");
    expect(tira.getAttribute("tabindex")).toBe("0");
    expect(tira.getAttribute("aria-label")).toBeTruthy();
  });

  // ---------- o cartão abre a ficha; o botão de baixo adiciona ----------
  // Os mesmos dois controles da lista da semana, pelas mesmas razões —
  // inclusive a de não aninhá-los.
  it("cada cartão tem DOIS botões — abrir e adicionar — e nenhum link", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.querySelectorAll(".populares .popular-abrir")).toHaveLength(POPULARES.length);
    expect(container.querySelectorAll(".populares .popular-add")).toHaveLength(POPULARES.length);
    // só a tira: as setas do cabeçalho são outros dois botões, de fora dela
    expect(container.querySelectorAll(".populares-tira button")).toHaveLength(POPULARES.length * 2);
    expect(container.querySelectorAll(".populares button button")).toHaveLength(0);
    expect(container.querySelectorAll(".populares a")).toHaveLength(0);
  });

  // ---------- setas para quem usa mouse ----------
  it("as setas do cabeçalho rolam a tira para os dois lados", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    const tira = container.querySelector(".populares-tira");
    tira.scrollBy = vi.fn();

    fireEvent.click(getByRole("button", { name: "Ver as próximas" }));
    expect(tira.scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ left: 320 }));
    fireEvent.click(getByRole("button", { name: "Ver as anteriores" }));
    expect(tira.scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ left: -320 }));
  });

  // ---------- o número embaixo da capa, e a unidade dele ----------
  // "cap." num anime seria o mesmo defeito que a estante já corrigiu uma
  // vez: o mesmo número com dois nomes. A unidade sai do tipo da obra.
  it("escreve o total com a unidade do tipo", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.textContent).toContain("1140 cap.");
    expect(container.textContent).toContain("28 ep.");
  });

  // Obra que ninguém preencheu vem com `total` nulo. Escrever "0 cap."
  // faria a tira dizer que a obra não tem capítulo nenhum.
  it("sem total conhecido, não escreve unidade nenhuma", async () => {
    popularesDeSempre.mockResolvedValue([{ ...POPULARES[0], total: null }]);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.textContent).toContain("34 pessoas têm");
    expect(container.textContent).not.toMatch(/cap\.|ep\./);
  });

  // A tira é um ranking, e o número é o que faz ela se ler como um.
  it("numera os cartões na ordem em que vieram", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    const posicoes = [...container.querySelectorAll(".popular-posicao")].map((e) => e.textContent);
    expect(posicoes).toEqual(["1", "2"]);
  });
});

// ---------- adicionar a obra à sua estante ----------
// A única ação da seção, e ela é a MESMA nas duas listas: a lista da
// semana e a tira de baixo mostram as mesmas obras com frequência, e dois
// botões diferentes para a mesma obra na mesma tela seriam duas
// perguntas onde há uma.
describe("o botão de começar", () => {
  it("chama a store com a mídia do cartão", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("One Piece"));

    fireEvent.click(getByRole("button", { name: "Adicionar One Piece na Fila" }));
    expect(adicionarDoCatalogo).toHaveBeenCalledWith(POPULARES[0]);
  });

  // A lista da semana passou a ter o botão. Antes ela era só leitura: dava
  // para ver o que a semana inteira estava lendo e não guardar nada.
  it("as linhas da semana também adicionam", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("Berserk"));

    fireEvent.click(getByRole("button", { name: "Adicionar Berserk na Fila" }));
    expect(adicionarDoCatalogo).toHaveBeenCalledWith(LISTA[0]);
  });

  // O rótulo visível é o mesmo em todos os cartões; o acessível diz de
  // qual obra se trata, porque a tela tem vinte botões com o mesmo texto.
  // ---------- os rótulos encurtaram ----------
  // "＋ Quero começar" e "Abrir na minha estante" quebravam em duas
  // linhas dentro do botão a 390px, cinco vezes na mesma rolagem. O
  // porquê da troca (e por que ela é no rótulo, e não no CSS) está no
  // cabeçalho do BotaoQueroComecar.jsx. Os rótulos ACESSÍVEIS continuam
  // sendo a frase inteira, e é isso que os `getByRole` abaixo usam.
  it("o rótulo é o mesmo nas duas listas, e o acessível nomeia a obra", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("One Piece"));

    const daSemana = getByRole("button", { name: "Adicionar Berserk na Fila" });
    const daTira = getByRole("button", { name: "Adicionar One Piece na Fila" });
    expect(daSemana.textContent).toBe("＋ Fila");
    expect(daTira.textContent).toBe(daSemana.textContent);
  });

  // ---------- enquanto o banco não responde ----------
  // A trava contra o toque dobrado mora na store; isto aqui é o que a
  // pessoa VÊ. Um botão que continua dizendo "＋ Fila" depois do
  // toque parece que não funcionou, e convida ao segundo.
  it("mostra `Adicionando…` e não aceita um segundo toque enquanto espera", async () => {
    let soltar;
    adicionarDoCatalogo.mockImplementation(() => new Promise((r) => (soltar = r)));
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("One Piece"));

    const botao = getByRole("button", { name: "Adicionar One Piece na Fila" });
    fireEvent.click(botao);
    await waitFor(() => expect(botao.textContent).toContain("Adicionando"));
    expect(botao.disabled).toBe(true);

    fireEvent.click(botao);
    expect(adicionarDoCatalogo).toHaveBeenCalledTimes(1);

    soltar();
    await waitFor(() => expect(botao.textContent).toContain("Fila"));
  });

  // Só o cartão tocado espera: os outros nove continuam clicáveis.
  it("o botão dos outros cartões não é afetado", async () => {
    let soltar;
    adicionarDoCatalogo.mockImplementation(() => new Promise((r) => (soltar = r)));
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("One Piece"));

    fireEvent.click(getByRole("button", { name: "Adicionar One Piece na Fila" }));
    await waitFor(() =>
      expect(getByRole("button", { name: "Adicionar One Piece na Fila" }).disabled).toBe(true)
    );
    expect(getByRole("button", { name: "Adicionar Frieren na Fila" }).disabled).toBe(false);
    soltar();
  });

  // ---------- quem já tem a obra ganha um CAMINHO ----------
  // Era um "Na estante" desabilitado: informação correta e destino
  // nenhum. Quem reconhece a obra na lista quer chegar nela, e procurá-la
  // na estante à mão é seção, aba e rolagem.
  //
  // Pelo `midia_id`, que é identidade: pega inclusive o caso em que a obra
  // está na estante com outro nome.
  it("obra já vinculada abre a obra da estante, e não adiciona", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    const minha = { id: "o1", name: "Outro nome qualquer", tipo: "manga", midia_id: "p1" };
    estante([minha]);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("One Piece"));

    const botao = getByRole("button", { name: "Abrir One Piece na minha estante" });
    expect(botao.textContent).toBe("Ver na estante");
    // `.disabled` e não `toBeDisabled`: o projeto não usa jest-dom.
    expect(botao.disabled).toBe(false);

    fireEvent.click(botao);
    expect(irParaObra).toHaveBeenCalledWith(minha);
    expect(adicionarDoCatalogo).not.toHaveBeenCalled();
  });

  // E pelo NOME também: 756 das 886 obras do banco de hoje não têm
  // vínculo, então sem esta conferência quem já tem a obra à moda antiga
  // ganharia uma segunda cópia.
  it("obra sem vínculo, mas com o mesmo nome, também conta", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    estante([{ id: "o1", name: "one piece", tipo: "manga", midia_id: null }]);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.textContent).toContain("Ver na estante");
  });

  // ---------- e o nome sozinho NÃO funde adaptação ----------
  // "Vinland Saga" está nas duas listas em tipos diferentes. Ter o mangá
  // não pode fazer o anime dizer que já está na estante: são duas obras,
  // com dois progressos, em duas unidades.
  it("mesmo título de tipo diferente continua adicionável", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    estante([{ id: "o1", name: "Vinland Saga", tipo: "manga", midia_id: null }]);
    const { container, getByRole } = render(<EmAlta />);
    await waitFor(() => expect(container.textContent).toContain("Vinland Saga"));

    // A linha do anime segue oferecendo o botão de adicionar…
    fireEvent.click(getByRole("button", { name: "Adicionar Vinland Saga na Fila" }));
    expect(adicionarDoCatalogo).toHaveBeenCalledWith(LISTA[1]);
    expect(container.textContent).not.toContain("Ver na estante");
  });

  // Estante vazia é o caso comum de quem abre a aba pela primeira vez, e
  // `obras` pode nem ter chegado ainda.
  it("estante ainda não carregada não quebra a tira", async () => {
    popularesDeSempre.mockResolvedValue(POPULARES);
    useStore.setState({ obras: undefined, adicionarDoCatalogo, irParaObra });
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.querySelectorAll(".popular-add")).toHaveLength(2);
  });
});

// ---------- ausência não é falha, e uma seção não derruba a outra ----------
// O serviço engolia todo erro e devolvia lista vazia: quem abrisse a aba
// com o banco fora do ar lia "ainda sem nada em alta" — uma afirmação
// sobre a comunidade, feita a partir de uma pergunta que nunca foi
// respondida. Agora o `feedService` deixa a falha subir, e cada lista
// responde por si.
describe("quando uma consulta falha", () => {
  it("a semana que falhou diz que falhou, e oferece tentar de novo", async () => {
    emAltaAgora.mockRejectedValueOnce(new Error("caiu"));
    emAltaAgora.mockResolvedValueOnce(LISTA);
    const { container, getByRole } = render(<EmAlta />);

    await waitFor(() =>
      expect(container.textContent).toMatch(/não foi possível carregar o que está em alta/i)
    );
    // E não a frase do vazio, que fala da comunidade e não da consulta.
    expect(container.textContent).not.toContain("Ainda sem nada em alta");

    fireEvent.click(getByRole("button", { name: "Tentar novamente" }));
    await waitFor(() => expect(container.textContent).toContain("Berserk"));
  });

  // Duas consultas independentes, dois arquivos SQL que podem ter sido
  // rodados em épocas diferentes: a metade que respondeu continua na tela.
  it("a semana quebrada não leva a tira das populares junto", async () => {
    emAltaAgora.mockRejectedValue(new Error("caiu"));
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("One Piece"));
    expect(container.textContent).toMatch(/não foi possível carregar o que está em alta/i);
  });

  it("e a tira quebrada não leva a semana junto", async () => {
    emAltaAgora.mockResolvedValue(LISTA);
    popularesDeSempre.mockRejectedValue(new Error("caiu"));
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Berserk"));
    expect(container.textContent).toMatch(/não foi possível carregar as populares/i);
  });

  // Sem rede, "Tentar novamente" é conselho para quem não tem como
  // tentar: o texto muda e o botão sai.
  it("sem conexão, a frase é outra e não manda tentar de novo", async () => {
    const online = Object.getOwnPropertyDescriptor(navigator, "onLine");
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    emAltaAgora.mockRejectedValue(new Error("caiu"));
    const { container, queryByRole } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toMatch(/sem conexão/i));
    expect(queryByRole("button", { name: "Tentar novamente" })).toBeNull();
    if (online) Object.defineProperty(navigator, "onLine", online);
  });
});

// ---------- a semana vazia aponta para o que sobrou ----------
// "Em alta" fica vazio sempre que ninguém usa o app por sete dias — é o
// normal num app pequeno. O vazio diz o que falta ACONTECER e para onde
// ir enquanto isso.
describe("a semana sem movimento", () => {
  // Vazia, a semana desce para o fim e vira uma linha discreta: abrir a
  // aba e dar de cara com "Ainda sem nada" era a primeira impressão de
  // quem acabou de chegar, com as populares prontas logo abaixo.
  it("as populares sobem, e o aviso da semana vai para depois delas", async () => {
    emAltaAgora.mockResolvedValue([]);
    popularesDeSempre.mockResolvedValue(POPULARES);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Ainda sem nada em alta"));
    expect(container.textContent).toContain("One Piece");
    const texto = container.textContent;
    expect(texto.indexOf("One Piece")).toBeLessThan(texto.indexOf("Ainda sem nada em alta"));
    expect(container.querySelector(".empty"), "o aviso grande saiu").toBeNull();
  });

  it("e, sem populares, aponta para a busca no catálogo", async () => {
    emAltaAgora.mockResolvedValue([]);
    popularesDeSempre.mockResolvedValue([]);
    const { container } = render(<EmAlta />);

    await waitFor(() => expect(container.textContent).toContain("Ainda sem nada em alta"));
    expect(container.textContent).toMatch(/o campo acima procura qualquer obra/i);
  });
});

describe("Populares de sempre — as duas consultas", () => {
  // Duas consultas independentes: encadeá-las faria a segunda esperar a
  // primeira sem precisar.
  it("as duas consultas saem juntas", async () => {
    render(<EmAlta />);
    await waitFor(() => expect(emAltaAgora).toHaveBeenCalled());
    expect(popularesDeSempre).toHaveBeenCalled();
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

  // ---------- descoberta não convidada não mostra adulto ----------
  // A mesma régua que a tira de baixo ganhou, e a lista de cima é a
  // outra metade da mesma aba: `vincular_midia` guarda o `p_adulto` do
  // catálogo, então existe obra marcada, e três pessoas mexendo nela
  // numa semana bastavam para a capa abrir a tela de todo mundo. O
  // `buscarSugestoes` já filtra `adulto !== true` pelo mesmo motivo.
  //
  // Nos DOIS corpos, e não no arquivo inteiro: o cabeçalho explica a
  // regra citando o predicado, então um `toContain` no texto passaria
  // com o comentário e as consultas sem o filtro.
  it("nem a que grava nem a que lê levam obra marcada como adulta", () => {
    for (const f of ["recalcular_em_alta", "em_alta_agora"]) {
      const daqui = sql.slice(sql.indexOf(`function public.${f}`));
      expect(daqui.slice(0, daqui.indexOf("$$;")), f).toContain("m.adulto is not true");
    }
  });

  // O filtro na leitura não é repetição à toa: a tabela é refeita de
  // hora em hora, e sem ele uma obra marcada como adulta logo depois de
  // um recálculo ficaria na tela até o próximo.
  it("a leitura filtra sozinha, sem depender do último recálculo", () => {
    const leitura = sql.slice(sql.indexOf("create function public.em_alta_agora"));
    expect(leitura.slice(0, leitura.indexOf("$$;"))).toContain("m.adulto is not true");
  });

  it("o custo do recálculo está medido no cabeçalho, não estimado", () => {
    expect(sql).toMatch(/atividades na janela\s+tempo do recálculo/);
    expect(sql).toMatch(/\d+,\d+ ms/);
  });
});

// ---------- e as da tira, no SQL dela ----------
describe("populares-de-sempre.sql", () => {
  const sql = readFileSync(
    resolve(import.meta.dirname, "../../../../../supabase/populares-de-sempre.sql"),
    "utf8"
  );

  // Mesma razão de todos os outros agregados sobre gente: a chave anon
  // está no bundle, então um piso no cliente não seria piso. Sem ele,
  // uma obra que UMA pessoa tem apareceria — e num acervo pequeno isso
  // aponta para uma pessoa só.
  it("tem piso de três pessoas, e ele está na função", () => {
    expect(sql).toContain("having count(distinct o.user_id) >= 3");
  });

  it("não devolve QUEM tem a obra", () => {
    const corpo = sql.slice(sql.indexOf("create function public.populares_de_sempre"));
    expect(corpo.slice(0, corpo.indexOf("$$;"))).not.toContain("o.user_id,");
  });

  it("exige estar logado", () => {
    expect(sql).toContain("auth.uid() is not null");
  });

  it("é fechada para o anon", () => {
    expect(sql).toContain("revoke execute on function %s from anon");
  });

  // O número diz "está na estante de N pessoas", e arquivar é tirar da
  // estante. Mesma regra da `colecao_publica` e da `listas_do_perfil`.
  it("não conta obra arquivada", () => {
    expect(sql).toContain("_arquivada");
  });

  // ---------- descoberta não convidada não mostra adulto ----------
  // `vincular_midia` guarda o `p_adulto` do catálogo, então existe obra
  // marcada no acervo — e três pessoas com a mesma bastariam para a capa
  // dela abrir a aba de todo mundo. O `buscarSugestoes` já filtra
  // `adulto !== true` pelo mesmo motivo; a tira é o outro lugar onde o
  // app mostra obra que ninguém pediu.
  //
  // A asserção olha o CORPO da função, e não o arquivo: o cabeçalho
  // explica a regra citando o predicado, e um `toContain` no texto
  // inteiro passaria com o comentário e a consulta sem o filtro.
  it("não mostra obra marcada como adulta", () => {
    const corpo = sql.slice(sql.indexOf("create function public.populares_de_sempre"));
    expect(corpo.slice(0, corpo.indexOf("$$;"))).toContain("m.adulto is not true");
  });

  // O mesmo filtro na conta do relatório: um número que inclui o que a
  // tela não mostra faz procurar defeito onde não há.
  it("o relatório conta pelas mesmas condições da função", () => {
    const item = sql.slice(sql.indexOf("'quantas passariam do piso de 3 hoje'"));
    expect(item.slice(0, item.indexOf(") d)"))).toContain("m.adulto is not true");
  });

  // Sem o `least`, uma chamada direta com `limite => 100000` viraria
  // uma listagem do catálogo inteiro ordenada por popularidade.
  //
  // Dez nos DOIS números, e é isto que o teste trava: um padrão de dez
  // com teto de vinte seria um teto que não é teto — o cliente pediria
  // vinte e o banco entregaria.
  it("o cliente não consegue pedir mais que dez", () => {
    expect(sql).toContain("limit least(greatest(coalesce(limite, 10), 1), 10)");
    expect(sql).toContain("populares_de_sempre(limite int default 10)");
  });

  // ---------- o total é mediana, e o motivo está medido no cabeçalho ----------
  // O máximo seria mais fresco em obra em lançamento e entregaria a um
  // número digitado errado por UMA pessoa o rótulo que todo mundo lê. Se
  // alguém trocar por `max`, este teste cai junto com a decisão.
  it("o total vem da mediana de `last_chapter`, e não do máximo", () => {
    const corpo = sql.slice(sql.indexOf("create function public.populares_de_sempre"));
    const ate = corpo.slice(0, corpo.indexOf("$$;"));
    expect(ate).toContain("percentile_disc(0.5) within group (order by o.last_chapter)");
    expect(ate).not.toContain("max(o.last_chapter)");
  });

  // `midias` não guarda total de propósito (ver lib/catalogo.js): com
  // "primeiro que escreve ganha", o número da primeira pessoa a
  // catalogar ficaria congelado para todo mundo. O total sai de `obras`.
  it("o total sai de `obras`, e não de uma coluna nova em `midias`", () => {
    expect(sql).not.toMatch(/alter\s+table\s+public\.midias/i);
    expect(sql).not.toContain("m.total");
  });

  // Empate sem desempate faz a lista embaralhar entre duas aberturas, e
  // uma lista que se mexe sozinha parece defeito.
  it("desempata por midia_id, para a ordem ser estável", () => {
    expect(sql).toContain("order by count(distinct o.user_id) desc, o.midia_id");
  });

  // Ela NÃO tem tabela nem cron, ao contrário do em_alta — e a decisão
  // se apoia numa medição, não num palpite. Se alguém tirar os números
  // do cabeçalho, tirou também o que justifica a diferença.
  it("o custo está medido no cabeçalho, e diz quando isso muda", () => {
    expect(sql).toMatch(/linhas em obras\s+tempo/);
    expect(sql).toMatch(/\d+,\d+ ms/);
    expect(sql).toContain("100 mil");
  });

  it("não cria tabela nem agendamento", () => {
    expect(sql).not.toMatch(/create table/i);
    expect(sql).not.toMatch(/cron\.schedule/i);
  });
});

// ---------- filme: "Já assisti" ----------
describe("o filme na descoberta", () => {
  it("ganha “✓ Já assisti”, que adiciona já como visto", async () => {
    const { default: BotaoQueroComecar } = await import("../BotaoQueroComecar");
    const aoAdicionar = vi.fn(async () => {});
    const { getByRole } = render(
      <BotaoQueroComecar midia={{ titulo: "Parasita", tipo: "filme" }} aoAdicionar={aoAdicionar} />
    );
    fireEvent.click(getByRole("button", { name: "Marcar Parasita como já assistido" }));
    await waitFor(() =>
      expect(aoAdicionar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Parasita" }), {
        jaVisto: true,
      })
    );
  });

  it("o que não é filme continua só com “＋ Fila”", async () => {
    const { default: BotaoQueroComecar } = await import("../BotaoQueroComecar");
    const { queryByRole } = render(
      <BotaoQueroComecar midia={{ titulo: "Berserk", tipo: "manga" }} aoAdicionar={vi.fn()} />
    );
    expect(queryByRole("button", { name: /já assistido/ })).toBeNull();
  });
});
