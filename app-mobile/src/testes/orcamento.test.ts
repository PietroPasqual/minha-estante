import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { conferir, lerTetos, medirExport } from "../../scripts/orcamento";

// ---------- a trava de tamanho do export (ADR 0026) ----------
// O CI lê duas coisas do script: o relatório e o código de saída. Os
// testes de baixo exercitam as peças; o último roda o script inteiro, como
// o CI roda, contra um export de mentira.
const RAIZ = join(__dirname, "..", "..");
const SCRIPT = join(RAIZ, "scripts", "orcamento.js");

let pasta: string;

beforeEach(() => {
  pasta = mkdtempSync(join(tmpdir(), "orcamento-"));
});
afterEach(() => rmSync(pasta, { recursive: true, force: true }));

// Um export com o formato do que o `expo export` grava: o metadata.json
// aponta o bundle e os assets de cada plataforma.
function exportDeMentira(tamanhos: Record<string, { bundle: number; assets: number[] }>) {
  const fileMetadata: Record<string, unknown> = {};
  mkdirSync(join(pasta, "assets"));
  for (const [plataforma, { bundle, assets }] of Object.entries(tamanhos)) {
    mkdirSync(join(pasta, plataforma));
    writeFileSync(join(pasta, plataforma, "entry.hbc"), Buffer.alloc(bundle));
    const lista = assets.map((tamanho, i) => {
      const caminho = `assets/${plataforma}-${i}`;
      writeFileSync(join(pasta, caminho), Buffer.alloc(tamanho));
      return { path: caminho, ext: "ttf" };
    });
    fileMetadata[plataforma] = { bundle: `${plataforma}/entry.hbc`, assets: lista };
  }
  writeFileSync(join(pasta, "metadata.json"), JSON.stringify({ version: 0, fileMetadata }));
  return pasta;
}

describe("a medida", () => {
  it("soma o bundle e os assets de cada plataforma, à parte", () => {
    const dist = exportDeMentira({
      ios: { bundle: 1000, assets: [10, 20] },
      android: { bundle: 2000, assets: [30] },
    });
    expect(medirExport(dist)).toEqual({
      ios: { bundle: 1000, assets: 30 },
      android: { bundle: 2000, assets: 30 },
    });
  });
});

describe("o veredito", () => {
  const tetos = { ios: 100, android: 200 };

  it("bater o teto exato passa; um byte acima reprova", () => {
    const [ios, android] = conferir(
      { ios: { bundle: 90, assets: 10 }, android: { bundle: 190, assets: 11 } },
      tetos
    );
    expect(ios).toMatchObject({ plataforma: "ios", ok: true, folga: 0 });
    expect(android).toMatchObject({ plataforma: "android", ok: false, folga: -1 });
  });

  // Um export que deixou o Android de fora não pode passar verde por
  // "não ter o que medir".
  it("plataforma sem bundle no export reprova", () => {
    const [, android] = conferir({ ios: { bundle: 1, assets: 0 } }, tetos);
    expect(android).toMatchObject({ plataforma: "android", ok: false });
  });

  // Os assets entram no teto: o defeito das fontes (19 .ttf para 5
  // desenhadas) só mexia neles.
  it("assets crescendo sozinhos também estouram", () => {
    const [ios] = conferir(
      { ios: { bundle: 50, assets: 51 }, android: { bundle: 1, assets: 0 } },
      tetos
    );
    expect(ios).toMatchObject({ ok: false, folga: -1 });
  });
});

describe("o orcamento.json", () => {
  it("um arquivo com a régua antiga (ou nenhuma) estoura em vez de ser lido", () => {
    expect(() => lerTetos({ teto_hbc_bytes: { ios: 1, android: 1 } })).toThrow(/teto_export_bytes/);
    expect(() => lerTetos({ teto_export_bytes: { ios: 1 } })).toThrow(/android/);
    expect(() => lerTetos({ teto_export_bytes: { ios: 1.5, android: 1 } })).toThrow(/ios/);
  });

  // O arquivo do repositório tem de ser legível pelo script, e o que ele
  // diz ter medido tem de caber no teto que ele mesmo declara.
  it("o do repositório é válido, e a medida que ele registra cabe no teto", () => {
    const orcamento = JSON.parse(readFileSync(join(RAIZ, "orcamento.json"), "utf8")) as {
      teto_export_bytes: Record<string, number>;
      medido_export_bytes: Record<string, { bundle: number; assets: number }>;
    };
    const tetos = lerTetos(orcamento);
    for (const r of conferir(orcamento.medido_export_bytes, tetos)) {
      expect(r).toMatchObject({ ok: true });
    }
  });
});

describe("o script inteiro, como o CI o roda", () => {
  function rodar(tamanhos: Parameters<typeof exportDeMentira>[0], tetos: object) {
    const dist = exportDeMentira(tamanhos);
    const arquivo = join(pasta, "orcamento.json");
    writeFileSync(arquivo, JSON.stringify({ teto_export_bytes: tetos }));
    return spawnSync(process.execPath, [SCRIPT, dist, arquivo], { encoding: "utf8" });
  }

  it("dentro do teto: sai com 0 e imprime as duas plataformas", () => {
    const r = rodar(
      { ios: { bundle: 2048, assets: [1024] }, android: { bundle: 4096, assets: [] } },
      { ios: 4096, android: 4096 }
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("ios: 3 KiB (3072 bytes; bundle 2 KiB + assets 1 KiB)");
    expect(r.stdout).toContain("android: 4 KiB (4096 bytes; bundle 4 KiB + assets 0 KiB)");
    expect(r.stdout).toContain("folga 0 KiB");
  });

  it("acima do teto: sai com 1 e diz em quantos bytes estourou", () => {
    const r = rodar(
      { ios: { bundle: 10, assets: [] }, android: { bundle: 100, assets: [1] } },
      { ios: 100, android: 100 }
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("android: 0 KiB (101 bytes");
    expect(r.stdout).toContain("ESTOUROU em 1 bytes");
    expect(r.stderr).toContain("ADR 0026");
  });
});
