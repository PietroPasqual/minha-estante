import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { render, screen } from "@testing-library/react-native";
import { Circle, Line, Path, Rect } from "react-native-svg";

import * as Icones from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";

// ---------- os ícones do app são os do site (Passo 16d, ADR 0059) ----------
// O dono pediu os "ícones criados para o site" no lugar dos padrão. Este
// arquivo prende os dois lados: o desenho de cada ícone é o do
// `Icons.jsx` da web, traço por traço (se o site redesenhar um, o teste
// avisa), e nenhuma tela volta a usar emoji do sistema como ícone.
const RAIZ = join(__dirname, "..", "..");
const SITE = readFileSync(join(RAIZ, "..", "app-react", "src", "components", "Icons.jsx"), "utf8");

// As peças de cada `export const IconX = (p) => (…);` do site, como
// texto comparável ("path M4 19.5…", "circle 12 12 9"), em ordem.
const GEOMETRIA: Record<string, string[]> = {
  path: ["d"],
  circle: ["cx", "cy", "r"],
  line: ["x1", "y1", "x2", "y2"],
  rect: ["x", "y", "width", "height", "rx"],
};
function pecasDoSite(nome: string): string[] {
  const inicio = SITE.indexOf(`export const ${nome} = `);
  if (inicio < 0) throw new Error(`o site não tem ${nome}`);
  const bloco = SITE.slice(inicio, SITE.indexOf("\n);", inicio));
  return [...bloco.matchAll(/<(path|circle|line|rect)\b([^>]*?)\/>/g)]
    .map(([, tag, attrs]) => {
      const valores = Object.fromEntries(
        [...(attrs as string).matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]])
      );
      return [tag, ...(GEOMETRIA[tag as string] ?? []).map((a) => valores[a] ?? "0")].join(" ");
    })
    .sort();
}
const caminhosDoSite = (nome: string) =>
  [
    ...SITE.slice(SITE.indexOf(`export const ${nome} = `))
      .split("\n);")[0]!
      .matchAll(/\bd="([^"]+)"/g),
  ].map((m) => m[1] as string);

type Icone = (p: Icones.PropsDeIcone) => React.ReactElement;

function pecasDoApp(Componente: Icone): string[] {
  render(
    <ProvedorDeTema>
      <Componente />
    </ProvedorDeTema>
  );
  const pecas = [
    ...screen.UNSAFE_queryAllByType(Path).map((p) => `path ${p.props.d}`),
    ...screen
      .UNSAFE_queryAllByType(Circle)
      .map((c) => `circle ${c.props.cx} ${c.props.cy} ${c.props.r}`),
    ...screen
      .UNSAFE_queryAllByType(Line)
      .map((l) => `line ${l.props.x1} ${l.props.y1} ${l.props.x2} ${l.props.y2}`),
    ...screen
      .UNSAFE_queryAllByType(Rect)
      .map(
        (r) =>
          `rect ${r.props.x} ${r.props.y} ${r.props.width} ${r.props.height} ${r.props.rx ?? 0}`
      ),
  ].sort();
  screen.unmount();
  return pecas;
}

const PARES: [string, Icone][] = [
  ["IconLivroFechado", Icones.IconeLivroFechado],
  ["IconLivroAberto", Icones.IconeLivroAberto],
  ["IconTV", Icones.IconeTV],
  ["IconMascara", Icones.IconeMascara],
  ["IconFlor", Icones.IconeFlor],
  ["IconClaquete", Icones.IconeClaquete],
  ["IconLapis", Icones.IconeLapis],
  ["IconLixeira", Icones.IconeLixeira],
  ["IconPessoas", Icones.IconePessoas],
  ["IconPerfil", Icones.IconePessoa],
  ["IconOlho", Icones.IconeOlho],
  ["IconRelogio", Icones.IconeRelogio],
  ["IconCompartilhar", Icones.IconeCompartilhar],
  ["IconCaixa", Icones.IconeCaixa],
  ["IconGuia", Icones.IconeGuia],
  ["IconGlobo", Icones.IconeGlobo],
  ["IconEtiqueta", Icones.IconeEtiqueta],
  ["IconPasta", Icones.IconePasta],
  ["IconMarcar", Icones.IconeSelecionar],
  ["IconTrofeu", Icones.IconeTrofeu],
  ["IconSair", Icones.IconeSair],
  ["IconChevronEsq", Icones.IconeVoltar],
  ["IconChevronDir", Icones.IconeChevronDir],
  ["IconBaixar", Icones.IconeBaixar],
  ["IconCadeado", Icones.IconeCadeado],
  ["IconBrilho", Icones.IconeBrilho],
  ["IconBusca", Icones.IconeBusca],
  ["IconGrafico", Icones.IconeGrafico],
  ["IconAlvo", Icones.IconeAlvo],
  ["IconEngrenagem", Icones.IconeEngrenagem],
];

beforeAll(() => {
  // O primeiro render frio passa dos 5 s com a cobertura ligada.
  pecasDoApp(Icones.IconeLivroFechado);
}, 30_000);

describe("o desenho é o do site", () => {
  it.each(PARES)("%s", (nomeNoSite, Componente) => {
    const site = pecasDoSite(nomeNoSite);
    expect(site.length).toBeGreaterThan(0);
    expect(pecasDoApp(Componente)).toEqual(site);
  });

  it("a estrela do favorito tem o contorno da estrela do site", () => {
    render(
      <ProvedorDeTema>
        <Icones.IconeEstrela cheia />
      </ProvedorDeTema>
    );
    expect(screen.UNSAFE_getByType(Path).props.d).toBe(caminhosDoSite("IconEstrela")[0]);
  });

  it("a chama acesa tem o corpo, a labareda do meio e o núcleo do site", () => {
    render(
      <ProvedorDeTema>
        <Icones.IconeChama acesa />
      </ProvedorDeTema>
    );
    const ds = screen.UNSAFE_getAllByType(Path).map((p) => p.props.d as string);
    expect(ds).toEqual(caminhosDoSite("IconChama").slice(0, 3));
  });
});

describe("o tipo da obra", () => {
  it.each([
    ["manga", Icones.IconeLivroFechado],
    ["serie", Icones.IconeTV],
    ["dorama", Icones.IconeMascara],
    ["anime", Icones.IconeFlor],
    ["filme", Icones.IconeClaquete],
    ["livro", Icones.IconeLivroAberto],
    ["desconhecido", Icones.IconeLivroFechado],
    [null, Icones.IconeLivroFechado],
  ] as const)("%s", (tipo, Esperado) => {
    render(
      <ProvedorDeTema>
        <Icones.IconeTipo tipo={tipo} />
      </ProvedorDeTema>
    );
    expect(screen.UNSAFE_getAllByType(Esperado)).toHaveLength(1);
  });
});

describe("a chama da sequência", () => {
  // Os dois estados se distinguem pela forma, e não só pela cor.
  it("apagada: só o contorno, na cor apagada", () => {
    render(
      <ProvedorDeTema>
        <Icones.IconeChama acesa={false} />
      </ProvedorDeTema>
    );
    const pecas = screen.UNSAFE_getAllByType(Path);
    expect(pecas).toHaveLength(1);
    expect(pecas[0]?.props.fill).toBe("none");
  });

  it("acesa: o contorno vermelho, a labareda do meio e o núcleo dourado", () => {
    render(
      <ProvedorDeTema>
        <Icones.IconeChama acesa />
      </ProvedorDeTema>
    );
    const [corpo, meio, nucleo] = screen.UNSAFE_getAllByType(Path);
    expect(corpo?.props.fill).toBe(cores.claro.red);
    expect(meio?.props.fill).toBe(cores.claro.gold);
    expect(nucleo?.props.fill).toBe(cores.claro.gold);
  });
});

// ---------- e nenhuma tela volta ao emoji ----------
// Os que o site também troca por desenho. Os que o site mantém em texto
// (↻ Trocar, ★ da nota, ↺ Reler, 🏁 no aviso, ✓, ✕) continuam.
describe("nenhum emoji de sistema fazendo papel de ícone", () => {
  const PROIBIDOS = /[📚📺🎬🎭🌸📖🔥🔎✎›]/u;
  function arquivos(dir: string): string[] {
    return readdirSync(join(RAIZ, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? arquivos(join(dir, e.name))
        : e.name.endsWith(".tsx") && !e.name.includes(".test.")
          ? [join(dir, e.name)]
          : []
    );
  }
  it("nas telas e nos componentes, fora dos comentários", () => {
    const achados = [...arquivos("app"), ...arquivos("src/componentes")].flatMap((caminho) =>
      readFileSync(join(RAIZ, caminho), "utf8")
        .split("\n")
        .map((linha, i) => ({ linha: linha.trim(), onde: `${caminho}:${i + 1}` }))
        .filter(
          ({ linha }) =>
            !linha.startsWith("//") && !linha.startsWith("{/*") && PROIBIDOS.test(linha)
        )
        .map(({ onde }) => onde)
    );
    expect(achados).toEqual([]);
  });
});
