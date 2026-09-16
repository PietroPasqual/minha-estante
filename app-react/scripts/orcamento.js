import { gzipSync } from "node:zlib";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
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

// A pasta ACIMA dos assets, que é onde mora o `index.html`. Ela existe
// porque a medição da entrada precisa saber o que a PÁGINA pede, e isso
// só está escrito lá.
export const DIST_PADRAO = "dist";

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

// ---------- o segundo número: o que alguém BAIXA ao abrir ----------
// A soma da pasta responde "quanto código existe", e é ela que o teto
// cobra. Só que ninguém baixa a pasta: metade dela é pedaço adiado, que
// só desce para quem abre aquela tela.
//
// Medido em 16/09/2026, a diferença deixou de ser detalhe: entre duas
// entregas o total subiu 9,1 kB e a entrada subiu 2,2. As duas coisas
// eram chamadas pelo mesmo nome, e a trava tratava como iguais um
// kilobyte que todo mundo paga e um que quase ninguém paga.
//
// O efeito disso é o contrário do que se quer: dividir o código em
// pedaços — o conselho que este repositório dá a si mesmo em vários
// lugares — não move o número. Uma trava que não recompensa a coisa
// certa é uma trava que se aprende a ignorar.
//
// ---------- e por que ela NÃO entra no passa/não-passa ----------
// Porque um segundo teto seria uma segunda decisão, e ela não foi
// tomada. Este número é um RELATÓRIO: ele informa, e quem decide o que
// fazer com ele é gente. Transformá-lo em trava sem ninguém escolher o
// valor seria inventar uma regra escondida numa função de medir.
//
// ---------- o que conta como "entrada" ----------
// O que o `index.html` referencia por `src` ou `href` dentro de
// `/assets/`: o script de entrada, os `modulepreload` e as folhas. É o
// que o navegador pede ANTES de qualquer navegação. `modulepreload` é
// pedido junto de propósito — é para isso que ele existe.
/**
 * @param {string} dist  a pasta do build (a que contém `index.html`)
 * @returns {{ arquivos: string[], total: number }|null} nulo quando não
 *   há `index.html` para ler — quem chama decide se isso é erro
 */
export function medirEntrada(dist) {
  let html;
  try {
    html = readFileSync(join(dist, "index.html"), "utf8");
  } catch {
    // Sem `index.html` não há o que medir, e isso NÃO é falha: o
    // `medirPasta` continua respondendo, e o relatório só omite a linha.
    // Estourar aqui faria a trava inteira depender de um detalhe do
    // build que ela não cobra.
    return null;
  }
  // `new Set` porque um arquivo pode ser referenciado duas vezes (o
  // `modulepreload` e o `script` do mesmo módulo), e contá-lo duas vezes
  // inventaria peso que ninguém baixa duas vezes.
  const nomes = [
    ...new Set(
      [...html.matchAll(/(?:src|href)="\/assets\/([^"]+)"/g)]
        .map((m) => m[1])
        .filter((n) => /\.(js|css)$/.test(n))
    ),
  ];
  const arquivos = nomes.filter((n) => existsSync(join(dist, "assets", n)));
  const total = arquivos.reduce(
    (soma, n) => soma + gzipSync(readFileSync(join(dist, "assets", n)), { level: NIVEL }).length,
    0
  );
  return { arquivos, total };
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

export function relatorio({ arquivos, total, teto, quantos = 5, entrada = null }) {
  const maiores = arquivos.slice(0, quantos).map((a) => `  ${emKb(a.gzip).padStart(9)}  ${a.nome}`);
  // A linha da entrada vem LOGO ABAIXO do veredito, e não no rodapé:
  // ela é o contexto de quem acabou de ler "passou o teto em 8 kB" e
  // precisa saber se aquilo caiu no colo de quem abre o site ou no de
  // quem abre Configurações.
  const daEntrada = entrada
    ? [
        `Destes, ${emKb(entrada.total)} é o que o navegador baixa ao ABRIR ` +
          `(${entrada.arquivos.length} arquivos); o resto é pedaço adiado.`,
      ]
    : [];
  return [
    conferir({ total, teto }).texto,
    ...daEntrada,
    "",
    `Os ${quantos} maiores:`,
    ...maiores,
  ].join("\n");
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
  const entrada = medirEntrada(DIST_PADRAO);
  console.log(relatorio({ arquivos, total, teto, entrada }));
  if (!conferir({ total, teto }).ok) process.exit(1);
}
