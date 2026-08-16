import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// ---------- Trava de tamanho do bundle ----------
// O peso do app foi medido à mão e escrito no `HomePage.jsx` e no README.
// Sem uma trava, essa medição vira histórica no primeiro `npm install`
// distraído — e num app que abre no celular, é justamente o número que
// não pode escorregar em silêncio.
//
// ---------- por que sem biblioteca ----------
// Um projeto que cuida do próprio peso não devia ganhar uma dependência
// para medir peso. `zlib` e `fs` já vêm no Node, e a conta é uma soma.
//
// ---------- o número não é o que o navegador baixa ----------
// Ele é uma RÉGUA, não uma promessa: o Cloudflare comprime com os
// parâmetros dele (e hoje serve Brotli para quase todo mundo, que é
// menor), e ninguém baixa os 29 arquivos de uma vez — metade é pedaço
// adiado que só chega se a pessoa abrir aquela tela.
//
// O que importa é a COMPARABILIDADE: mesma pasta, mesmo nível de
// compressão, dois commits diferentes. Por isso o nível é fixado em 9 e
// não deixado no padrão, que já mudou de valor entre versões do Node.
export const NIVEL = 9;

export const PASTA_PADRAO = "dist/assets";

export function medirPasta(pasta) {
  const arquivos = readdirSync(pasta)
    .filter((nome) => statSync(join(pasta, nome)).isFile())
    .map((nome) => ({
      nome,
      gzip: gzipSync(readFileSync(join(pasta, nome)), { level: NIVEL }).length,
    }))
    .sort((a, b) => b.gzip - a.gzip);

  return { arquivos, total: arquivos.reduce((soma, a) => soma + a.gzip, 0) };
}

// Uma casa decimal e vírgula, como os números que já estão no README
// ("186,1 kB"): o relatório é lido por gente, e comparado com o de lá.
export const emKb = (bytes) => `${(bytes / 1024).toFixed(1).replace(".", ",")} kB`;

export function conferir({ total, teto }) {
  const folga = teto - total;
  return {
    ok: folga >= 0,
    folga,
    // A mensagem carrega o teto e a sobra porque ela é o que aparece no
    // log do CI: quem vê o vermelho precisa saber de quanto passou sem
    // abrir mais nada.
    texto:
      folga >= 0
        ? `Bundle em ${emKb(total)} (gzip -${NIVEL}); teto de ${emKb(teto)}, sobram ${emKb(folga)}.`
        : `Bundle em ${emKb(total)} (gzip -${NIVEL}) passou o teto de ${emKb(teto)} em ${emKb(-folga)}.`,
  };
}

export function relatorio({ arquivos, total, teto, quantos = 5 }) {
  const maiores = arquivos.slice(0, quantos).map((a) => `  ${emKb(a.gzip).padStart(9)}  ${a.nome}`);
  return [conferir({ total, teto }).texto, "", `Os ${quantos} maiores:`, ...maiores].join("\n");
}

// ---------- o teto mora num arquivo próprio ----------
// E não escondido no YAML do CI: subir o teto tem de ser uma linha
// visível no diff, com o motivo no commit que a sobe.
export function lerTeto(caminho) {
  const { teto_gzip_bytes: teto } = JSON.parse(readFileSync(caminho, "utf8"));
  if (!Number.isFinite(teto) || teto <= 0)
    throw new Error(`orçamento sem teto utilizável: ${JSON.stringify(teto)}`);
  return teto;
}

// Só quando rodado como comando (`node scripts/orcamento.js`). Importado
// pelo teste, nada disto acontece — senão bastaria abrir o teste sem ter
// buildado para ele estourar num `dist/assets` que não existe.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const teto = lerTeto(new URL("../orcamento.json", import.meta.url));
  const { arquivos, total } = medirPasta(PASTA_PADRAO);
  console.log(relatorio({ arquivos, total, teto }));
  if (!conferir({ total, teto }).ok) process.exit(1);
}
