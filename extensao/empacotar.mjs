// ---------- o .zip que vai para as lojas ----------
// Roda com `node extensao/empacotar.mjs`, sem dependência nenhuma, e
// escreve `extensao/dist/estanty-extensao-<versão>.zip` — o mesmo arquivo
// serve para a Chrome Web Store, a loja do Edge e a do Firefox.
//
// ---------- o que entra ----------
// Só o que o manifesto cita (e os scripts que a página de opções carrega).
// A lista não é "a pasta menos o que eu lembrar de tirar": um arquivo de
// rascunho esquecido aqui iria para a loja, e a revisão pergunta por
// cada arquivo que não entende.
//
// ---------- por que escrever o zip à mão ----------
// O formato é simples, o Node já traz o deflate, e assim o pacote sai
// igual em qualquer máquina: datas fixas e ordem fixa. Dois zips da mesma
// versão têm o mesmo hash, e dá para conferir que o que está na loja é o
// que está no repositório.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";

export const PASTA = dirname(fileURLToPath(import.meta.url));

export function arquivosDoPacote(pasta = PASTA) {
  const manifesto = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));
  const opcoes = manifesto.options_ui?.page;
  const scriptsDasOpcoes = opcoes
    ? [...readFileSync(join(pasta, opcoes), "utf8").matchAll(/<script src="([^"]+)"/g)].map(
        (m) => m[1]
      )
    : [];
  const todos = [
    "manifest.json",
    ...Object.values(manifesto.icons ?? {}),
    ...Object.values(manifesto.action?.default_icon ?? {}),
    manifesto.background?.service_worker,
    ...(manifesto.background?.scripts ?? []),
    opcoes,
    ...scriptsDasOpcoes,
  ].filter(Boolean);
  return [...new Set(todos)].sort();
}

// ---------- CRC-32 ----------
// zlib.crc32 só existe do Node 20.15/22.2 em diante, e o CI usa o Node
// que já vem na máquina. A tabela são oito linhas.
const TABELA = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = TABELA[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// 1º de janeiro de 2026, 00:00, no formato de data do DOS.
const DATA_DOS = ((2026 - 1980) << 9) | (1 << 5) | 1;
const UTF8 = 0x0800;

export function montarZip(entradas) {
  const locais = [];
  const centrais = [];
  let deslocamento = 0;
  for (const { nome, dados } of entradas) {
    const nomeBytes = Buffer.from(nome, "utf8");
    const comprimido = deflateRawSync(dados, { level: 9 });
    const crc = crc32(dados);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(DATA_DOS, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(dados.length, 22);
    local.writeUInt16LE(nomeBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locais.push(local, nomeBytes, comprimido);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(UTF8, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(DATA_DOS, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(dados.length, 24);
    central.writeUInt16LE(nomeBytes.length, 28);
    central.writeUInt32LE(deslocamento, 42);
    centrais.push(central, nomeBytes);

    deslocamento += local.length + nomeBytes.length + comprimido.length;
  }
  const diretorio = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0);
  fim.writeUInt16LE(entradas.length, 8);
  fim.writeUInt16LE(entradas.length, 10);
  fim.writeUInt32LE(diretorio.length, 12);
  fim.writeUInt32LE(deslocamento, 16);
  return Buffer.concat([...locais, diretorio, fim]);
}

export function empacotar(pasta = PASTA) {
  const manifesto = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));
  const entradas = arquivosDoPacote(pasta).map((nome) => ({
    nome,
    dados: readFileSync(join(pasta, nome)),
  }));
  return {
    versao: manifesto.version,
    zip: montarZip(entradas),
    nomes: entradas.map((e) => e.nome),
  };
}

// Rodado direto, escreve o arquivo.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { versao, zip, nomes } = empacotar();
  const destino = join(PASTA, "dist", `estanty-extensao-${versao}.zip`);
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, zip);
  console.log(`escrito: ${destino} (${zip.length} bytes)`);
  for (const n of nomes) console.log(`  ${n}`);
}
