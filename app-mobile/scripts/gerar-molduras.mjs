// ---------- as molduras do site, empacotadas para o app (Passo 16m, ADR 0067) ----------
// O app NÃO redesenha as molduras: ele usa a arte do site, gerada daqui a
// partir dos fontes de `app-react`. Uma cópia escrita à mão em
// react-native-svg ficaria para trás na primeira moldura nova, e o
// react-native-svg não desenha os filtros (turbulência, deslocamento,
// desfoque) nem a animação SMIL que elas usam.
//
// O que sai:
//   assets/molduras/<id>.svg.lzma    o <svg> de cada moldura, em LZMA
//   assets/molduras/viva.js.lzma     o fogo da Chama e da Sombra em canvas
//   src/recursos/molduras/pacote.ts  os `require` dos arquivos e a
//                                    impressão digital dos fontes
//
// Rodar de `app-mobile`, com as dependências do `app-react` instaladas
// (`npm ci` lá) e o `xz` no sistema: `node scripts/gerar-molduras.mjs`.
// O LZMA, e não o gzip, porque ocupa uns 20% menos e o orçamento do app
// cobra cada byte (ver src/recursos/molduras/lzma.ts). O teste
// `molduras-pacote.test.ts` recalcula a impressão digital e reprova
// quando um fonte do site mudou e o pacote não foi gerado de novo.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = resolve(APP, "../app-react");
const SAIDA = join(APP, "assets/molduras");
const PACOTE = join(APP, "src/recursos/molduras/pacote.ts");

// Os fontes que decidem o desenho. A lista é a mesma do teste.
export const FONTES = [
  "src/components/MolduraArte.jsx",
  "src/components/CabecaDePresente.jsx",
  "src/components/PresenteDoInverno.jsx",
  "src/lib/molduras.js",
  "src/lib/molduraViva.js",
  "src/lib/paletaPerfil.js",
];

export function impressaoDigital(site = SITE) {
  const h = createHash("sha256");
  for (const f of FONTES) h.update(f + "\0" + readFileSync(join(site, f)));
  return h.digest("hex");
}

// Só a Chama e a Sombra se mexem em canvas; paradas, são o SVG.
const EM_CANVAS = new Set(["chama", "sombra"]);
// Quem dorme na Soneca e quem se enrola no Inverno depende de quem OLHA
// ter a cortesia (ver MolduraArte.jsx). No app, o único avatar com moldura
// é o do dono da conta, e essas duas só são escolhidas por quem recebeu a
// cortesia: o app leva só o desenho COM o presente.
const COM_PRESENTE = new Set(["soneca", "inverno"]);

async function gerar() {
  const reqSite = createRequire(join(SITE, "package.json"));
  const { createServer } = await import(reqSite.resolve("vite"));
  const vite = await createServer({
    root: SITE,
    logLevel: "error",
    server: { middlewareMode: true },
    appType: "custom",
  });
  const React = reqSite("react");
  const { renderToPipeableStream } = reqSite("react-dom/server");
  const { default: MolduraArte } = await vite.ssrLoadModule("/src/components/MolduraArte.jsx");
  const { useStore } = await vite.ssrLoadModule("/src/store/useStore.js");
  const { IDS_DAS_MOLDURAS, MOLDURAS } = await vite.ssrLoadModule("/src/lib/molduras.js");
  const { PALETA_PERFIL } = await vite.ssrLoadModule("/src/lib/paletaPerfil.js");

  // No servidor, o zustand lê o estado INICIAL da loja (getInitialState),
  // e não o atual: a cortesia muda nele, senão nunca aparece no desenho.
  const cedidas = (ids) => {
    useStore.getInitialState().moldurasCedidas = ids;
    useStore.setState({ moldurasCedidas: ids });
  };

  const render = (el) =>
    new Promise((ok, falha) => {
      let html = "";
      const s = renderToPipeableStream(el, {
        onAllReady() {
          s.pipe(
            new Writable({
              write(c, _e, cb) {
                html += c;
                cb();
              },
              final(cb) {
                ok(html);
                cb();
              },
            })
          );
        },
        onError: falha,
      });
    });

  const artes = {};
  const paradas = {};
  for (const id of IDS_DAS_MOLDURAS) {
    cedidas(COM_PRESENTE.has(id) ? [id] : []);
    // `animar` liga o SMIL. A Chama e a Sombra vivas são canvas, então o
    // SVG delas é o parado.
    artes[id] = await render(React.createElement(MolduraArte, { id, animar: !EM_CANVAS.has(id) }));
    // ---------- a parada é a do site (Passo 16p) ----------
    // O site desenha os avatares parados com um SVG PRÓPRIO, e não com o
    // primeiro quadro da animação: na Grade, o quadro zero tem 2 dos 4
    // ladrilhos; no Vampiro, o morcego de baixo está em outra pose. Só vai
    // quando difere da viva (custa ~36 KB; com a folga de 3 KiB do 16m,
    // não cabia — ADR 0067, item 4).
    if (!EM_CANVAS.has(id)) {
      const parada = await render(React.createElement(MolduraArte, { id, animar: false }));
      if (parada !== artes[id]) paradas[id] = parada;
    }
  }
  await vite.close();

  // O fogo vivo: o mesmo `molduraViva.js` do site, com o laço do
  // `useLacoDeMoldura` sem o React em volta.
  const esbuild = await import(reqSite.resolve("esbuild"));
  const viva = await esbuild.build({
    stdin: {
      contents: `
        import { CHAMA, SOMBRA, QUADRO_MS, desenharFogo } from "./src/lib/molduraViva.js";
        window.molduraViva = (canvas, id) => {
          const quadro = desenharFogo(canvas, id === "sombra" ? SOMBRA : CHAMA);
          if (!quadro) return;
          let ultimo = 0;
          const passo = (ms) => {
            requestAnimationFrame(passo);
            if (ms - ultimo < QUADRO_MS) return;
            ultimo = ms;
            const caixa = canvas.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            const W = Math.max(1, Math.round(caixa.width * dpr));
            const H = Math.max(1, Math.round(caixa.height * dpr));
            if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
            quadro({ t: ms / 1000, ms, W, H, k: W / 150 });
          };
          requestAnimationFrame(passo);
        };`,
      resolveDir: SITE,
      loader: "js",
    },
    bundle: true,
    minify: true,
    format: "iife",
    target: "es2020",
    write: false,
  });

  rmSync(SAIDA, { recursive: true, force: true });
  mkdirSync(SAIDA, { recursive: true });
  // O `.lzma` não tem data nem nome no cabeçalho: o mesmo fonte dá sempre
  // os mesmos bytes, e o diff só mostra o que mudou de verdade. `pb=0`
  // porque é texto (medido: 1,4% menor que o padrão).
  const gravar = (nome, texto) => {
    const lzma = execFileSync("xz", ["--format=lzma", "--lzma1=preset=9e,pb=0", "--stdout"], {
      input: texto,
    });
    writeFileSync(join(SAIDA, nome), lzma);
    return lzma.length;
  };
  let total = 0;
  const linhas = [];
  for (const [chave, svg] of Object.entries(artes)) {
    total += gravar(`${chave}.svg.lzma`, svg);
    linhas.push(
      `  ${JSON.stringify(chave)}: require("../../../assets/molduras/${chave}.svg.lzma"),`
    );
  }
  const linhasParadas = [];
  for (const [chave, svg] of Object.entries(paradas)) {
    total += gravar(`${chave}.parada.svg.lzma`, svg);
    linhasParadas.push(
      `  ${JSON.stringify(chave)}: require("../../../assets/molduras/${chave}.parada.svg.lzma"),`
    );
  }
  total += gravar("viva.js.lzma", viva.outputFiles[0].text);

  writeFileSync(
    PACOTE,
    `// Gerado por scripts/gerar-molduras.mjs a partir dos fontes do site. Não editar à mão.
/* eslint-disable @typescript-eslint/no-require-imports */
export const IMPRESSAO_DIGITAL = ${JSON.stringify(impressaoDigital())};

export const ARTES = {
${linhas.join("\n")}
} as const satisfies Record<string, number>;

// A versão parada do site, quando ela não é a viva com o relógio no zero.
export const PARADAS: Partial<Record<keyof typeof ARTES, number>> = {
${linhasParadas.join("\n")}
};

// A cor de cada id da paleta do site (\`lib/paletaPerfil.js\`): a variação
// de cada tema e, no Preto e no Branco, a cor pura da moldura e o fio.
export const PALETA: Record<
  string,
  { nome: string; claro: string; escuro: string; moldura?: { cor: string; contorno: string } }
> = ${JSON.stringify(
      Object.fromEntries(
        PALETA_PERFIL.map((c) => [
          c.id,
          {
            nome: c.nome,
            claro: c.claro,
            escuro: c.escuro,
            ...(c.moldura ? { moldura: c.moldura } : {}),
          },
        ])
      ),
      null,
      2
    )};

// O catálogo do site (\`lib/molduras.js\`), na ordem da grade: o nome e
// como se ganha — uma conquista, uma sequência de dias ou só de presente.
export const MOLDURAS: readonly {
  id: string;
  nome: string;
  requisito: { conquista?: string; streak?: number; cortesia?: boolean };
}[] = ${JSON.stringify(MOLDURAS, null, 2)};

export const FOGO_VIVO: number = require("../../../assets/molduras/viva.js.lzma");
`
  );
  // No formato do resto do código, para o `format:check` do portão.
  execFileSync("npx", ["prettier", "--write", PACOTE], { cwd: APP, stdio: "ignore" });
  console.log(`${Object.keys(artes).length} molduras + o fogo vivo: ${total} bytes em LZMA`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await gerar();
