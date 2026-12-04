import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { FONTE_DO_LZMA } from "@/recursos/molduras/lzma";
import {
  ARTES,
  FOGO_VIVO,
  IMPRESSAO_DIGITAL,
  MOLDURAS,
  PALETA,
  PARADAS,
} from "@/recursos/molduras/pacote";

// ---------- o pacote das molduras é o do site de agora (Passo 16m, ADR 0067) ----------
// A arte é gerada dos fontes de `app-react` (scripts/gerar-molduras.mjs).
// Quem mexer numa moldura do site e esquecer de gerar de novo vê este
// teste reprovar, com o comando no nome.
const APP = join(__dirname, "../..");
const SITE = join(APP, "../app-react");
const FONTES = [
  "src/components/MolduraArte.jsx",
  "src/components/CabecaDePresente.jsx",
  "src/components/PresenteDoInverno.jsx",
  "src/lib/molduras.js",
  "src/lib/molduraViva.js",
  "src/lib/paletaPerfil.js",
];

const abrirLzma = new Function(`${FONTE_DO_LZMA}; return abrirLzma;`)() as (
  e: Uint8Array
) => Uint8Array;
const abrir = (asset: unknown) =>
  new TextDecoder().decode(abrirLzma(new Uint8Array(readFileSync(join(APP, String(asset))))));

describe("o pacote das molduras", () => {
  it("foi gerado dos fontes do site como estão (senão: node scripts/gerar-molduras.mjs)", () => {
    const h = createHash("sha256");
    for (const f of FONTES) h.update(f + "\0" + readFileSync(join(SITE, f)));
    expect(h.digest("hex")).toBe(IMPRESSAO_DIGITAL);
  });

  it("tem toda moldura do site, e cada arquivo abre no <svg> dela", () => {
    const molduras = readFileSync(join(SITE, "src/lib/molduras.js"), "utf8");
    for (const [id, asset] of Object.entries(ARTES)) {
      expect(molduras).toContain(`"${id}"`);
      expect(existsSync(join(APP, String(asset)))).toBe(true);
      const svg = abrir(asset);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain(`data-moldura="${id}"`);
      expect(svg).toContain('viewBox="-25 -25 150 150"');
      expect(svg.endsWith("</svg>")).toBe(true);
      // nada que a página fosse buscar fora
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
      expect(svg).not.toMatch(/<script/i);
    }
    expect(Object.keys(ARTES).length).toBeGreaterThanOrEqual(14);
  });

  it("a Soneca e o Inverno vêm com o presente da cortesia", () => {
    // o desenho de quem recebeu a cortesia (CabecaDePresente.jsx e
    // PresenteDoInverno.jsx), e não o de quem não recebeu
    expect(abrir(ARTES.soneca)).toContain('data-quem="kuromi"');
    expect(abrir(ARTES.inverno)).toContain('data-quem="beatrice"');
  });

  // ---------- a parada do site (Passo 16p) ----------
  it("as paradas são o desenho parado do site, sem SMIL, só onde ele difere", () => {
    expect(Object.keys(PARADAS).sort()).toEqual([
      "arvore",
      "cantos",
      "inverno",
      "orelhas",
      "pontilhada",
      "serrilha",
      "soneca",
      "tracejada",
      "vampiro",
    ]);
    for (const [id, asset] of Object.entries(PARADAS)) {
      const svg = abrir(asset);
      expect(svg).toContain(`data-moldura="${id}"`);
      expect(svg).not.toBe(abrir(ARTES[id as keyof typeof ARTES]));
      expect(svg).not.toMatch(/<animate/);
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    }
    expect(abrir(PARADAS.soneca)).toContain('data-quem="kuromi"');
    expect(abrir(PARADAS.inverno)).toContain('data-quem="beatrice"');
  });

  it("o catálogo é o do site: os mesmos ids, nomes e requisitos, na mesma ordem", () => {
    const fonte = readFileSync(join(SITE, "src/lib/molduras.js"), "utf8");
    const doSite = [
      ...fonte.matchAll(/\{ id: "([^"]+)", nome: "([^"]+)", requisito: (\{[^}]*\}) \}/g),
    ].map(([, id, nome, req]) => ({
      id,
      nome,
      requisito: new Function(`return ${req}`)() as unknown,
    }));
    expect(doSite).toHaveLength(14);
    expect(MOLDURAS).toEqual(doSite);
    expect(Object.keys(ARTES)).toEqual(doSite.map((m) => m.id));
  });

  it("o fogo vivo abre num script que instala a molduraViva", () => {
    const js = abrir(FOGO_VIVO);
    expect(js).toContain("molduraViva");
    expect(js).not.toMatch(/fetch\(|XMLHttpRequest|import\(/);
  });

  it("a paleta é a do site, com a cor pura só no Preto e no Branco", () => {
    expect(Object.keys(PALETA)).toHaveLength(14);
    const puras = Object.entries(PALETA).filter(([, c]) => c.moldura);
    expect(puras.map(([id]) => id)).toEqual(["preto", "branco"]);
    for (const c of Object.values(PALETA)) {
      expect(c.claro).toMatch(/^#[0-9A-F]{6}$/i);
      expect(c.escuro).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });
});

describe("o decodificador de LZMA", () => {
  it("abre o tamanho conhecido no cabeçalho, e para nele", () => {
    // "abcabcabcabc" do `xz`, com o tamanho (12) escrito no cabeçalho: o
    // decodificador para nele, antes do marcador de fim
    const bytes = Uint8Array.from(
      Buffer.from("XQAAgAAMAAAAAAAAAAAwmIin62KBo///YWQAAA==", "base64")
    );
    expect(new TextDecoder().decode(abrirLzma(bytes))).toBe("abcabcabcabc");
  });

  it("recusa o fluxo que aponta para antes do começo", () => {
    const ruim = Uint8Array.from([
      0x5d, 0, 0, 1, 0, 255, 255, 255, 255, 255, 255, 255, 255, 0, 255, 255, 255, 255, 255, 255,
      255, 255,
    ]);
    expect(() => abrirLzma(ruim)).toThrow(/lzma/);
  });
});
