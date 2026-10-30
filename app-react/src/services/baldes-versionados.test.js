import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// ---------- o balde que existia só no painel ----------
// `capas` é usado pelo app desde sempre e não estava versionado em lugar
// nenhum: foi criado à mão no painel, e o repositório só o mencionava num
// `drop policy` de limpeza. Um projeto vazio montado a partir do
// repositório subia sem ele, e o envio de capa falhava sem que nada no
// código explicasse por quê.
//
// Este teste é o que impede isso de voltar a acontecer: todo balde que o
// JavaScript usa precisa estar declarado no SQL, com as quatro políticas,
// limite de tamanho e lista de tipos.

const RAIZ = join(import.meta.dirname, "..", "..", "..");
const SQL = join(RAIZ, "supabase");
const SRC = join(import.meta.dirname, "..");

const sqlInteiro = readdirSync(SQL)
  .filter((f) => f.endsWith(".sql"))
  .map((f) => readFileSync(join(SQL, f), "utf8"))
  .join("\n");

// Todo `storage.from("<balde>")` do app.
function baldesUsados(dir) {
  const achados = new Set();
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) {
      for (const b of baldesUsados(caminho)) achados.add(b);
      continue;
    }
    if (!/\.jsx?$/.test(entrada.name) || /\.test\./.test(entrada.name)) continue;
    const texto = readFileSync(caminho, "utf8");
    for (const m of texto.matchAll(/storage\s*\.\s*from\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) {
      achados.add(m[1]);
    }
  }
  return achados;
}

const usados = [...baldesUsados(SRC)].sort();

const DECLARADOS = ["avatars", "banners", "capas", "posts"];

describe("os baldes que o app usa", () => {
  // `posts` NÃO aparece: o balde existe em produção (criado pelo
  // posts-storage-setup.sql, para a imagem opcional no feed) e nenhum
  // código do app o usa hoje. Ele continua declarado no SQL, com limite
  // e tipos como os outros — um balde público sem limite é um balde
  // público sem limite, esteja ligado a uma tela ou não.
  it("o app usa avatars, banners e capas", () => {
    expect(usados).toEqual(["avatars", "banners", "capas"]);
  });

  it.each(DECLARADOS)("o balde %s é criado por algum SQL do repositório", (balde) => {
    const criado = new RegExp(`insert\\s+into\\s+storage\\.buckets[\\s\\S]{0,600}'${balde}'`, "i");
    expect(criado.test(sqlInteiro), `nenhum SQL cria o balde "${balde}"`).toBe(true);
  });

  it.each(DECLARADOS)("o balde %s declara limite de tamanho e tipos", (balde) => {
    // A entrada de cada balde vai do nome dele até a vírgula ou o
    // `on conflict` que fecha o `values` — e não cabe numa linha só: a
    // lista de `capas` é maior que as outras, porque o `capaService`
    // ainda aceita qualquer `image/*` e fechá-la recusaria envio que
    // funciona hoje.
    const completo = readFileSync(join(SQL, "storage-completo.sql"), "utf8");
    const m = completo.match(new RegExp(`\\('${balde}',[\\s\\S]*?\\]\\)`, "i"));
    expect(m, `"${balde}" sem limite/tipos no storage-completo.sql`).toBeTruthy();
    expect(m[0]).toMatch(/\b5242880\b/);
    expect(m[0]).toMatch(/image\/jpeg/);
  });

  // O que o banco aceita não pode ser mais apertado do que o que o app
  // envia: uma regra que recusa envio legítimo é uma regra que alguém
  // desliga na semana seguinte.
  it("o balde capas aceita o que o capaService deixa passar", () => {
    const completo = readFileSync(join(SQL, "storage-completo.sql"), "utf8");
    const capas = completo.match(/\('capas',[\s\S]*?\]\)/)[0];
    const servico = readFileSync(join(SRC, "services", "capaService.js"), "utf8");

    // Enquanto o serviço aceitar qualquer `image/*`, o balde precisa dos
    // formatos comuns que ele deixaria subir.
    if (/startsWith\("image\//.test(servico)) {
      for (const tipo of ["image/gif", "image/avif", "image/heic"]) {
        expect(capas, `capas recusaria ${tipo}, que o capaService aceita`).toContain(tipo);
      }
    }
  });

  // SVG é documento com script dentro, e num balde público ele é servido
  // do mesmo domínio das imagens.
  it("nenhum balde aceita SVG", () => {
    const completo = readFileSync(join(SQL, "storage-completo.sql"), "utf8");
    // Só as linhas de `array[...]`: o cabeçalho do arquivo cita o SVG
    // para explicar por que ele ficou de fora.
    const listas = completo.match(/array\[[^\]]*\]/g) || [];
    expect(listas.length).toBeGreaterThan(0);
    expect(listas.join(" ")).not.toMatch(/svg/i);
  });

  it.each(DECLARADOS)("o balde %s tem as quatro políticas", (balde) => {
    for (const acao of ["select", "insert", "update", "delete"]) {
      const tem = new RegExp(
        `create policy[\\s\\S]{0,200}for\\s+${acao}[\\s\\S]{0,200}bucket_id\\s*=\\s*'${balde}'`,
        "i"
      );
      expect(tem.test(sqlInteiro), `"${balde}" sem política de ${acao}`).toBe(true);
    }
  });

  // A pasta por usuário é o que separa uma pessoa da outra. Sem ela, a
  // política de escrita não separa nada.
  it.each(DECLARADOS)("a escrita em %s é presa à pasta do dono", (balde) => {
    const preso = new RegExp(
      `for\\s+insert[\\s\\S]{0,200}bucket_id\\s*=\\s*'${balde}'[\\s\\S]{0,200}foldername\\(name\\)\\)\\[1\\]\\s*=\\s*auth\\.uid\\(\\)`,
      "i"
    );
    expect(preso.test(sqlInteiro), `"${balde}" deixa escrever fora da própria pasta`).toBe(true);
  });
});
