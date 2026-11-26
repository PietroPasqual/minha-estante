import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { avisosQueBarram, idDoAviso, julgar, vigentes } from "../../scripts/audit";

// ---------- o portão de vulnerabilidades com exceção nomeada (ADR 0037) ----------
const RAIZ = join(__dirname, "..", "..");
const SCRIPT = join(RAIZ, "scripts", "audit.js");

// O formato do `npm audit --json` (auditReportVersion 2), com o caso de
// 02/10: o aviso mora no `node-forge`, e quem depende dele aparece como
// `high` também, mas só com o NOME do pacote no `via`.
const FORGE = "https://github.com/advisories/GHSA-86w9-cpqp-85rv";
const relatorio = (extra: Record<string, unknown> = {}) => ({
  auditReportVersion: 2,
  vulnerabilities: {
    "node-forge": {
      name: "node-forge",
      severity: "high",
      via: [{ source: 1240912, name: "node-forge", title: "RSA", url: FORGE, severity: "high" }],
    },
    "@expo/cli": { name: "@expo/cli", severity: "high", via: ["node-forge"] },
    expo: { name: "expo", severity: "high", via: ["@expo/cli"] },
    uuid: {
      name: "uuid",
      severity: "moderate",
      via: [
        {
          source: 1,
          name: "uuid",
          url: "https://github.com/advisories/GHSA-w5hq",
          severity: "moderate",
        },
      ],
    },
    ...extra,
  },
});

const EXCECAO = { aviso: "GHSA-86w9-cpqp-85rv", rever_em: "2026-11-01" };

describe("os avisos que barram", () => {
  it("só a causa, uma vez, e não quem depende dela; o moderado não barra", () => {
    expect(avisosQueBarram(relatorio())).toEqual([
      { aviso: "GHSA-86w9-cpqp-85rv", pacote: "node-forge", severidade: "high", titulo: "RSA" },
    ]);
  });

  it("crítico também barra; aviso sem endereço ganha um id pela fonte", () => {
    const r = relatorio({
      x: { name: "x", severity: "critical", via: [{ source: 7, name: "x", severity: "critical" }] },
    });
    expect(avisosQueBarram(r).map((a) => a.aviso)).toEqual(["fonte-7", "GHSA-86w9-cpqp-85rv"]);
  });

  it("relatório vazio ou torto não inventa aviso", () => {
    expect(avisosQueBarram({})).toEqual([]);
    expect(avisosQueBarram(null)).toEqual([]);
    expect(avisosQueBarram({ vulnerabilities: { a: { via: [null, 3] } } })).toEqual([]);
    expect(idDoAviso(undefined)).toBeNull();
  });
});

describe("a exceção vence", () => {
  it("vale até o dia de rever, inclusive; depois, não", () => {
    expect(vigentes([EXCECAO], "2026-11-01")).toHaveLength(1);
    expect(vigentes([EXCECAO], "2026-11-02")).toEqual([]);
  });

  it("exceção sem data ou sem id não vale", () => {
    expect(vigentes([{ aviso: "GHSA-x" }, { rever_em: "2099-01-01" }, null], "2026-10-02")).toEqual(
      []
    );
    expect(vigentes(null, "2026-10-02")).toEqual([]);
  });
});

describe("o julgamento", () => {
  it("o aviso coberto passa; um alto novo, não", () => {
    const novo = relatorio({
      y: {
        name: "y",
        severity: "high",
        via: [
          {
            source: 9,
            name: "y",
            url: "https://github.com/advisories/GHSA-novo",
            severity: "high",
          },
        ],
      },
    });
    const r = julgar(novo, [EXCECAO], "2026-10-02");
    expect(r.aceitos.map((a) => a.aviso)).toEqual(["GHSA-86w9-cpqp-85rv"]);
    expect(r.barrados.map((a) => a.aviso)).toEqual(["GHSA-novo"]);
  });

  it("a exceção que não cobre mais nada aparece como sobrando", () => {
    const r = julgar({ vulnerabilities: {} }, [EXCECAO], "2026-10-02");
    expect(r).toEqual({ barrados: [], aceitos: [], sobrando: ["GHSA-86w9-cpqp-85rv"] });
  });
});

// ---------- o script inteiro, como o CI roda ----------
describe("o script", () => {
  let pasta: string;
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), "audit-"));
  });
  afterEach(() => rmSync(pasta, { recursive: true, force: true }));

  const rodar = (rel: unknown, excecoes: unknown, hoje: string) => {
    writeFileSync(join(pasta, "r.json"), JSON.stringify(rel));
    writeFileSync(join(pasta, "e.json"), JSON.stringify(excecoes));
    return spawnSync("node", [SCRIPT, join(pasta, "r.json"), join(pasta, "e.json"), hoje], {
      encoding: "utf8",
    });
  };

  it("com a exceção vigente, verde e dizendo o que aceitou", () => {
    const r = rodar(relatorio(), [EXCECAO], "2026-10-02");
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("aceito por exceção até 2026-11-01: GHSA-86w9-cpqp-85rv");
  });

  it("vencida, vermelho e dizendo o porquê", () => {
    const r = rodar(relatorio(), [EXCECAO], "2026-11-02");
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("BARRADO: GHSA-86w9-cpqp-85rv (node-forge, high)");
  });

  it("relatório que não é JSON é falha, e não 'nada a barrar'", () => {
    writeFileSync(join(pasta, "r.json"), "npm ERR! network");
    writeFileSync(join(pasta, "e.json"), "[]");
    const r = spawnSync("node", [SCRIPT, join(pasta, "r.json"), join(pasta, "e.json")], {
      encoding: "utf8",
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Não foi possível ler o relatório");
  });

  // A do node-forge (02/10) saiu em 26/11/2026: o 1.4.4 corrigiu. Entraram
  // as duas que não têm correção compatível, por decisão do dono.
  it("as exceções do repositório são as do dono, com data para rever", () => {
    const excecoes = JSON.parse(readFileSync(join(RAIZ, "audit-excecoes.json"), "utf8")) as {
      aviso: string;
      rever_em: string;
      decidido_em: string;
    }[];
    expect(excecoes.map((e) => [e.aviso, e.decidido_em, e.rever_em])).toEqual([
      ["GHSA-mrhx-c7xc-m3w5", "2026-11-26", "2027-01-01"],
      ["GHSA-qr28-fpjm-wq7f", "2026-11-26", "2027-01-01"],
    ]);
  });
});
