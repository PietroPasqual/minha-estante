const { readFileSync, statSync } = require("node:fs");
const { join } = require("node:path");

// ---------- trava de tamanho do bundle do app ----------
// A web tem a dela (app-react/scripts/orcamento.js) e a razão é a mesma:
// o peso medido à mão vira histórico no primeiro `npm install` distraído.
// Sem biblioteca, pelo mesmo motivo de lá — `fs` já vem no Node.
//
// ---------- a régua: o que o export põe no binário, por plataforma ----------
// O `expo export` grava um bytecode Hermes (`.hbc`) por plataforma e os
// assets que o código requer (fontes, imagens). Os dois vão dentro do
// pacote da loja, para TODA pessoa que instala — não existe aqui o
// "pedaço adiado que só desce para quem abre a tela" que levou a web a
// cobrar só a entrada. Então o teto cobra a soma, bundle + assets.
//
// A soma inclui os assets por causa de um defeito medido no Passo 15: o
// `_layout.tsx` importava as fontes do ÍNDICE do `@expo-google-fonts/
// archivo`, e o Metro empacota todo `.ttf` requerido — 19 fontes no
// binário para as 5 desenhadas, 1.753 KiB a mais em cada plataforma. Uma
// trava só sobre o `.hbc` não teria visto nada.
//
// Cru, e não em gzip: a web mede gzip porque é o que atravessa a rede a
// cada visita; aqui o pacote viaja uma vez e quem comprime é a loja. O
// número que custa é o que ocupa o aparelho.
//
// Um teto por plataforma: os dois bundles são compilados à parte, e o
// Android leva assets que o iOS não leva (os 944 KiB do Material Symbols,
// que o expo-router traz pelo expo-symbols). Uma soma das duas esconderia
// uma plataforma crescendo atrás da outra.
const PLATAFORMAS = ["ios", "android"];

function medirExport(dist) {
  const metadados = JSON.parse(readFileSync(join(dist, "metadata.json"), "utf8"));
  const medidas = {};
  for (const [plataforma, dados] of Object.entries(metadados.fileMetadata ?? {})) {
    medidas[plataforma] = {
      bundle: statSync(join(dist, dados.bundle)).size,
      assets: (dados.assets ?? []).reduce((soma, a) => soma + statSync(join(dist, a.path)).size, 0),
    };
  }
  return medidas;
}

// O nome do campo carrega a régua. Se um dia a régua mudar (gzip, outro
// formato), o campo muda de nome junto, e um orcamento.json velho estoura
// AQUI em vez de ser lido em silêncio com a unidade errada — a lição que
// a web escreveu no dela quando trocou `teto_gzip_bytes`.
function lerTetos(orcamento) {
  const tetos = orcamento.teto_export_bytes;
  if (!tetos || typeof tetos !== "object") {
    throw new Error("orcamento.json sem `teto_export_bytes` — a régua mudou de nome?");
  }
  for (const plataforma of PLATAFORMAS) {
    if (!Number.isInteger(tetos[plataforma]) || tetos[plataforma] <= 0) {
      throw new Error(`orcamento.json sem um teto inteiro para ${plataforma}`);
    }
  }
  return tetos;
}

// Uma plataforma que o teto conhece e o export não produziu é falha, e não
// "nada a medir": um export que deixou o Android de fora passaria verde.
function conferir(medidas, tetos) {
  return PLATAFORMAS.map((plataforma) => {
    const medida = medidas[plataforma];
    if (!medida) return { plataforma, ok: false, motivo: "o export não produziu este bundle" };
    const total = medida.bundle + medida.assets;
    const folga = tetos[plataforma] - total;
    return { plataforma, ok: folga >= 0, folga, total, ...medida, teto: tetos[plataforma] };
  });
}

// KiB inteiro com ponto de milhar, como os números que já estão nos ADRs
// e no CONTINUAR-AQUI ("3.736 KiB"): o relatório é comparado com os de lá.
const emKib = (bytes) => `${Math.round(bytes / 1024).toLocaleString("pt-BR")} KiB`;

function relatorio(resultados) {
  return resultados.map((r) =>
    r.motivo
      ? `${r.plataforma}: FALHOU — ${r.motivo}`
      : `${r.plataforma}: ${emKib(r.total)} (${r.total} bytes; bundle ${emKib(r.bundle)} + ` +
        `assets ${emKib(r.assets)}) · teto ${emKib(r.teto)} · ` +
        (r.ok ? `folga ${emKib(r.folga)}` : `ESTOUROU em ${-r.folga} bytes`)
  );
}

// `node scripts/orcamento.js [dist] [orcamento.json]`. Os argumentos só
// existem para o teste rodar o script inteiro — saída e código de saída,
// que é o que o CI lê — contra um export de mentira.
if (require.main === module) {
  const raiz = join(__dirname, "..");
  const [dist = join(raiz, "dist"), arquivo = join(raiz, "orcamento.json")] = process.argv.slice(2);
  const tetos = lerTetos(JSON.parse(readFileSync(arquivo, "utf8")));
  const resultados = conferir(medirExport(dist), tetos);
  for (const linha of relatorio(resultados)) console.log(linha);
  if (resultados.some((r) => !r.ok)) {
    console.error(
      "\nO export passou do teto. Subir o teto é uma linha no orcamento.json, com o motivo " +
        "medido ao lado — ver ADR 0026."
    );
    process.exit(1);
  }
}

module.exports = { PLATAFORMAS, medirExport, lerTetos, conferir, relatorio, emKib };
