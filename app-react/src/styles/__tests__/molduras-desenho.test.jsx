import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";
import { MOLDURAS, IDS_DAS_MOLDURAS } from "../../lib/molduras";
import MolduraArte from "../../components/MolduraArte";
import Avatar from "../../components/Avatar";
import { useStore } from "../../store/useStore";

const css = readFileSync(resolve(process.cwd(), "src/features/perfil/perfil.css"), "utf8");
const REGRAS = analisarCss(css);

// ---------- as molduras saíram do CSS ----------
// Elas nasceram desenhadas em `background` e `box-shadow`, e este
// arquivo conferia o CSS delas. O teto apareceu quando o dono pediu para
// se inspirar nas molduras do Steam e do Discord: CSS desenha linha
// reta, círculo e sombra, e aquelas são ilustração — pincelada, borda
// rasgada, orelha com curva.
//
// O desenho virou SVG embutido (`components/MolduraArte.jsx`), e o que
// este arquivo cobra mudou junto. O que NÃO mudou é o que ele protege:
// toda moldura existe, pinta com a cor de quem é dono dela, não usa o
// vermelho semântico, não baixa arquivo e não empurra o layout.

const desenho = (id) => {
  const { container } = render(<MolduraArte id={id} />);
  const svg = container.querySelector("svg");
  return { svg, html: svg ? svg.outerHTML : "" };
};

describe("toda moldura do catálogo tem desenho", () => {
  // Uma moldura sem arte é uma opção que a pessoa escolhe e não vê
  // acontecer nada. O catálogo, a arte e o CHECK do banco são três
  // listas; esta compara duas delas (o `listas-e-sql.test.js` compara a
  // terceira).
  it.each(IDS_DAS_MOLDURAS)("%s desenha alguma coisa", (id) => {
    const { svg } = desenho(id);
    cleanup();
    expect(svg, `a moldura ${id} não desenhou`).toBeTruthy();
    expect(svg.querySelectorAll("path, rect, circle, ellipse, polygon").length).toBeGreaterThan(0);
  });

  // Id desconhecido — de um banco à frente do app, ou de alguém
  // escrevendo direto na API — não pode derrubar a tela.
  it("id que não existe não desenha nada, e não quebra", () => {
    const { container } = render(<MolduraArte id="dourada-lendaria" />);
    expect(container.querySelector("svg")).toBe(null);
    cleanup();
  });
});

// ---------- a moldura é assinatura, e assinatura segue o acento ----------
// `--red` aqui faria a moldura ignorar a cor escolhida e, pior, usar a
// cor que significa "Lendo" e "perigo" no resto do app. A fronteira está
// travada em `vermelho-semantico.test.js`; esta é a metade positiva
// dela.
describe("todas pintam com o acento", () => {
  it.each(IDS_DAS_MOLDURAS)("%s usa var(--acento)", (id) => {
    const { html } = desenho(id);
    cleanup();
    expect(html).toMatch(/var\(--acento\)/);
  });

  it.each(IDS_DAS_MOLDURAS)("%s não usa var(--red)", (id) => {
    const { html } = desenho(id);
    cleanup();
    expect(html).not.toMatch(/var\(--red/);
  });

  it.each(IDS_DAS_MOLDURAS)("%s não tem cor escrita à mão", (id) => {
    const { html } = desenho(id);
    cleanup();
    // `#fff` passa: ele é o núcleo branco do neon, que é composição de
    // luz e não cor de marca. Qualquer outro literal é cor escolhida por
    // alguém, e escapa da paleta medida.
    const literais = (html.match(/#[0-9a-f]{3,8}\b/gi) || []).filter(
      (c) => !/^#(fff|000)$/i.test(c)
    );
    expect(literais, `${id} tem cor cravada`).toEqual([]);
  });
});

// ---------- nada de imagem externa ----------
// Dez PNG seriam dez arquivos baixados por quem abre um feed com dez
// autores, cada um em versão clara, escura e retina. SVG embutido viaja
// no pedaço do perfil, que já é adiado, e é pintado com a cor de cada
// pessoa sem baixar nada.
describe("desenhadas, e não baixadas", () => {
  it.each(IDS_DAS_MOLDURAS)("%s não pede arquivo", (id) => {
    const { html } = desenho(id);
    cleanup();
    expect(html).not.toMatch(/<image/i);
    // O único `url(` que pode aparecer é o `url(#id)` de um filtro do
    // próprio SVG, que não é rede.
    const externos = (html.match(/url\((?!#)/g) || []).length;
    expect(externos, `${id} aponta para fora`).toBe(0);
  });
});

// ---------- dois avatares na mesma tela não dividem o filtro ----------
// O `<filter>` do neon e da chama precisa de id, e id se repete: dois
// avatares com Neon no mesmo feed compartilhariam o desfoque do
// primeiro — e o segundo herdaria um borrão que não é dele quando o
// primeiro saísse da árvore. É `useId`, e este teste é quem guarda.
describe("o filtro é de cada instância", () => {
  it("dois neons na mesma tela têm ids diferentes", () => {
    const { container } = render(
      <>
        <MolduraArte id="brilho" />
        <MolduraArte id="brilho" />
      </>
    );
    const ids = [...container.querySelectorAll("filter")].map((f) => f.id);
    cleanup();
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });
});

// ---------- a moldura viva, e só onde pedem ----------
// Viva, a Chama vira um canvas de fogo e a Sombra, um de fumaça
// (MolduraChamaViva.jsx, MolduraSombraViva.jsx), redesenhados a cada
// quadro; a Orelhas e a Tracejada revezam quadros com `<animate>` do
// próprio SVG, o brilho da Janela anda com `<animateTransform>`, e nos
// Cantos as estrelas piscam e a faixa da onda atravessa o quadro; na
// Grade, as peças voam pelas paredes do túnel; na Soneca, o desenho
// inteiro troca de pose a cada 1,2 s — o céu, quem dorme e os Z; na
// Árvore, as folhas caem; no Vampiro, o morcego bate as asas; no
// Inverno, os flocos giram, as estrelas pulsam e quem se enrola balança. Nem
// canvas nem SMIL obedecem à regra global de `prefers-reduced-motion` do
// CSS — quem garante que eles somem é o componente, e estes testes
// guardam isso.
const pecasVivas = (container) =>
  container.querySelectorAll("animate, animateTransform, canvas").length;
const arte = (container) => container.querySelector(".moldura-arte");
describe("a moldura viva", () => {
  const vivas = [
    "chama",
    "sombra",
    "pontilhada",
    "orelhas",
    "tracejada",
    "serrilha",
    "cantos",
    "soneca",
    "arvore",
    "vampiro",
    "inverno",
  ];
  const comMenosMovimento = (sim) =>
    vi.stubGlobal("matchMedia", (q) => ({ matches: sim && q.includes("reduce"), media: q }));
  // o jsdom não desenha: sem isto, o canvas das molduras vivas reclama
  // no console a cada teste. O componente já sabe desistir sem contexto.
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(vivas)("%s parada não tem animação nenhuma", (id) => {
    const { container } = render(<MolduraArte id={id} />);
    expect(pecasVivas(container)).toBe(0);
    expect(arte(container).classList.contains("moldura-viva")).toBe(false);
  });

  it.each(vivas)("%s com animar se mexe e ganha a classe de viva", (id) => {
    comMenosMovimento(false);
    const { container } = render(<MolduraArte id={id} animar />);
    expect(pecasVivas(container)).toBeGreaterThan(0);
    expect(arte(container).classList.contains("moldura-viva")).toBe(true);
  });

  it.each(vivas)("%s fica parada para quem pediu menos movimento", (id) => {
    comMenosMovimento(true);
    const { container } = render(<MolduraArte id={id} animar />);
    expect(pecasVivas(container)).toBe(0);
    expect(arte(container).classList.contains("moldura-viva")).toBe(false);
  });

  // O Avatar baixa o desenho da moldura DEPOIS (ver o comentário lá), e
  // por isso o teste espera ele chegar em vez de olhar na hora.
  it("o Avatar repassa o pedido de animar", async () => {
    comMenosMovimento(false);
    const { container } = render(
      <Avatar classe="perfil-avatar" url={null} nome="Ana" moldura="chama" animarMoldura />
    );
    await waitFor(() =>
      expect(container.querySelector("canvas.moldura-viva[data-moldura='chama']")).toBeTruthy()
    );
  });

  it("o Avatar sem moldura não pede o desenho", () => {
    const { container } = render(<Avatar classe="perfil-avatar" url={null} nome="Ana" />);
    expect(container.querySelector(".moldura-arte")).toBeNull();
    expect(container.firstElementChild.className).not.toMatch(/com-moldura/);
  });
});

// ---------- a arte não pode mudar o TAMANHO do avatar ----------
// O tamanho vem de classe de superfície (36px no feed, 84px no perfil).
// A arte é `position: absolute`, então ela não participa do fluxo — e o
// `pointer-events: none` é o que impede o desenho de roubar o clique do
// botão que troca a foto.
describe("nenhuma empurra o layout nem rouba o clique", () => {
  // Na folha BASE, e não na do perfil: a moldura aparece no feed, no
  // rail e no chat, que não carregam `perfil.css`. Sem regra, o `<svg>`
  // vira elemento de fluxo com o tamanho padrão de SVG — 300 por 150 —
  // dentro de um avatar de 36px.
  const base = analisarCss(readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8"));
  const regra = base.find((r) => r.sel === ".moldura-arte");

  it("a caixa da arte existe", () => {
    expect(regra, "sumiu a regra da arte").toBeTruthy();
  });

  it("é absoluta e não recebe ponteiro", () => {
    expect(regra.corpo).toMatch(/position:\s*absolute/);
    expect(regra.corpo).toMatch(/pointer-events:\s*none/);
  });

  // `inset: -25%` casa com a `viewBox="-25 -25 150 150"`: é isso que faz
  // um ponto do desenho cair no mesmo lugar da foto em qualquer tamanho
  // de avatar. Mudar um sem o outro desloca todas as dez.
  it("a folga da caixa casa com a da viewBox", () => {
    expect(regra.corpo).toMatch(/inset:\s*-25%/);
    const { svg } = desenho("anel");
    cleanup();
    expect(svg.getAttribute("viewBox")).toBe("-25 -25 150 150");
  });

  // O Chrome estica o `<svg>` pelos quatro `inset`; o Safari não: dá a
  // ele 100% do avatar e ignora o `right` e o `bottom`. No iPhone do
  // dono (24/09) o desenho saía com dois terços da foto, no canto de
  // cima à esquerda. Os 150% são os 100 da foto mais os 25 de cada lado
  // da `viewBox`.
  it("a medida vai escrita, e não esticada pelo inset (Safari)", () => {
    expect(regra.corpo).toMatch(/(^|[;\s])width:\s*150%/);
    expect(regra.corpo).toMatch(/(^|[;\s])height:\s*150%/);
  });
});

// ---------- a caixa da moldura, que já quebrou duas vezes ----------
// A arte é `position: absolute`, e absoluto se mede pelo ancestral
// posicionado mais próximo. Só o `.perfil-avatar` tinha `position:
// relative`, e no avatar redondo das Configurações o desenho escapava e
// era medido contra o PAINEL — uma moldura do tamanho da tela
// atravessando o formulário. Fotografado pelo dono, em produção.
//
// A outra metade é o recorte: `overflow: hidden` existe para a foto
// respeitar os cantos, e corta TUDO que passa da caixa.
//
// As duas moram numa regra só, na folha BASE, porque a classe vem do
// componente e não de cada folha — foi ter uma regra por superfície que
// deixou três delas de fora.
describe("a caixa da arte posiciona e não recorta", () => {
  const global = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
  const regra = analisarCss(global).find((r) => r.sel === '[class*="moldura-"].com-moldura');

  it("a regra existe na folha base", () => {
    expect(regra, "sem ela a moldura escapa do avatar").toBeTruthy();
  });

  it("ancora o desenho e solta o recorte", () => {
    expect(regra.corpo).toMatch(/position:\s*relative/);
    expect(regra.corpo).toMatch(/overflow:\s*visible/);
  });

  // Sem a classe no elemento, a regra acima não alcança nada — e é o
  // componente quem sabe que há moldura.
  it("o Avatar põe a classe quando há moldura, e só então", () => {
    const { container } = render(<Avatar nome="Ana" moldura="anel" />);
    expect(container.firstChild.className).toContain("com-moldura");
    cleanup();
    const sem = render(<Avatar nome="Ana" />);
    expect(sem.container.firstChild.className).not.toContain("com-moldura");
    cleanup();
  });
});

// ---------- 320px é a tela mais estreita que o app promete ----------
describe("a grade de escolha cabe em 320px", () => {
  it("as colunas não podem crescer além da caixa", () => {
    const regra = REGRAS.find((r) => r.sel === ".molduras-grade");
    expect(regra, "sumiu a grade").toBeTruthy();
    expect(regra.corpo).toMatch(/grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  });
});

// ---------- a Soneca: quem dorme nela depende de quem olha ----------
// A Kuromi é personagem registrada da Sanrio, e o dono a quer só para
// si (ver "o quarto" em MolduraArte.jsx). Quem tem a cortesia `soneca`
// vê a Kuromi no travesseiro; todo o resto — amigos, feed, link público
// — vê o diabrete. Estes testes guardam as duas metades, e que o desenho
// dela nem chega ao navegador de quem não tem a cortesia.
describe("a Soneca mostra a Kuromi só a quem tem a cortesia", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useStore.setState({ moldurasCedidas: [] });
  });

  it("sem a cortesia, quem dorme é o diabrete", () => {
    useStore.setState({ moldurasCedidas: [] });
    const { container } = render(<MolduraArte id="soneca" />);
    expect(container.querySelector("[data-quem='diabrete']")).toBeTruthy();
    expect(container.querySelector("[data-quem='kuromi']")).toBeNull();
  });

  it("com a cortesia, é a Kuromi — e o diabrete não aparece nem antes", async () => {
    useStore.setState({ moldurasCedidas: ["soneca"] });
    const { container } = render(<MolduraArte id="soneca" />);
    expect(container.querySelector("[data-quem='diabrete']")).toBeNull();
    await waitFor(() => expect(container.querySelector("[data-quem='kuromi']")).toBeTruthy());
  });

  // ---------- o céu troca junto ----------
  // Na gravação da original, a troca de 1,2 s muda o desenho INTEIRO — o
  // céu também (ver "e o céu SE MEXE" em MolduraArte.jsx). Uma passada
  // anterior deu o céu como parado; este teste guarda que a segunda pose
  // dele existe, e só viva.
  it("viva, o céu tem a segunda pose, que entra na metade do ciclo", () => {
    vi.stubGlobal("matchMedia", (q) => ({ matches: false, media: q }));
    const { container } = render(<MolduraArte id="soneca" animar />);
    const [a, b] = ["A", "B"].map((q) => container.querySelector(`[data-ceu='${q}']`));
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    // as mesmas peças nos dois, cada uma na sua pose
    expect(b.children).toHaveLength(a.children.length);
    expect(b.firstElementChild.getAttribute("transform")).not.toBe(
      a.firstElementChild.getAttribute("transform")
    );
    const troca = b.parentElement.querySelector(":scope > animate");
    expect(troca.getAttribute("values")).toBe("hidden;visible");
  });

  it("parada, só o céu do quadro A", () => {
    const { container } = render(<MolduraArte id="soneca" />);
    expect(container.querySelector("[data-ceu='A']")).toBeTruthy();
    expect(container.querySelector("[data-ceu='B']")).toBeNull();
  });

  // O volume (a sombra e o luar de quem dorme e do travesseiro) é recortado
  // pela própria forma. Com um id de recorte fixo, o segundo avatar com a
  // Soneca na tela usaria a cabeça do primeiro como recorte.
  it.each([
    ["o diabrete", []],
    ["a Kuromi", ["soneca"]],
  ])("com %s, dois avatares não dividem recorte", async (_, cedidas) => {
    useStore.setState({ moldurasCedidas: cedidas });
    const { container } = render(
      <>
        <MolduraArte id="soneca" />
        <MolduraArte id="soneca" />
      </>
    );
    if (cedidas.length) {
      await waitFor(() =>
        expect(container.querySelectorAll("[data-quem='kuromi']")).toHaveLength(2)
      );
    }
    const ids = [...container.querySelectorAll("clipPath")].map((c) => c.id);
    expect(ids.length).toBeGreaterThan(2);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // Uma cortesia de OUTRA moldura não abre a Kuromi.
  it("a cortesia de outra moldura não conta", () => {
    useStore.setState({ moldurasCedidas: ["chama", "sombra"] });
    const { container } = render(<MolduraArte id="soneca" />);
    expect(container.querySelector("[data-quem='diabrete']")).toBeTruthy();
  });

  // Importada direto, ela entraria no pedaço das molduras que todo mundo
  // baixa. Só o `lazy()` a deixa num pedaço próprio.
  it("o desenho dela mora num pedaço à parte", () => {
    const fonte = readFileSync(resolve(process.cwd(), "src/components/MolduraArte.jsx"), "utf8");
    expect(fonte).toMatch(/lazy\(\(\) => import\("\.\/CabecaDePresente"\)\)/);
    expect(fonte).not.toMatch(/^import .*CabecaDePresente/m);
    expect(fonte, "a Kuromi voltou para o arquivo que todo mundo baixa").not.toMatch(
      /Q -10 -17\.5 -5 -13\.5/
    );
  });
});

// ---------- o Inverno: quem se enrola nele depende de quem olha ----------
// A Beatrice (Re:Zero) é personagem registrada, e o Inverno segue o
// caminho da Soneca (ver "o inverno" em MolduraArte.jsx): quem tem a
// cortesia `inverno` vê a Beatrice no cobertor; todo o resto vê o
// ursinho. E o desenho dela também mora num pedaço à parte.
describe("o Inverno mostra a Beatrice só a quem tem a cortesia", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useStore.setState({ moldurasCedidas: [] });
  });

  it("sem a cortesia, quem se enrola é o ursinho", () => {
    useStore.setState({ moldurasCedidas: [] });
    const { container } = render(<MolduraArte id="inverno" />);
    expect(container.querySelector("[data-quem='ursinho']")).toBeTruthy();
    expect(container.querySelector("[data-quem='beatrice']")).toBeNull();
  });

  it("com a cortesia, é a Beatrice — e o ursinho não aparece nem antes", async () => {
    useStore.setState({ moldurasCedidas: ["inverno"] });
    const { container } = render(<MolduraArte id="inverno" />);
    expect(container.querySelector("[data-quem='ursinho']")).toBeNull();
    await waitFor(() => expect(container.querySelector("[data-quem='beatrice']")).toBeTruthy());
  });

  // As duas de presente são cortesias separadas: quem ganhou uma não vê o
  // personagem da outra.
  it("a cortesia da Soneca não abre a Beatrice, nem a do Inverno a Kuromi", () => {
    useStore.setState({ moldurasCedidas: ["soneca"] });
    const inverno = render(<MolduraArte id="inverno" />);
    expect(inverno.container.querySelector("[data-quem='ursinho']")).toBeTruthy();
    cleanup();
    useStore.setState({ moldurasCedidas: ["inverno"] });
    const soneca = render(<MolduraArte id="soneca" />);
    expect(soneca.container.querySelector("[data-quem='diabrete']")).toBeTruthy();
  });

  it.each([
    ["o ursinho", []],
    ["a Beatrice", ["inverno"]],
  ])("com %s, dois avatares não dividem recorte", async (_, cedidas) => {
    useStore.setState({ moldurasCedidas: cedidas });
    const { container } = render(
      <>
        <MolduraArte id="inverno" />
        <MolduraArte id="inverno" />
      </>
    );
    if (cedidas.length) {
      await waitFor(() =>
        expect(container.querySelectorAll("[data-quem='beatrice']")).toHaveLength(2)
      );
    }
    const ids = [...container.querySelectorAll("clipPath, filter")].map((c) => c.id);
    // no mínimo o filtro de adesivo de cada avatar (a Beatrice de moletom
    // não usa o recorte do cobertor, que é do ursinho)
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("o desenho dela mora num pedaço à parte", () => {
    const fonte = readFileSync(resolve(process.cwd(), "src/components/MolduraArte.jsx"), "utf8");
    expect(fonte).toMatch(/lazy\(\(\) => import\("\.\/PresenteDoInverno"\)\)/);
    expect(fonte).not.toMatch(/^import .*PresenteDoInverno/m);
    expect(fonte, "a Beatrice voltou para o arquivo que todo mundo baixa").not.toMatch(
      /noEixo|fundoDaIris/
    );
  });
});

describe("o catálogo e a arte não divergem em número", () => {
  it("são catorze", () => {
    expect(MOLDURAS).toHaveLength(14);
  });
});

// ============================================================
//  As insígnias — Etapa 3
// ============================================================
// ---------- por que ficha, e não emoji solto ----------
// A primeira versão era o emoji cru a 13px. Na foto do perfil ele virou
// um ponto colorido ao lado de um selo com contorno de tinta e sombra
// dura, e o dono disse o que a foto mostrava: "parecem pequenas e sem
// graça". O problema não era o tamanho — era não pertencer.
//
// Neste app tudo que é conquista tem moldura. Este teste guarda que a
// insígnia continua tendo a dela.
describe("a insígnia tem a moldura da casa", () => {
  const global = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
  const regras = analisarCss(global);
  const ficha = regras
    .filter((r) => r.sel === ".selo-insignia")
    .map((r) => r.corpo.replace(/\/\*[\s\S]*?\*\//g, " "))
    .join("\n");

  it("tem contorno de tinta", () => {
    expect(ficha, "sem contorno ela vira sujeira na tela").toMatch(/border:[^;]*var\(--ink\)/);
  });

  // ---------- a sombra é do ACENTO, e essa é a regra ----------
  // Esta base tem duas convenções, e não uma:
  //
  //   preenchido de acento  ->  sombra de tinta   (.selo-titulo)
  //   preenchido de fundo   ->  sombra de ACENTO  (.perfil-badge-membro)
  //
  // A segunda versão da ficha era fundo de superfície com sombra de
  // tinta — uma terceira espécie, que não existe em lugar nenhum desta
  // base, e que na foto lia como peça de outro app.
  it("a sombra é do acento, porque o fundo é de superfície", () => {
    expect(ficha).toMatch(/background:\s*var\(--surface\)/);
    expect(ficha, "fundo de superfície pede sombra de acento").toMatch(
      /box-shadow:[^;]*var\(--acento\)/
    );
    expect(ficha, "sombra de tinta é para quem é preenchido de acento").not.toMatch(
      /box-shadow:[^;]*var\(--ink\)/
    );
  });

  it("e é grande o bastante para se ver", () => {
    const m = ficha.match(/width:\s*(\d+(?:\.\d+)?)px/);
    expect(m, "a ficha perdeu a largura").toBeTruthy();
    expect(Number(m[1])).toBeGreaterThanOrEqual(22);
  });

  // O raio e a inclinação saem do `.perfil-badge-membro`, que é a
  // caixinha "LEITOR desde" logo abaixo dela no mesmo cartão. Duas peças
  // vizinhas com geometria diferente leem como duas decisões.
  it("a geometria é a do badge vizinho", () => {
    const vizinho = analisarCss(
      readFileSync(resolve(process.cwd(), "src/features/perfil/perfil.css"), "utf8")
    )
      .filter((r) => r.sel === ".perfil-badge-membro")
      .map((r) => r.corpo)
      .join("");
    const raio = (css) => (css.match(/border-radius:\s*(\d+)px/) || [])[1];
    const grau = (css) => (css.match(/rotate\((-?\d+(?:\.\d+)?)deg\)/) || [])[1];
    expect(raio(ficha), "raio diferente do badge vizinho").toBe(raio(vizinho));
    expect(Math.abs(Number(grau(ficha))), "inclinação diferente do badge vizinho").toBe(
      Math.abs(Number(grau(vizinho)))
    );
  });

  // Três fichas na mesma inclinação viram um bloco; alternadas, leem como
  // três coisas. É o mesmo recurso das alças dos módulos.
  it("a fileira alterna a inclinação", () => {
    expect(ficha).toMatch(/transform:\s*rotate\(-?\d/);
    const par = regras.find((r) => r.sel === ".selo-insignia:nth-child(2n)");
    expect(par, "sem a alternância a fileira vira um bloco só").toBeTruthy();
  });
});

// ---------- o avatar e a moldura têm de ter a MESMA forma ----------
// O dono mandou a foto do mini-perfil e apontou o defeito numa frase:
// "os ícones são redondos porém não foram adequados às molduras". Era
// isso — quatro superfícies tinham `border-radius: 50%` e o SVG da
// moldura desenha um quadrado de canto 12 sobre 100. Círculo por dentro,
// quadrado por fora, em todo lugar onde alguém tivesse escolhido uma.
//
// Nenhum teste reparava, e nenhum repararia: os dois lados estavam
// certos sozinhos. O que faltava era alguém comparar os dois.
describe("avatar redondo com moldura quadrada", () => {
  const folhas = {
    "styles/index.css": readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8"),
    "features/social/social.css": readFileSync(
      resolve(process.cwd(), "src/features/social/social.css"),
      "utf8"
    ),
    "features/perfil/perfil.css": readFileSync(
      resolve(process.cwd(), "src/features/perfil/perfil.css"),
      "utf8"
    ),
  };

  // As superfícies que o `Avatar.jsx` aceita em `classe` — ou seja, todo
  // lugar onde uma moldura pode ser desenhada.
  const SUPERFICIES = [
    "feed-avatar",
    "feed-avatar-sm",
    "perfil-avatar",
    "perfil-avatar-circle",
    "perfil-avatar-sm",
    "rail-avatar",
    "sugestao-avatar",
    "mini-avatar",
  ];

  it("nenhuma superfície de avatar é redonda", () => {
    const redondas = [];
    for (const [onde, css] of Object.entries(folhas)) {
      for (const sel of SUPERFICIES) {
        // O bloco de cada seletor, até a primeira `}`.
        const re = new RegExp(`\\.${sel}\\s*\\{([^}]*)\\}`, "g");
        for (const m of css.matchAll(re)) {
          if (/border-radius:\s*50%/.test(m[1])) redondas.push(`${onde}: .${sel}`);
        }
      }
    }
    expect(redondas).toEqual([]);
  });

  // E o desenho continua sendo o do quadrado: se alguém arredondar o
  // SVG sem arredondar o CSS, o defeito volta pelo outro lado.
  it("e o SVG continua desenhando o quadrado que elas esperam", () => {
    const arte = readFileSync(resolve(process.cwd(), "src/components/MolduraArte.jsx"), "utf8");
    expect(arte).toMatch(/const RAIO = 12;/);
  });
});
