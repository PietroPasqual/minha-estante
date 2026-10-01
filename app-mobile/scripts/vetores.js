const { execFileSync } = require("node:child_process");
const { readdirSync, readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");

// ---------- a deriva dos vetores (ADR 0007, ADR 0026) ----------
// Os vetores em src/nucleo/vetores/*.json são a web executada: cada
// gerador empacota um pedaço do app-react com o esbuild e grava o que ele
// devolve. O teste do app compara o porte contra esse arquivo — e o
// arquivo só é verdade enquanto a web não mudar depois de gerado.
//
// Se alguém muda uma regra em app-react/src/lib e não regenera, o vetor
// continua dizendo a regra antiga, o porte continua batendo com ele, e a
// suíte fica verde comparando duas coisas velhas. Este script refaz todos
// os vetores com o comando do cabeçalho de cada gerador e reprova se algum
// mudar de conteúdo.
//
// O carimbo `gerado_em` (a data do dia) fica fora da comparação: ele muda
// em toda execução e não diz nada sobre a regra. Quando só ele mudou, o
// arquivo volta ao texto de antes, para rodar o script não sujar a cópia.
const RAIZ = join(__dirname, "..", "..");
const PASTA = join(__dirname, "..", "src", "nucleo", "vetores");

// O cabeçalho de cada gerador documenta o comando em linhas que começam
// exatamente com "//   " (três espaços), antes do primeiro `import`. O
// geradores.test.ts usa esta mesma função para provar que o comando grava
// o que o gerador importa — um leitor só, para os dois não divergirem.
function comandoDoCabecalho(texto) {
  const cabecalho = texto.slice(0, texto.search(/^import /m));
  return cabecalho
    .split("\n")
    .filter((linha) => linha.startsWith("//   "))
    .map((linha) => linha.slice("//   ".length))
    .join("\n");
}

function semCarimbo(texto) {
  const { gerado_em: _carimbo, ...resto } = JSON.parse(texto);
  return JSON.stringify(resto);
}

// Os nomes dos vetores cujo CONTEÚDO mudou entre as duas fotos. Um vetor
// que sumiu ou apareceu também é deriva.
function derivas(antes, depois) {
  const nomes = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  return [...nomes]
    .filter((nome) => {
      if (!(nome in antes) || !(nome in depois)) return true;
      return semCarimbo(antes[nome]) !== semCarimbo(depois[nome]);
    })
    .sort();
}

function fotografar() {
  const foto = {};
  for (const nome of readdirSync(PASTA).filter((n) => n.endsWith(".json"))) {
    foto[nome] = readFileSync(join(PASTA, nome), "utf8");
  }
  return foto;
}

if (require.main === module) {
  const antes = fotografar();
  const geradores = readdirSync(PASTA)
    .filter((n) => /^gerar.*\.mjs$/.test(n))
    .sort();
  for (const gerador of geradores) {
    const comando = comandoDoCabecalho(readFileSync(join(PASTA, gerador), "utf8"));
    if (!comando) {
      console.error(`${gerador}: o cabeçalho não tem comando (linhas com "//   ").`);
      process.exit(1);
    }
    console.log(`== ${gerador}`);
    // `bash -e`: o comando do cabeçalho tem várias linhas (cd, esbuild,
    // node), e um esbuild que falha não pode deixar o node rodar contra o
    // pacote de uma execução anterior.
    execFileSync("bash", ["-e", "-c", comando], { cwd: RAIZ, stdio: "inherit" });
  }
  const depois = fotografar();
  const mudaram = derivas(antes, depois);
  for (const nome of Object.keys(depois)) {
    if (!mudaram.includes(nome) && nome in antes && antes[nome] !== depois[nome]) {
      writeFileSync(join(PASTA, nome), antes[nome]);
    }
  }
  if (mudaram.length) {
    console.error(
      `\nOs vetores derivaram da web: ${mudaram.join(", ")}.\n` +
        "A regra mudou no app-react e o vetor gravado é o da regra antiga. Os arquivos " +
        "regenerados ficaram na cópia: confira o diff, porte a mudança para o app até a " +
        "suíte passar, e commite os dois juntos (ADR 0007)."
    );
    process.exit(1);
  }
  console.log(
    `\n${geradores.length} geradores, ${Object.keys(depois).length} vetores, sem deriva.`
  );
}

module.exports = { comandoDoCabecalho, semCarimbo, derivas };
